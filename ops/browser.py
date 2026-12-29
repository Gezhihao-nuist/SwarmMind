"""Real HTTP test. Requires available loopback, Node, Playwright and Chromium."""
from pathlib import Path
import subprocess
import sys
import threading
from wsgiref.simple_server import make_server

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from backend.app import app, LocalServer


def main():
    with make_server('127.0.0.1',0,app,server_class=LocalServer) as server:
        thread=threading.Thread(target=server.serve_forever,daemon=True)
        thread.start()
        try:
            subprocess.run(['node','tests/browser.cjs',str(server.server_port)],
                           cwd=ROOT,check=True,timeout=100)
        finally:
            server.shutdown()
            thread.join()


if __name__ == '__main__':
    try:
        main()
    except OSError as exc:
        sys.exit(f'BLOCKED: local HTTP fixture unavailable: {exc}')
