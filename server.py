import http.server
import urllib.parse
import base64
import sys

class Handler(http.server.BaseHTTPRequestHandler):
    def do_OPTIONS(self):
        self.send_response(200, "ok")
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'POST, OPTIONS')
        self.send_header("Access-Control-Allow-Headers", "X-Requested-With, Content-type")
        self.end_headers()

    def do_POST(self):
        content_length = int(self.headers['Content-Length'])
        post_data = self.rfile.read(content_length).decode('utf-8')
        data = urllib.parse.parse_qs(post_data)
        
        filename = data['filename'][0]
        base64_data = data['image'][0].split(',')[1]
        
        with open(filename, 'wb') as f:
            f.write(base64.b64decode(base64_data))
            
        self.send_response(200)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()
        self.wfile.write(b"OK")
        print(f"Saved {filename}")

if __name__ == '__main__':
    server = http.server.HTTPServer(('127.0.0.1', 8999), Handler)
    print("Serving on 8999")
    server.handle_request() # 16
    server.handle_request() # 48
    server.handle_request() # 128
    print("Done")
