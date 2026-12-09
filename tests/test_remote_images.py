"""Offline tests: no public requests and no listening sockets are used."""
import base64
from email.message import Message
import io
from pathlib import Path
import socket
import ssl
import sys
import time
import unittest
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import remote_images as remote
import serve


PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO/aV10AAAAASUVORK5CYII=')
PUBLIC = [(socket.AF_INET, socket.SOCK_STREAM, socket.IPPROTO_TCP, ('93.184.216.34', 443))]


class Response:
    def __init__(self, data=PNG, status=200, headers=None):
        self.data = io.BytesIO(data)
        self.status = status
        self.headers = {'content-type': 'image/png', **{key.lower(): value for key, value in (headers or {}).items()}}
        self.closed = False

    def getheader(self, name):
        return self.headers.get(name.lower())

    def read1(self, size):
        return self.data.read(size)

    def close(self):
        self.closed = True


class Connection:
    def __init__(self, response):
        self.response = response
        self.sock = None
        self.closed = False
        self.request = Mock()

    def connect(self):
        pass

    def getresponse(self):
        return self.response

    def close(self):
        self.closed = True


class URLTests(unittest.TestCase):
    def test_only_public_web_url_syntax(self):
        invalid = ['file:///etc/passwd', 'data:image/png;base64,abc', 'ftp://example.com/p.png',
                   'https://user:pass@example.com/p.png', 'https://example.com:0/p',
                   'https://example.com:65536/p', 'https://localhost/p', 'http://printer.local/p',
                   'https://[fe80::1%25en0]/p', 'https://example.com/\r\nHost:x', '', None, 'x' * 8193]
        for url in invalid:
            with self.subTest(url=url), self.assertRaises(remote.ImageDownloadError):
                remote._target(url)
        target = remote._target('https://例子.测试/产品.png?size=2&format=webp#fragment')
        self.assertEqual(target.host, 'xn--fsqu00a.xn--0zwm56d')
        self.assertEqual(target.path, '/%E4%BA%A7%E5%93%81.png?size=2&format=webp')

    def test_private_reserved_and_transition_addresses_are_rejected(self):
        for address in ['127.0.0.1', '10.2.3.4', '172.16.0.1', '192.168.1.1', '169.254.169.254',
                        '100.64.0.1', '198.18.0.1', '192.0.2.1', '224.0.0.1', '240.0.0.1', '0.0.0.0',
                        '::1', 'fc00::1', 'fe80::1', 'ff02::1', '::ffff:8.8.8.8',
                        '64:ff9b::7f00:1', '2002:0808:0808::1']:
            with self.subTest(address=address):
                self.assertFalse(remote._public_address(address))
        self.assertTrue(remote._public_address('93.184.216.34'))
        self.assertTrue(remote._public_address('2606:4700:4700::1111'))

    def test_dns_mixed_public_private_results_rejected(self):
        result = [(socket.AF_INET, socket.SOCK_STREAM, socket.IPPROTO_TCP, '', ('93.184.216.34', 443)),
                  (socket.AF_INET, socket.SOCK_STREAM, socket.IPPROTO_TCP, '', ('127.0.0.1', 443))]
        with patch.object(remote.socket, 'getaddrinfo', return_value=result), self.assertRaises(remote.ImageDownloadError):
            remote._resolve_public('images.example.test', 443, time.monotonic() + 2)

    def test_dns_failure_is_friendly(self):
        with patch.object(remote.socket, 'getaddrinfo', side_effect=socket.gaierror('unavailable')):
            with self.assertRaises(remote.ImageDownloadError) as caught:
                remote._resolve_public('images.example.test', 443, time.monotonic() + 2)
        self.assertEqual(caught.exception.status, 502)

    def test_connection_uses_validated_address_and_https_original_hostname(self):
        sock = Mock()
        with patch.object(remote.socket, 'socket', return_value=sock):
            self.assertIs(remote._connect(PUBLIC, time.monotonic() + 2), sock)
        sock.connect.assert_called_once_with(('93.184.216.34', 443))
        target = remote._target('https://images.example.test/p.png')
        connection = remote._PinnedHTTPSConnection(target, PUBLIC, time.monotonic() + 2)
        self.assertTrue(connection._context.check_hostname)
        self.assertEqual(connection._context.verify_mode, ssl.CERT_REQUIRED)
        context = Mock()
        connection._context = context
        with patch.object(remote, '_connect', return_value=sock):
            connection.connect()
        context.wrap_socket.assert_called_once_with(sock, server_hostname='images.example.test')


