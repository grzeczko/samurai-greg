"""Serve a sanitized Samurai Greg static build on one private IPv4 interface."""
import argparse
import ipaddress
import json
import mimetypes
import re
import shutil
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Lock
from urllib.parse import unquote, urlsplit

ASSET_TYPES = {
    '.js', '.css', '.png', '.webp', '.jpg', '.jpeg', '.svg', '.ttf', '.woff', '.woff2',
    '.mp3', '.ogg', '.wav', '.pdf', '.docx',
}
ROOT_FILES = {
    'index.html', 'press.html', 'favicon.ico', 'favicon-64.png', 'apple-touch-icon.png',
    'android-chrome-192x192.png', 'android-chrome-512x512.png', 'site.webmanifest',
    'mobile-samurai-opening.webp', 'press-samurai-greg-gameplay.webp', 'samurai-greg-og.png',
    'icons.svg',
}
CLIENT_ROUTES = {'/', '/home', '/resume', '/press', '/contact'}
PRIVATE_NETWORKS = tuple(map(ipaddress.IPv4Network, ['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16']))
MIME = {'.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.wav': 'audio/wav'}


def is_allowed(path):
    if any(part.startswith('.') for part in path.parts):
        return False
    if len(path.parts) == 1:
        return path.name in ROOT_FILES
    if path.suffix not in ASSET_TYPES:
        return False
    return (len(path.parts) == 2 and path.parts[0] == 'assets'
            or len(path.parts) == 3 and path.parts[:2] in {('parallax', 'assets'), ('parallax', 'mobile')})


def asset_files(root):
    return {
        path.relative_to(root).as_posix(): path
        for path in root.rglob('*')
        if path.is_file() and not path.is_symlink() and path.resolve().is_relative_to(root)
        and is_allowed(path.relative_to(root))
    }


def stage(source, target):
    if target.exists() or target.is_relative_to(source):
        raise SystemExit('Stage into a new directory outside the build output.')
    files = asset_files(source)
    if 'index.html' not in files or not any(name.startswith('assets/') and name.endswith('.js') for name in files):
        raise SystemExit('Static build is incomplete.')
    for name, source_file in files.items():
        path = target / name
        path.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source_file, path)
    print(f'Staged {len(files)} compiled files in {target}')


def parse_range(value, length):
    match = re.fullmatch(r'bytes=(\d*)-(\d*)', value)
    if not match or length == 0:
        return None
    first, last = match.groups()
    if first:
        start, end = int(first), min(int(last), length - 1) if last else length - 1
    elif last and int(last) > 0:
        start, end = max(0, length - int(last)), length - 1
    else:
        return None
    return (start, end) if 0 <= start <= end < length else None


