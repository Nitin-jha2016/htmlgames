#!/usr/bin/env python3
"""
CyberBreak 3D - Dedicated Local HTTP Server & Leaderboard REST API
Zero external dependencies (uses standard library http.server).
"""

import os
import sys
import json
import socket
from http.server import SimpleHTTPRequestHandler, HTTPServer
from datetime import datetime

PORT = 8000
DATA_FILE = os.path.join(os.path.dirname(__file__), 'leaderboard_data.json')

DEFAULT_SCORES = [
    {"id": "seed_1", "name": "NEO_BREAKER", "score": 48500, "level": 5, "maxCombo": 14, "date": "2026-11-10T12:00:00Z", "badge": "👑 Legend"},
    {"id": "seed_2", "name": "CYBER_NINJA", "score": 39200, "level": 5, "maxCombo": 11, "date": "2026-11-11T15:30:00Z", "badge": "⚡ Master"},
    {"id": "seed_3", "name": "VORTEX_99", "score": 31800, "level": 4, "maxCombo": 9, "date": "2026-11-12T09:15:00Z", "badge": "🔥 Elite"},
    {"id": "seed_4", "name": "SYNTH_WAVE", "score": 26400, "level": 4, "maxCombo": 8, "date": "2026-11-12T18:40:00Z", "badge": "💎 Pro"},
    {"id": "seed_5", "name": "GLITCH_GOD", "score": 21900, "level": 3, "maxCombo": 7, "date": "2026-11-13T08:20:00Z", "badge": "💎 Pro"},
    {"id": "seed_6", "name": "RETRO_QUEEN", "score": 17500, "level": 3, "maxCombo": 6, "date": "2026-11-13T10:05:00Z", "badge": "⭐ Veteran"},
    {"id": "seed_7", "name": "BYTE_RUNNER", "score": 14200, "level": 2, "maxCombo": 5, "date": "2026-11-13T11:45:00Z", "badge": "⭐ Veteran"},
    {"id": "seed_8", "name": "PIXEL_PUNK", "score": 11000, "level": 2, "maxCombo": 4, "date": "2026-11-13T12:10:00Z", "badge": "🚀 Rookie"}
]

def load_scores():
    if os.path.exists(DATA_FILE):
        try:
            with open(DATA_FILE, 'r', encoding='utf-8') as f:
                data = json.load(f)
                if isinstance(data, list) and len(data) > 0:
                    return data
        except Exception as e:
            print(f"[!] Error loading {DATA_FILE}: {e}")
    return list(DEFAULT_SCORES)

def save_scores(scores):
    try:
        with open(DATA_FILE, 'w', encoding='utf-8') as f:
            json.dump(scores, f, indent=2)
    except Exception as e:
        print(f"[!] Error saving {DATA_FILE}: {e}")

class GameRequestHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        # Enable CORS and disable aggressive caching for local development
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.send_header('Cache-Control', 'no-cache, no-store, must-revalidate')
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(200)
        self.end_headers()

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

        if self.path == '/api/leaderboard':
            scores = load_scores()
            payload = json.dumps(scores).encode('utf-8')
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
            return
        
        return super().do_GET()

    def do_POST(self):
        if self.path == '/api/leaderboard':
            content_length = int(self.headers.get('Content-Length', 0))
            post_data = self.rfile.read(content_length)
            try:
                new_entry = json.loads(post_data.decode('utf-8'))
                scores = load_scores()

                entry = {
                    "id": f"srv_{int(datetime.utcnow().timestamp() * 1000)}",
                    "name": str(new_entry.get('name', 'PILOT')).strip().upper()[:14],
                    "score": int(new_entry.get('score', 0)),
                    "level": int(new_entry.get('level', 1)),
                    "maxCombo": int(new_entry.get('maxCombo', 1)),
                    "bricksDestroyed": int(new_entry.get('bricksDestroyed', 0)),
                    "timeSeconds": int(new_entry.get('timeSeconds', 0)),
                    "date": datetime.utcnow().isoformat() + "Z",
                    "badge": new_entry.get('badge', '⭐ Veteran')
                }

                scores.append(entry)
                scores.sort(key=lambda x: x['score'], reverse=True)
                scores = scores[:50] # Retain top 50
                save_scores(scores)

                resp = json.dumps({"status": "success", "entry": entry, "scores": scores}).encode('utf-8')
                self.send_response(201)
                self.send_header('Content-Type', 'application/json')
                self.send_header('Content-Length', str(len(resp)))
                self.end_headers()
                self.wfile.write(resp)
                return
            except Exception as e:
                err = json.dumps({"status": "error", "message": str(e)}).encode('utf-8')
                self.send_response(400)
                self.send_header('Content-Type', 'application/json')
                self.send_header('Content-Length', str(len(err)))
                self.end_headers()
                self.wfile.write(err)
                return

        self.send_response(404)
        self.end_headers()

def find_available_port(start_port=8000, max_attempts=20):
    for port in range(start_port, start_port + max_attempts):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            if s.connect_ex(('localhost', port)) != 0:
                return port
    return start_port

def run_server():
    port = find_available_port(PORT)
    server_address = ('', port)
    httpd = HTTPServer(server_address, GameRequestHandler)
    print("=" * 65)
    print("  🚀 CYBERBREAK 3D - GAME SERVER ONLINE")
    print(f"  🎮 Open in your browser: http://localhost:{port}")
    print(f"  🏆 Leaderboard API ready at: http://localhost:{port}/api/leaderboard")
    print("=" * 65)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n[!] Shutting down server...")
        httpd.server_close()

if __name__ == '__main__':
    run_server()
