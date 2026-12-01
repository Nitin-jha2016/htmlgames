#!/usr/bin/env python3
"""
Wooden 3D Ludo - Local HTTP Server on Port 8000
"""

import os
import socket
from http.server import SimpleHTTPRequestHandler, HTTPServer

PORT = 8000

class LudoRequestHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache, no-store, must-revalidate')
        super().end_headers()

    def do_GET(self):
        if self.path == '/favicon.ico':
            svg_path = os.path.join(os.path.dirname(__file__), 'favicon.svg')
            if os.path.exists(svg_path):
                with open(svg_path, 'rb') as f:
                    data = f.read()
                self.send_response(200)
                self.send_header('Content-Type', 'image/svg+xml')
                self.send_header('Content-Length', str(len(data)))
                self.end_headers()
                self.wfile.write(data)
                return
        return super().do_GET()

def find_available_port(start_port=8000, max_attempts=20):
    for port in range(start_port, start_port + max_attempts):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            if s.connect_ex(('localhost', port)) != 0:
                return port
    return start_port

def run_server():
    port = find_available_port(PORT)
    httpd = HTTPServer(('', port), LudoRequestHandler)
    print("=" * 60)
    print("  🎲 WOODEN LUDO 3D - SERVER ONLINE")
    print(f"  🎮 Open in your browser: http://localhost:{port}")
    print("=" * 60)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        httpd.server_close()

if __name__ == '__main__':
    run_server()
