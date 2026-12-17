# Server lokal Fukoria tanpa cache (hanya untuk pengembangan). Jalankan: py -3 serve-nocache.py
import http.server, socketserver
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, max-age=0")
        super().end_headers()
socketserver.ThreadingTCPServer.allow_reuse_address = True
with socketserver.ThreadingTCPServer(("127.0.0.1", 8001), H) as s:
    print("Fukoria tanpa-cache di http://127.0.0.1:8001  (Ctrl+C untuk berhenti)")
    s.serve_forever()
