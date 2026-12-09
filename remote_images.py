"""Bounded public-image downloads for the local cabinet, using only the stdlib."""
from dataclasses import dataclass
import http.client
import ipaddress
import queue
import socket
import ssl
import threading
import time
from urllib.parse import quote, urljoin, urlsplit


MAX_IMAGE_BYTES = 15 * 1024 * 1024
MAX_URL_LENGTH = 8192
DOWNLOAD_TIMEOUT = 18
MAX_REDIRECTS = 4
IMAGE_TYPES = {'image/jpeg', 'image/png', 'image/webp', 'image/avif'}
REDIRECTS = {301, 302, 303, 307, 308}


class ImageDownloadError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


@dataclass(frozen=True)
class Target:
    scheme: str
    host: str
    port: int
    path: str


@dataclass(frozen=True)
class DownloadedImage:
    data: bytes
    content_type: str


def _remaining(deadline):
    remaining = deadline - time.monotonic()
    if remaining <= 0:
        raise ImageDownloadError('图片下载超时，请重试，或下载图片后直接上传。', 504)
    return remaining


def _target(url):
    if not isinstance(url, str) or not url.strip() or len(url) > MAX_URL_LENGTH:
        raise ImageDownloadError('请填写有效的图片链接。')
    url = url.strip()
    if any(ord(char) <= 32 or ord(char) == 127 for char in url):
        raise ImageDownloadError('图片链接包含无效字符，请重新复制完整链接。')
    try:
        parsed = urlsplit(url)
        if parsed.scheme.lower() not in {'http', 'https'}:
            raise ValueError('unsupported scheme')
        if parsed.username is not None or parsed.password is not None:
            raise ValueError('credentials')
        host = parsed.hostname
        if not host or '%' in host or '\\' in host:
            raise ValueError('invalid host')
        host = host.rstrip('.').encode('idna').decode('ascii').lower()
        port = parsed.port if parsed.port is not None else (443 if parsed.scheme.lower() == 'https' else 80)
        if port < 1 or port > 65535:
            raise ValueError('invalid port')
    except (ValueError, UnicodeError):
        raise ImageDownloadError('仅支持不含账号密码的公开 HTTP 或 HTTPS 图片链接。') from None
    if host == 'localhost' or host.endswith(('.localhost', '.local', '.internal', '.lan', '.home')):
        raise ImageDownloadError('请使用公开网站的图片链接，本机或局域网地址不可使用。')
    path = quote(parsed.path or '/', safe="/%:@!$&'()*+,;=-._~")
    if parsed.query:
        path += '?' + quote(parsed.query, safe="/%?:@!$&'()*+,;=-._~")
    return Target(parsed.scheme.lower(), host, port, path)


def _public_address(address):
    try:
        ip = ipaddress.ip_address(address)
    except ValueError:
        return False
    if not ip.is_global or ip.is_multicast or ip.is_reserved:
        return False
    if isinstance(ip, ipaddress.IPv6Address):
        # Do not allow alternate encodings or transition routes to private IPv4.
        if ip.ipv4_mapped or ip.sixtofour or ip.teredo:
            return False
        if ip in ipaddress.ip_network('64:ff9b::/96') or ip in ipaddress.ip_network('64:ff9b:1::/48'):
            return False
    return True


def _resolve_public(host, port, deadline):
    # DNS can outlive a socket timeout. Bound the wait without blocking shutdown.
    answers = queue.Queue(maxsize=1)

    def resolve():
        try:
            answers.put(socket.getaddrinfo(host, port, type=socket.SOCK_STREAM))
        except OSError as error:
            answers.put(error)

    threading.Thread(target=resolve, daemon=True).start()
    try:
        result = answers.get(timeout=min(5, _remaining(deadline)))
    except queue.Empty:
        raise ImageDownloadError('图片网站暂时无法连接，请稍后重试或直接上传图片。', 504) from None
    if isinstance(result, Exception):
        raise ImageDownloadError('无法找到图片网站，请检查链接或直接上传图片。', 502) from None
    addresses = []
    for family, socktype, protocol, _, sockaddr in result:
        if family not in {socket.AF_INET, socket.AF_INET6} or not _public_address(sockaddr[0]):
            raise ImageDownloadError('请使用公开网站的图片链接，本机或局域网地址不可使用。')
        item = (family, socktype, protocol, sockaddr)
        if item not in addresses:
            addresses.append(item)
    if not addresses:
        raise ImageDownloadError('无法找到可用的图片网站地址。', 502)
    return addresses


def _connect(addresses, deadline):
    last_error = None
    for family, socktype, protocol, sockaddr in addresses:
        sock = socket.socket(family, socktype, protocol)
        try:
            sock.settimeout(min(8, _remaining(deadline)))
            # Connect to the already validated numeric address, never re-resolve.
            sock.connect(sockaddr)
            return sock
        except (OSError, ImageDownloadError) as error:
            sock.close()
            last_error = error
    if last_error:
        raise last_error
    raise OSError('No resolved address')


class _PinnedHTTPConnection(http.client.HTTPConnection):
    def __init__(self, target, addresses, deadline):
        super().__init__(target.host, target.port, timeout=_remaining(deadline))
        self.addresses, self.deadline = addresses, deadline

    def connect(self):
        self.sock = _connect(self.addresses, self.deadline)


