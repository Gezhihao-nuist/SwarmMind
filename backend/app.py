"""Local development API and allowlisted static application. Never bind to a LAN."""
import argparse
import json
import sys
import webbrowser
from pathlib import Path
from socketserver import ThreadingMixIn
from wsgiref.simple_server import make_server, WSGIServer
from algorithms import batch, rescue, dynamic, mission
from algorithms.motion import simulate
from algorithms.deploy import compare, SCHEMA as DEPLOY_SCHEMA
from algorithms.radio import radio_snapshot
from algorithms.world import DEFAULT, generate, SCHEMA

ROOT = Path(__file__).resolve().parents[1]
class LocalServer(ThreadingMixIn, WSGIServer):
    """Concurrent local asset delivery, including browsers that pre-open idle sockets."""
    request_queue_size = 64
    daemon_threads = True

    def get_request(self):
        conn, address = super().get_request()
        conn.settimeout(30)
        return conn, address


VERSION = "0.14.0-rc.1"
MAX_BODY = 2_000_000
STATIC = {path: ROOT/"启动.html" for path in
          ("/", "/dynamic.html", "/rescue.html", "/lab.html", "/demo.html", "/index.html")}
STATIC.update({"/frontend/"+p.name: p for p in (ROOT/"frontend").iterdir()
               if p.suffix in (".css", ".js", ".svg", ".jpg", ".png") and p.is_file() and not p.is_symlink()})
MIME = {".png":"image/png", ".jpg": "image/jpeg", ".js": "text/javascript", ".html": "text/html", ".css": "text/css", ".svg": "image/svg+xml"}


def canonical(data):
    return json.dumps(data, ensure_ascii=False, allow_nan=False, sort_keys=True,
                      separators=(",", ":")).encode("utf-8")


def verify(world):
    if not isinstance(world, dict) or world.get("schema") != SCHEMA:
        raise ValueError("不兼容的场景版本")
    if canonical(world) != canonical(generate(world.get("config"))):
        raise ValueError("场景与配置不一致")
    return {"valid": True, "schema": SCHEMA}


def same_snapshot(a, b):
    if type(a) in (int, float) and type(b) in (int, float):
        return abs(a-b) <= 1.000001e-6
    if type(a) is not type(b):
        return False
    if isinstance(a, dict):
        return a.keys() == b.keys() and all(same_snapshot(v,b[k]) for k,v in a.items())
    if isinstance(a, list):
        return len(a)==len(b) and all(same_snapshot(x,y) for x,y in zip(a,b))
    return a == b


def app(env, start_response):
    def send(code, data, mime="application/json"):
        payload = data if isinstance(data, bytes) else canonical(data)
        start_response(code, [("Content-Type", mime+"; charset=utf-8"),
                              ("Content-Length", str(len(payload))),
                              ("Cache-Control", "no-store"),
                              ("X-Content-Type-Options", "nosniff"),
                              ("Content-Security-Policy", "default-src 'self'; img-src 'self' data: blob:; connect-src 'self' https://s3.amazonaws.com/elevation-tiles-prod/terrarium/ https://tiles.openfreemap.org https://tiles.maps.eox.at/map; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'")])
        return [payload]
    method, path = env["REQUEST_METHOD"], env["PATH_INFO"]
    if env.get("HTTP_HOST", "").split(":")[0] not in ("localhost", "127.0.0.1"):
        return send("400 Bad Request", {"error": "仅本机访问"})
    if method == "GET":
        if path == "/api/v1/health":
            return send("200 OK", {"version": VERSION, "schema": SCHEMA})
        if path in STATIC:
            f = STATIC[path]
            return send("200 OK", f.read_bytes(), MIME[f.suffix])
    if path not in ("/api/v1/world", "/api/v1/verify", "/api/v1/simulate", "/api/v1/radio", "/api/v1/deploy", "/api/v1/batch", "/api/v1/rescue", "/api/v1/dynamic", "/api/v1/mission"):
        return send("404 Not Found", {"error": "未知路径"})
    if method != "POST":
        return send("405 Method Not Allowed", {"error": "只接受 POST"})
    if env.get("CONTENT_TYPE", "").split(";")[0].strip() != "application/json":
        return send("415 Unsupported Media Type", {"error": "需要 JSON"})
    try:
        size = int(env.get("CONTENT_LENGTH") or 0)
        limit = 4_000_000 if path == "/api/v1/mission" else MAX_BODY
        if not 0 < size <= limit:
            return send("413 Payload Too Large", {"error": "请求体大小无效"})
        obj = json.loads(env["wsgi.input"].read(size).decode("utf-8"))
        result = {"world": generate, "verify": verify, "simulate": simulate, "radio": radio_snapshot, "deploy": compare, "batch": batch.execute, "rescue": rescue.execute, "dynamic": dynamic.execute, "mission": mission.execute}[path.rsplit("/", 1)[1]](obj)
        return send("200 OK", result)
    except (ValueError, RecursionError, OverflowError):
        return send("400 Bad Request", {"error": "配置、格式或场景内容不匹配"})


