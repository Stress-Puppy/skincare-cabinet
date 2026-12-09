#!/usr/bin/env python3
"""Serve the skincare cabinet on a stable loopback origin, without dependencies."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import urllib.request
import webbrowser
from remote_images import ImageDownloadError, download_image

HOST, PORT = '127.0.0.1', 4173
URL = f'http://{HOST}:{PORT}'
ROOT = Path(__file__).resolve().parent / 'dist'


class LocalServer(ThreadingHTTPServer):
    # Browsers fetch many ES modules together, including on a cache-free reload.
    request_queue_size = 64


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def do_GET(self):
        if self.path == '/__skincare_health':
            body = json.dumps({'app': 'skincare-cabinet', 'mode': 'local', 'imageImport': True}).encode()
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        else:
            super().do_GET()

    def image_error(self, status, message):
        body = json.dumps({'error': message}, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if self.path != '/__skincare_image':
            self.image_error(404, '没有找到这个接口。')
            return
        # Cross-site pages must not turn the local server into a fetch proxy.
        hosts = self.headers.get_all('Host') or []
        origins = self.headers.get_all('Origin') or []
        if len(hosts) != 1 or hosts[0] not in {f'{HOST}:{PORT}', f'localhost:{PORT}'}:
            self.image_error(403, '请从本地护肤品网站读取图片。')
            return
        if len(origins) != 1 or origins[0] != f'http://{hosts[0]}':
            self.image_error(403, '请从本地护肤品网站读取图片。')
            return
        if self.headers.get('Sec-Fetch-Site', 'same-origin') != 'same-origin':
            self.image_error(403, '请从本地护肤品网站读取图片。')
            return
        if self.headers.get('Transfer-Encoding') or self.headers.get_content_type() != 'application/json':
            self.image_error(415, '图片请求格式不正确，请刷新页面后重试。')
            return
        lengths = self.headers.get_all('Content-Length') or []
        try:
            if len(lengths) != 1:
                raise ValueError('missing length')
            length = int(lengths[0])
            if length <= 0 or length > 16384:
                raise ValueError('invalid length')
        except ValueError:
            self.image_error(400, '图片链接过长或请求格式不正确。')
            return
        try:
            self.connection.settimeout(5)
            raw = self.rfile.read(length)
            if len(raw) != length:
                raise ValueError('incomplete body')
            payload = json.loads(raw)
            if not isinstance(payload, dict) or not isinstance(payload.get('url'), str):
                raise ValueError('missing url')
        except (ValueError, UnicodeError, OSError):
            self.image_error(400, '请填写有效的图片链接。')
            return
        try:
            image = download_image(payload['url'])
            self.send_response(200)
            self.send_header('Content-Type', image.content_type)
            self.send_header('Content-Length', str(len(image.data)))
            self.send_header('X-Content-Type-Options', 'nosniff')
            self.end_headers()
            self.wfile.write(image.data)
        except ImageDownloadError as error:
            self.image_error(error.status, str(error))
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            # Closing/cancelling a download in the browser is harmless.
            return


def main():
    parser = argparse.ArgumentParser(description='启动本地护肤品管理网站')
    parser.add_argument('--no-browser', action='store_true')
    args = parser.parse_args()
    if not (ROOT / 'index.html').is_file():
        raise SystemExit('未找到 dist/index.html，请保持启动文件与 dist 文件夹在一起。')
    try:
        server = LocalServer((HOST, PORT), partial(Handler, directory=str(ROOT)))
    except OSError as error:
        try:
            with urllib.request.urlopen(URL + '/__skincare_health', timeout=2) as response:
                existing = json.load(response)
        except Exception:
            raise SystemExit(f'无法启动：{PORT} 端口可能被其他程序占用。请保留此端口，以免改变浏览器的数据存储位置。\n{error}')
        if existing.get('app') != 'skincare-cabinet':
            raise SystemExit(f'{PORT} 端口被其他程序占用，请先关闭对应程序。')
        print(f'护肤品管理网站已经运行：{URL}', flush=True)
        if not args.no_browser:
            webbrowser.open(URL)
        return
    print(f'护肤品管理网站已启动：{URL}', flush=True)
    print('仅本机可访问。保持此窗口打开；按 Control+C 停止。', flush=True)
    print('修改 dist 内的文件后，刷新页面即可看到更新。', flush=True)
    if not args.no_browser:
        webbrowser.open(URL)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print('\n本地网站已停止。浏览器中保存的记录不受影响。', flush=True)
    finally:
        server.server_close()


if __name__ == '__main__':
    main()