class _PinnedHTTPSConnection(http.client.HTTPSConnection):
    def __init__(self, target, addresses, deadline):
        super().__init__(target.host, target.port, timeout=_remaining(deadline), context=ssl.create_default_context())
        self.addresses, self.deadline = addresses, deadline

    def connect(self):
        sock = _connect(self.addresses, self.deadline)
        try:
            sock.settimeout(_remaining(self.deadline))
            self.sock = self._context.wrap_socket(sock, server_hostname=self.host)
        except Exception:
            sock.close()
            raise


def _connection(target, addresses, deadline):
    cls = _PinnedHTTPSConnection if target.scheme == 'https' else _PinnedHTTPConnection
    return cls(target, addresses, deadline)


def _abort_socket(sock):
    try:
        sock.shutdown(socket.SHUT_RDWR)
    except OSError:
        pass


def _image_type(data):
    if data.startswith(b'\x89PNG\r\n\x1a\n'):
        return 'image/png'
    if data.startswith(b'\xff\xd8\xff'):
        return 'image/jpeg'
    if len(data) >= 12 and data[:4] == b'RIFF' and data[8:12] == b'WEBP':
        return 'image/webp'
    if len(data) >= 16 and data[4:8] == b'ftyp':
        box_length = min(int.from_bytes(data[:4], 'big'), len(data), 256)
        brands = [data[8:12]] + [data[i:i + 4] for i in range(16, box_length, 4)]
        if any(brand in {b'avif', b'avis'} for brand in brands):
            return 'image/avif'
    return None


def download_image(url):
    deadline = time.monotonic() + DOWNLOAD_TIMEOUT
    current_url = url
    for redirect_count in range(MAX_REDIRECTS + 1):
        target = _target(current_url)
        addresses = _resolve_public(target.host, target.port, deadline)
        connection = _connection(target, addresses, deadline)
        response = None
        timer = None
        try:
            connection.connect()
            if connection.sock:
                # A hard deadline also stops a server that slowly drips headers
                # or body bytes often enough to avoid an inactivity timeout.
                timer = threading.Timer(_remaining(deadline), _abort_socket, args=(connection.sock,))
                timer.daemon = True
                timer.start()
            connection.request('GET', target.path, headers={
                'User-Agent': 'Mozilla/5.0 (compatible; SkincareCabinet/1.0)',
                'Accept': 'image/avif,image/webp,image/png,image/jpeg',
                'Accept-Encoding': 'identity',
                'Connection': 'close',
            })
            if connection.sock:
                connection.sock.settimeout(_remaining(deadline))
            response = connection.getresponse()
            _remaining(deadline)
            if response.status in REDIRECTS:
                location = response.getheader('Location')
                if redirect_count == MAX_REDIRECTS or not location:
                    raise ImageDownloadError('图片链接跳转过多或已失效，请换一个图片直链。', 502)
                current_url = urljoin(current_url, location)
                continue
            if response.status != 200:
                raise ImageDownloadError(f'图片来源暂时无法下载（HTTP {response.status}），请换一个链接或直接上传图片。', 502)
            content_type = (response.getheader('Content-Type') or '').split(';', 1)[0].strip().lower()
            if content_type == 'image/jpg':
                content_type = 'image/jpeg'
            if content_type not in IMAGE_TYPES | {'', 'application/octet-stream'}:
                raise ImageDownloadError('这个链接不是支持的图片直链，请使用 JPG、PNG、WebP 或 AVIF 图片链接。', 415)
            if (response.getheader('Content-Encoding') or 'identity').lower() != 'identity':
                raise ImageDownloadError('图片网站返回了无法读取的格式，请换一个链接或直接上传图片。', 415)
            length = response.getheader('Content-Length')
            if length is not None:
                try:
                    length = int(length)
                except (ValueError, TypeError):
                    raise ImageDownloadError('图片网站返回的数据不完整，请重试。', 502) from None
                if length < 0:
                    raise ImageDownloadError('图片网站返回的数据不完整，请重试。', 502)
                if length > MAX_IMAGE_BYTES:
                    raise ImageDownloadError('这张图片超过 15 MB，请换一张较小的图片或压缩后上传。', 413)
            chunks, received = [], 0
            while True:
                if connection.sock:
                    connection.sock.settimeout(_remaining(deadline))
                else:
                    _remaining(deadline)
                chunk = response.read1(min(64 * 1024, MAX_IMAGE_BYTES + 1 - received))
                if not chunk:
                    break
                chunks.append(chunk)
                received += len(chunk)
                if received > MAX_IMAGE_BYTES:
                    raise ImageDownloadError('这张图片超过 15 MB，请换一张较小的图片或压缩后上传。', 413)
            if length is not None and received != length:
                raise ImageDownloadError('图片下载不完整，请重试。', 502)
            data = b''.join(chunks)
            _remaining(deadline)
            detected = _image_type(data)
            if detected is None or (content_type in IMAGE_TYPES and content_type != detected):
                raise ImageDownloadError('链接没有返回有效的图片，请换一个图片直链或直接上传图片。', 415)
            return DownloadedImage(data, detected)
        except ImageDownloadError:
            raise
        except (socket.timeout, TimeoutError):
            raise ImageDownloadError('图片下载超时，请重试，或下载图片后直接上传。', 504) from None
        except (OSError, http.client.HTTPException, UnicodeError, ValueError):
            _remaining(deadline)
            raise ImageDownloadError('图片下载失败，请检查网络和链接，或下载图片后直接上传。', 502) from None
        finally:
            if timer is not None:
                timer.cancel()
            if response is not None:
                response.close()
            connection.close()
    raise ImageDownloadError('图片链接跳转过多，请换一个图片直链。', 502)