def serve(root, interface, port, device, trace_log):
    lan = ipaddress.IPv4Interface(interface)
    if not any(lan.network.subnet_of(network) for network in PRIVATE_NETWORKS):
        raise SystemExit('Bind to an RFC 1918 local-network interface.')
    if device and ipaddress.IPv4Address(device) not in lan.network:
        raise SystemExit('The testing device must be on the same subnet.')
    files = asset_files(root)
    if 'index.html' not in files or any(not is_allowed(path.relative_to(root))
                                       for path in root.rglob('*') if path.is_file() or path.is_symlink()):
        raise SystemExit('Serve a staged, static-only directory.')
    if trace_log and trace_log.is_relative_to(root):
        raise SystemExit('Keep the diagnostic log outside the served directory.')
    trace_lock = Lock()
    host = f'{lan.ip}:{port}'

    class Handler(BaseHTTPRequestHandler):
        protocol_version = 'HTTP/1.1'

        def address_string(self):
            return self.client_address[0]

        def do_HEAD(self):
            self.respond(send_body=False)

        def do_GET(self):
            self.respond(send_body=True)

        def permitted(self):
            client = ipaddress.IPv4Address(self.client_address[0])
            return (client in lan.network and (not device or str(client) in {device, str(lan.ip)})
                    and self.headers.get('Host') == host)

        def do_POST(self):
            if not trace_log or self.path != '/__quest/trace':
                self.send_error(501)
                return
            if (not self.permitted() or self.headers.get('X-Quest-Diagnostics') != '1'
                    or self.headers.get('Origin') not in {None, 'null', f'http://{host}'}
                    or self.headers.get('Sec-Fetch-Site') not in {None, 'same-origin'}):
                self.send_error(403)
                return
            try:
                length = int(self.headers.get('Content-Length', '0'))
                if not 0 < length <= 8192:
                    self.close_connection = True
                    self.send_error(413)
                    return
                self.connection.settimeout(5)
                trace = json.loads(self.rfile.read(length))
                if not isinstance(trace, dict) or not isinstance(trace.get('checkpoint'), str):
                    raise ValueError('Missing checkpoint')
            except (ValueError, UnicodeError, TimeoutError):
                self.close_connection = True
                self.send_error(400)
                return
            with trace_lock:
                if trace_log.exists() and trace_log.stat().st_size >= 1024 * 1024:
                    trace_log.replace(trace_log.with_suffix('.previous.jsonl'))
                with trace_log.open('a', encoding='utf-8') as log:
                    log.write(json.dumps(trace, separators=(',', ':')) + '\n')
            self.send_response(204)
            self.end_headers()

        def respond(self, send_body):
            if not self.permitted():
                self.send_error(403)
                return
            requested = unquote(urlsplit(self.path).path)
            if requested in CLIENT_ROUTES:
                key = 'press.html' if requested == '/press' and 'press.html' in files else 'index.html'
            else:
                key = requested.removeprefix('/')
            path = files.get(key)
            if path is None:
                self.send_error(404)
                return
            with path.open('rb') as content:
                length = path.stat().st_size
                start, end = 0, length - 1
                byte_range = self.headers.get('Range')
                if byte_range:
                    interval = parse_range(byte_range, length)
                    if interval is None:
                        self.send_response(416)
                        self.send_header('Content-Range', f'bytes */{length}')
                        self.send_header('Content-Length', '0')
                        self.end_headers()
                        return
                    start, end = interval
                self.send_response(206 if byte_range else 200)
                self.send_header('Content-Type', MIME.get(path.suffix) or mimetypes.guess_type(path)[0] or 'application/octet-stream')
                self.send_header('Content-Length', str(end - start + 1))
                self.send_header('Accept-Ranges', 'bytes')
                self.send_header('Cache-Control', 'no-store')
                self.send_header('X-Content-Type-Options', 'nosniff')
                self.send_header('Referrer-Policy', 'no-referrer')
                if byte_range:
                    self.send_header('Content-Range', f'bytes {start}-{end}/{length}')
                self.end_headers()
                if send_body:
                    content.seek(start)
                    try:
                        remaining = end - start + 1
                        while remaining:
                            chunk = content.read(min(remaining, 65536))
                            if not chunk:
                                break
                            self.wfile.write(chunk)
                            remaining -= len(chunk)
                    except (BrokenPipeError, ConnectionResetError):
                        pass

    class StaticServer(ThreadingHTTPServer):
        request_queue_size = 32
        allow_reuse_address = True

    with StaticServer((str(lan.ip), port), Handler) as server:
        print(f'http://{lan.ip}:{port}/?questDiagnostics=1 (allowed: {device or lan.network})', flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest='command', required=True)
    stage_parser = commands.add_parser('stage')
    stage_parser.add_argument('source', type=Path)
    stage_parser.add_argument('target', type=Path)
    serve_parser = commands.add_parser('serve')
    serve_parser.add_argument('root', type=Path)
    serve_parser.add_argument('--interface', required=True, help='Private IPv4 address and prefix, e.g. 192.168.1.8/24')
    serve_parser.add_argument('--port', required=True, type=int)
    serve_parser.add_argument('--device', help='Optional iPhone IPv4 address')
    serve_parser.add_argument('--diagnostic-log', type=Path, help='Optional write-only local checkpoint receiver log')
    options = parser.parse_args()
    if options.command == 'stage':
        stage(options.source.resolve(), options.target.resolve())
    else:
        serve(options.root.resolve(), options.interface, options.port, options.device,
              options.diagnostic_log.resolve() if options.diagnostic_log else None)


if __name__ == '__main__':
    main()