def main():
    parser = argparse.ArgumentParser(description="SwarmMind 环境服务")
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument("--generate", action="store_true")
    modes.add_argument("--verify", type=Path)
    modes.add_argument("--simulate", type=Path, help="从运行配置生成完整轨迹")
    modes.add_argument("--mission", type=Path, help="统一三维通信任务")
    modes.add_argument("--dynamic", type=Path, help="复算动态救援配对实验")
    modes.add_argument("--rescue", type=Path, help="W07 复算三维救援实验")
    modes.add_argument("--batch", type=Path, help="运行或复算配对实验")
    modes.add_argument("--deploy", type=Path, help="运行或复核三策略部署对照")
    modes.add_argument("--radio", type=Path, help="计算指定帧的无线通信快照")
    parser.add_argument("--config", type=Path)
    parser.add_argument("--port", type=int, default=8848)
    parser.add_argument("--open", action="store_true")
    args = parser.parse_args()
    if args.dynamic or args.mission:
        engine = mission if args.mission else dynamic
        data = json.loads((args.mission or args.dynamic).read_text("utf-8-sig"))
        full = isinstance(data, dict) and data.get("schema") in ((mission.SCHEMA,mission.CITY_SCHEMA) if args.mission else (dynamic.SCHEMA,))
        result = engine.execute(data.get("request") if full else data)
        if full and canonical(data) != canonical(result):
            raise ValueError("动态实验复算不一致")
        sys.stdout.buffer.write(canonical(result)+b"\n")
        return
    if args.rescue:
        data = json.loads(args.rescue.read_text("utf-8-sig"))
        full = isinstance(data,dict) and data.get("schema")==rescue.SCHEMA
        result = rescue.execute(data.get("request") if full else data)
        if full and not same_snapshot(data,result):
            raise ValueError("救援实验复算不一致")
        sys.stdout.buffer.write(canonical(result)+b"\n")
        return
    if args.batch:
        data = json.loads(args.batch.read_text("utf-8-sig"))
        full = isinstance(data,dict) and data.get("schema")==batch.SCHEMA
        result = batch.verify(data) if full else batch.execute(data)
        sys.stdout.buffer.write(canonical(result)+b"\n")
        return
    if args.deploy:
        data = json.loads(args.deploy.read_text("utf-8"))
        verify_result = isinstance(data,dict) and data.get("schema")==DEPLOY_SCHEMA
        result = compare(data.get("request") if verify_result else data)
        if verify_result and not same_snapshot(data,result):
            raise ValueError("部署结果与复算不一致")
        sys.stdout.buffer.write(canonical(result)+b"\n")
        return
    if args.radio:
        spec = json.loads(args.radio.read_text("utf-8"))
        if isinstance(spec, dict) and spec.get("schema") == "swarmmind.radio/1":
            original = spec
            spec = spec.get("request")
            result = radio_snapshot(spec)
            if not same_snapshot(result, original):
                raise ValueError("通信快照与复算不一致")
        else:
            result = radio_snapshot(spec)
        sys.stdout.buffer.write(canonical(result)+b"\n")
        return
    if args.simulate:
        result = simulate(json.loads(args.simulate.read_text("utf-8")))
        sys.stdout.buffer.write(canonical(result)+b"\n")
        return
    if args.generate or args.verify:
        if args.verify:
            result = verify(json.loads(args.verify.read_text("utf-8")))
        else:
            result = generate(json.loads(args.config.read_text("utf-8")) if args.config else DEFAULT)
        sys.stdout.buffer.write(canonical(result)+b"\n")
        return
    if args.config:
        parser.error("--config 需要 --generate")
    with make_server("127.0.0.1", args.port, app, server_class=LocalServer) as http:
        url = f"http://127.0.0.1:{http.server_port}/"
        print("SwarmMind", url, "Ctrl+C 停止", flush=True)
        if args.open:
            webbrowser.open(url)
        http.serve_forever()


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, RecursionError) as exc:
        sys.exit(f"启动或校验失败：{exc}。可双击 启动.html 进入离线模式。")
    except KeyboardInterrupt:
        pass
