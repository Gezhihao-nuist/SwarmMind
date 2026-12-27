"""W02. Integer kinematics, simultaneous local actions and swept path checks."""
from dataclasses import dataclass
from .world import elevation, generate

STEP_MS, MAX_STEPS = 500, 600
SPEED, SLEW = (100, 100, 40), (25, 25, 10)
VISIBLE, CLEARANCE, SEPARATION = 3000, 50, 200
MODES = ("patrol", "hover")
ZERO = (0, 0, 0)


@dataclass(frozen=True)
class Local:
    tick: int
    own: tuple             # id, x, y, z, vx, vy, vz, last intervention
    home: tuple
    altitude: int
    edges: tuple           # west, east, south, north distances clipped at 5 m
    contacts: tuple        # id and relative offsets
    obstacles: tuple       # offset to nearest point on each detected box


def sense(world, states, index, tick):
    own = states[index]
    _, x, y, z = own[:4]
    n = len(states)
    contacts, boxes = [], []
    for node in (*states, world["nodes"][0], *world["nodes"][n+1:]):
        if node[0] == own[0]:
            continue
        dx, dy, dz = node[1]-x, node[2]-y, node[3]-z
        if dx*dx + dy*dy + dz*dz <= VISIBLE**2:
            contacts.append((node[0], dx, dy, dz))
    for _, a, b, base, r, height, _ in world["objects"]:
        if abs(a-x) > r+800 or abs(b-y) > r+800:
            continue
        dx = max(a-x-r, min(0, a-x+r))
        dy = max(b-y-r, min(0, b-y+r))
        dz = min(0, base+height-z)
        if dx*dx + dy*dy + dz*dz <= 800**2:
            boxes.append((dx, dy, dz))
    side = world["config"]["size"]*100
    edges = tuple(min(500, d) for d in (x, side-x, y, side-y))
    return Local(tick, tuple(own), tuple(world["nodes"][index+1][1:]),
                 z-elevation(world["heights"], side, x, y), edges, tuple(contacts), tuple(boxes))