class DownloadTests(unittest.TestCase):
    def fetch(self, responses):
        if isinstance(responses, Response):
            responses = [responses]
        connections = [Connection(response) for response in responses]
        with patch.object(remote, '_resolve_public', return_value=PUBLIC), patch.object(remote, '_connection', side_effect=connections):
            result = remote.download_image('https://images.example.test/product.png')
        return result, connections

    def test_image_is_returned_with_verified_type_and_connections_closed(self):
        response = Response(headers={'Content-Length': str(len(PNG))})
        image, connections = self.fetch(response)
        self.assertEqual(image, remote.DownloadedImage(PNG, 'image/png'))
        self.assertTrue(response.closed)
        self.assertTrue(connections[0].closed)
        headers = connections[0].request.call_args.kwargs['headers']
        self.assertEqual(headers['Accept-Encoding'], 'identity')
        self.assertNotIn('Cookie', headers)
        self.assertNotIn('Authorization', headers)

    def test_binary_mime_is_detected_but_html_or_mismatched_mime_is_rejected(self):
        image, _ = self.fetch(Response(headers={'Content-Type': 'application/octet-stream'}))
        self.assertEqual(image.content_type, 'image/png')
        for response in [Response(headers={'Content-Type': 'text/html'}),
                         Response(b'<html>not an image</html>'),
                         Response(headers={'Content-Type': 'image/jpeg'}),
                         Response(headers={'Content-Encoding': 'gzip'}), Response(b'')]:
            with self.subTest(response=response), self.assertRaises(remote.ImageDownloadError) as caught:
                self.fetch(response)
            self.assertEqual(caught.exception.status, 415)

    def test_redirects_resolve_new_address_and_private_redirect_is_blocked(self):
        first = Response(status=302, headers={'Location': 'https://cdn.example.test/item.png'})
        result, connections = self.fetch([first, Response()])
        self.assertEqual(result.data, PNG)
        self.assertTrue(all(connection.closed for connection in connections))
        first = Connection(Response(status=302, headers={'Location': 'http://127.0.0.1/private'}))

        def addresses(host, port, **kwargs):
            address = '127.0.0.1' if host == '127.0.0.1' else '93.184.216.34'
            return [(socket.AF_INET, socket.SOCK_STREAM, socket.IPPROTO_TCP, '', (address, port))]

        with patch.object(remote.socket, 'getaddrinfo', side_effect=addresses), patch.object(remote, '_connection', return_value=first) as factory:
            with self.assertRaises(remote.ImageDownloadError):
                remote.download_image('https://images.example.test/item')
            self.assertEqual(factory.call_count, 1)

    def test_redirect_limit_and_non_web_redirect(self):
        with self.assertRaises(remote.ImageDownloadError) as caught:
            self.fetch([Response(status=302, headers={'Location': '/again'}) for _ in range(remote.MAX_REDIRECTS + 1)])
        self.assertEqual(caught.exception.status, 502)
        for location in ['file:///etc/passwd', 'http://user:password@example.test/a', 'https://localhost/a']:
            with self.subTest(location=location), self.assertRaises(remote.ImageDownloadError):
                self.fetch(Response(status=302, headers={'Location': location}))

    def test_download_limit_with_and_without_content_length(self):
        with patch.object(remote, 'MAX_IMAGE_BYTES', len(PNG)):
            self.assertEqual(self.fetch(Response())[0].data, PNG)
            for response in [Response(headers={'Content-Length': str(len(PNG) + 1)}), Response(PNG + b'x')]:
                with self.assertRaises(remote.ImageDownloadError) as caught:
                    self.fetch(response)
                self.assertEqual(caught.exception.status, 413)

    def test_incomplete_body_invalid_length_http_error_and_timeout(self):
        for response in [Response(headers={'Content-Length': str(len(PNG) + 1)}),
                         Response(headers={'Content-Length': '-1'}),
                         Response(headers={'Content-Length': 'many'}), Response(status=403)]:
            with self.assertRaises(remote.ImageDownloadError) as caught:
                self.fetch(response)
            self.assertEqual(caught.exception.status, 502)
        connection = Connection(Response())
        connection.request.side_effect = TimeoutError('timeout')
        with patch.object(remote, '_resolve_public', return_value=PUBLIC), patch.object(remote, '_connection', return_value=connection):
            with self.assertRaises(remote.ImageDownloadError) as caught:
                remote.download_image('https://images.example.test/a.png')
        self.assertEqual(caught.exception.status, 504)
        self.assertTrue(connection.closed)

    def test_jpeg_webp_and_avif_signatures(self):
        self.assertEqual(remote._image_type(b'\xff\xd8\xfftest'), 'image/jpeg')
        self.assertEqual(remote._image_type(b'RIFF\x04\x00\x00\x00WEBP'), 'image/webp')
        self.assertEqual(remote._image_type(b'\x00\x00\x00\x18ftypmif1\x00\x00\x00\x00avifmif1'), 'image/avif')
        self.assertIsNone(remote._image_type(b'<svg></svg>'))


