"""W01 reference generator. All geometry uses integer centimetres (east, north, up)."""
from math import isqrt

SCHEMA = "swarmmind.world/1"
N = 48
DEFAULT = dict(kind="bamboo", seed=2026, size=120, relief=12, density=64, drones=10, users=60)
LIMITS = {"seed": (0, 4294967295), "relief": (0, 30), "density": (0, 100),
          "drones": (1, 100), "users": (0, 500)}


def validate(c):
    if type(c) is not dict or set(c) != set(DEFAULT):
        raise ValueError("配置必须完整且不含未知字段")
    if c["kind"] not in ("bamboo", "plain", "city", "hills"):
        raise ValueError("场景类型无效")
    if type(c["size"]) is not int or c["size"] not in (120, 180, 240):
        raise ValueError("地图边长无效")
    for key, (lo, hi) in LIMITS.items():
        if type(c[key]) is not int or not lo <= c[key] <= hi:
            raise ValueError(f"{key} 需要 {lo} 到 {hi} 之间的整数")


def stream(seed, salt):
    state = seed ^ salt

    def next_int(bound):
        nonlocal state
        state = (1664525 * state + 1013904223) & 0xffffffff
        return state * bound >> 32
    return next_int


def elevation(h, side, x, y):
    """Sample the very same two triangles per cell used by the front end."""
    cell = side // N
    ix, iy = min(N-1, x // cell), min(N-1, y // cell)
    dx, dy = x-ix*cell, y-iy*cell
    i = iy*(N+1)+ix
    a, b, c, d = h[i], h[i+1], h[i+N+1], h[i+N+2]
    if dx + dy <= cell:
        return (a*(cell-dx-dy) + b*dx + c*dy) // cell
    return (d*(dx+dy-cell) + b*(cell-dy) + c*(cell-dx)) // cell


def terrain(config):
    rnd = stream(config["seed"], 11)
    knots = [rnd(1001) for _ in range(64)]
    scale = config["relief"] * 100
    cell = 8
    weights = [3*i*i*cell-2*i**3 for i in range(cell)]
    den = cell**3
    out = []
    for j in range(N+1):
        for i in range(N+1):
            k = (j//cell)*8+i//cell
            u, v = weights[i % cell], weights[j % cell]
            s = (knots[k]*(den-u)+knots[k+1]*u)*(den-v)
            s += (knots[k+8]*(den-u)+knots[k+9]*u)*v
            out.append(s*scale//(1000*den**2))
    return out


def obstacles(config, side, ground):
    rnd = stream(config["seed"], 23)
    city = config["kind"] == "city"
    n = 8 if city else dict(bamboo=30, plain=7, hills=17)[config["kind"]]
    out = []
    for j in range(n):
        for i in range(n):
            # The central clearing provides a visible service corridor.
            x = (i*1000+210+rnd(580))*side//(n*1000)
            y = (j*1000+210+rnd(580))*side//(n*1000)
            rank, code = rnd(100), rnd(10000)
            if rank >= config["density"]:
                continue
            if city:
                x, y = (2*i+1)*side//(2*n), (2*j+1)*side//(2*n)
                radius, height, kind = 340+code % 220, 600+code % 2600, "block"
            else:
                if abs(2*x-side) < side//5 and abs(2*y-side) < side*3//4:
                    continue
                kind = "bamboo" if config["kind"] == "bamboo" else "tree"
                radius, height = (13, 680+code % 970) if kind == "bamboo" else (30, 360+code % 650)
            out.append([kind, x, y, ground(x, y), radius, height, code])
    return out


def generate(config):
    validate(config)
    side = config["size"]*100
    h = terrain(config)

    def ground(x, y):
        return elevation(h, side, x, y)

    objects = obstacles(config, side, ground)

    def allowed(x, y):
        return all(abs(x-a) > r+55 or abs(y-b) > r+55 for _, a, b, _, r, _, _ in objects)

    def place(rand, x, y, margin, peers=()):
        for _ in range(400):
            if allowed(x, y) and all((x-a)**2+(y-b)**2 >= 200**2 for _, a, b, _ in peers):
                return x, y
            x, y = margin+rand(side-2*margin), margin+rand(side-2*margin)
        raise ValueError("未找到可放置位置，请降低密度")

    gateway = (side//2, side//10)
    gateway = place(stream(config["seed"], 37), *gateway, 200)
    nodes = [["GW", *gateway, ground(*gateway)+300]]
    rand = stream(config["seed"], 41)
    count = config["drones"]
    rows = isqrt(count)
    for j in range(rows):
        cols = ((j+1)*count)//rows-(j*count)//rows
        for i in range(cols):
            x = (i*1000+400+rand(201))*side//(cols*1000)
            y = (j*1000+400+rand(201))*side//(rows*1000)
            x, y = place(rand, x, y, 300, nodes[1:])
            nodes.append(["U%02d" % len(nodes), x, y, ground(x, y)+1800+rand(501)])
    rand = stream(config["seed"], 53)
    for i in range(config["users"]):
        x, y = place(rand, 100+rand(side-200), 100+rand(side-200), 100)
        nodes.append(["P%03d" % (i+1), x, y, ground(x, y)+150])
    return dict(schema=SCHEMA, config=dict(config), grid=N, heights=h,
                objects=objects, nodes=nodes)