def patrol(obs):
    """A moving square target around home with local separation and climb response."""
    uid, x, y = obs.own[:3]
    i = int(uid[1:])
    phase = (obs.tick + i*23) % 96
    a = (phase % 24)*100 - 1200
    dx, dy = ((a, -1200), (1200, a), (-a, 1200), (-1200, -a))[phase//24]
    vx = (obs.home[0]+dx-x)//4
    vy = (obs.home[1]+dy-y)//4
    vz = (2000 + (i % 3)*100 - obs.altitude)//5
    for peer, u, v, w in obs.contacts:
        if peer[0] == "U" and u*u+v*v+w*w < 600**2:
            vx -= u//3
            vy -= v//3
            vz += 40 if w < 0 or (w == 0 and i > int(peer[1:])) else -40
    for u, v, w in obs.obstacles:
        if u*u+v*v+w*w < 250**2 and w > -100:
            return 0, 0, 40
        if u*u+v*v+w*w < 450**2:
            vx -= u//3
            vy -= v//3
            vz = 40
    if obs.own[-1] == "object":
        return 0, 0, 40
    # Slow down before a map edge without disclosing the whole environment.
    west, east, south, north = (max(0, (d-100)//4) for d in obs.edges)
    return max(-west, min(vx, east)), max(-south, min(vy, north)), vz


def collide(a, va, b, vb):
    """Minimum relative squared distance on [0,1], compared without division."""
    x, y, z = a[1]-b[1], a[2]-b[2], a[3]-b[3]
    if abs(x) >= 400 or abs(y) >= 400 or abs(z) >= 280:
        return False  # separation plus twice the per-axis speed bound
    u, v, w = va[0]-vb[0], va[1]-vb[1], va[2]-vb[2]
    rr = x*x + y*y + z*z
    vv = u*u + v*v + w*w
    dot = x*u + y*v + z*w
    if dot >= 0:
        return rr < SEPARATION**2
    if -dot >= vv:
        return rr + 2*dot + vv < SEPARATION**2
    return (rr-SEPARATION**2)*vv < dot*dot


def terrain_clear(world, pos, vel):
    # Height is affine between crossings of x, y and x+y grid lines.
    # At t=p/q scale both the coordinates and the grid by q to avoid rounding t.
    side = world["config"]["size"]*100
    cell = side//world["grid"]
    x, y, z = pos
    u, v, w = vel
    times = [(0, 1), (1, 1)]
    for start, delta in ((x, u), (y, v), (x+y, u+v)):
        low, high = sorted((start, start+delta))
        for line in range((low//cell+1)*cell, high, cell):
            times.append((abs(line-start), abs(delta)))
    for p, q in times:
        # floor(height)+1 is a conservative bound in cm.
        ground = elevation(world["heights"], side*q, x*q+u*p, y*q+v*p)
        if z*q+w*p < (ground+501)*q:
            return False
    return True


def blocked(world, own, vel):
    x, y, z = own[1:4]
    u, v, w = vel
    side = world["config"]["size"]*100
    if not (CLEARANCE <= x+u <= side-CLEARANCE and
            CLEARANCE <= y+v <= side-CLEARANCE and z+w <= 6000):
        return "bounds"
    if not terrain_clear(world, (x, y, z), vel):
        return "terrain"
    for _, a, b, base, r, h, _ in world["objects"]:
        pad = r+CLEARANCE
        if min(z, z+w) > base+h+CLEARANCE or abs(x-a) > pad+abs(u) or abs(y-b) > pad+abs(v):
            continue
        # Closed slab intersection, box extends downward through terrain.
        lo, hi = 0, 1
        for origin, speed, lower, upper in ((x, u, a-pad, a+pad), (y, v, b-pad, b+pad),
                                             (z, w, 0, base+h+CLEARANCE)):
            if not speed:
                if not lower <= origin <= upper:
                    hi = -1
                    break
            else:
                t0, t1 = (lower-origin)/speed, (upper-origin)/speed
                lo, hi = max(lo, min(t0, t1)), min(hi, max(t0, t1))
        if lo <= hi:
            return "object"
    return ""


def advance(world, states, actions):
    if len(states) != len(actions):
        raise ValueError("动作数量错误")
    reasons, moves = [], []
    for own, action in zip(states, actions):
        if len(action) != 3 or any(type(c) is not int for c in action):
            raise ValueError("动作必须是三个整数")
        move = tuple(max(-s, old-d, min(s, old+d, target))
                     for target, old, s, d in zip(action, own[4:7], SPEED, SLEW))
        reason = blocked(world, own, move) if move != ZERO else ""
        reasons.append(reason)
        moves.append(ZERO if reason else move)
    # Reject conflicts as a batch. A newly held aircraft can block somebody else.
    while True:
        hold = set()
        for i, a in enumerate(states):
            for j in range(i):
                if collide(a, moves[i], states[j], moves[j]):
                    hold.update((i, j))
        changed = False
        for i in hold:
            if moves[i] != ZERO:
                moves[i], reasons[i], changed = ZERO, "peer", True
        if not changed:
            break
    return [[s[0], s[1]+u, s[2]+v, s[3]+w, u, v, w, reason]
            for s, (u, v, w), reason in zip(states, moves, reasons)]


class Simulation:
    def __init__(self, world, mode="patrol"):
        if mode not in MODES:
            raise ValueError("未知策略")
        self.world, self.mode = world, mode
        self.reset()

    def reset(self):
        self.frames = [[[node[0], *node[1:], *ZERO, ""] for node in self.world["nodes"]
                        if node[0].startswith("U")]]

    def step(self, controller=None):
        tick = len(self.frames)-1
        if tick >= MAX_STEPS:
            raise ValueError("已到达步数上限")
        old = self.frames[-1]
        if controller is None and self.mode == "hover":
            actions = [ZERO]*len(old)
        else:
            policy = controller or patrol
            actions = [policy(sense(self.world, old, i, tick)) for i in range(len(old))]
        self.frames.append(advance(self.world, old, actions))
        return self.frames[-1]


def simulate(spec):
    if type(spec) is not dict or set(spec) != {"config", "steps", "mode"}:
        raise ValueError("需要 config、steps、mode")
    if type(spec["steps"]) is not int or not 0 <= spec["steps"] <= MAX_STEPS:
        raise ValueError("步数需要 0 至 600 的整数")
    sim = Simulation(generate(spec["config"]), spec["mode"])
    for _ in range(spec["steps"]):
        sim.step()
    return dict(schema="swarmmind.trace/1", step_ms=STEP_MS, **spec, frames=sim.frames)