class HandlerTests(unittest.TestCase):
    def handler(self, body=b'{"url":"https://images.example.test/a.png"}', headers=None):
        handler = serve.Handler.__new__(serve.Handler)
        handler.path = '/__skincare_image'
        handler.headers = Message()
        supplied = {'Host': '127.0.0.1:4173', 'Origin': 'http://127.0.0.1:4173',
                    'Content-Type': 'application/json', 'Content-Length': str(len(body)), **(headers or {})}
        for key, value in supplied.items():
            if value is not None:
                handler.headers[key] = value
        handler.rfile, handler.wfile = io.BytesIO(body), io.BytesIO()
        handler.connection = Mock()
        handler.response_status = None
        handler.response_headers = {}
        handler.send_response = lambda status: setattr(handler, 'response_status', status)
        handler.send_header = lambda key, value: handler.response_headers.update({key: value})
        handler.end_headers = Mock()
        return handler

    def test_same_origin_request_returns_binary_image(self):
        handler = self.handler(headers={'Sec-Fetch-Site': 'same-origin'})
        with patch.object(serve, 'download_image', return_value=remote.DownloadedImage(PNG, 'image/png')) as download:
            handler.do_POST()
        self.assertEqual(handler.response_status, 200)
        self.assertEqual(handler.response_headers['Content-Type'], 'image/png')
        self.assertEqual(handler.wfile.getvalue(), PNG)
        download.assert_called_once_with('https://images.example.test/a.png')

    def test_wrong_origin_host_metadata_and_missing_origin_cannot_trigger_download(self):
        for headers in [{'Origin': 'https://evil.example'}, {'Origin': None}, {'Host': 'evil.example:4173'},
                        {'Sec-Fetch-Site': 'cross-site'}, {'Origin': 'http://localhost:4173'}]:
            handler = self.handler(headers=headers)
            with self.subTest(headers=headers), patch.object(serve, 'download_image') as download:
                handler.do_POST()
                self.assertEqual(handler.response_status, 403)
                download.assert_not_called()
        handler = self.handler()
        handler.headers['Host'] = 'evil.example:4173'
        with patch.object(serve, 'download_image') as download:
            handler.do_POST()
            self.assertEqual(handler.response_status, 403)
            download.assert_not_called()

    def test_malformed_or_unbounded_requests_are_rejected(self):
        for body, headers in [(b'{}', {}), (b'[]', {}), (b'{', {}), (b'{"url":3}', {}),
                              (b'{}', {'Content-Length': '999999'}), (b'{}', {'Content-Length': None}),
                              (b'{}', {'Transfer-Encoding': 'chunked'}), (b'{}', {'Content-Type': 'text/plain'})]:
            handler = self.handler(body, headers)
            with self.subTest(body=body, headers=headers), patch.object(serve, 'download_image') as download:
                handler.do_POST()
                self.assertGreaterEqual(handler.response_status, 400)
                download.assert_not_called()

    def test_download_errors_are_returned_as_friendly_json(self):
        handler = self.handler()
        with patch.object(serve, 'download_image', side_effect=remote.ImageDownloadError('请换一个图片直链。', 415)):
            handler.do_POST()
        self.assertEqual(handler.response_status, 415)
        self.assertIn('请换一个图片直链。', handler.wfile.getvalue().decode('utf-8'))

    def test_health_advertises_image_import(self):
        handler = self.handler()
        handler.path = '/__skincare_health'
        handler.do_GET()
        self.assertEqual(handler.response_status, 200)
        self.assertIn(b'"imageImport": true', handler.wfile.getvalue())


if __name__ == '__main__':
    unittest.main()
