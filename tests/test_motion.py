import copy
from dataclasses import FrozenInstanceError
import unittest
from algorithms.motion import (Simulation, advance, blocked, collide, sense,
                               simulate, SPEED, SLEW, ZERO, terrain_clear)
from algorithms.world import generate, DEFAULT
from backend.app import canonical
from test_api import request


class MotionTests(unittest.TestCase):
    def setUp(self):
        self.world = generate(dict(DEFAULT, density=0, relief=0, users=0, drones=2))

    def test_isolated_local_snapshot(self):
        self.world["nodes"][1:] = [["U01", 2000, 2000, 2000], ["U02", 5000, 2000, 2000]]
        sim = Simulation(self.world)
        obs = sense(self.world, sim.frames[0], 0, 0)
        self.assertEqual(obs.contacts, (("U02", 3000, 0, 0),))
        with self.assertRaises(FrozenInstanceError):
            obs.altitude = 0
        sim.frames[0][1][1] += 1
        self.assertFalse(sense(self.world, sim.frames[0], 0, 0).contacts)
        self.assertEqual(obs.contacts[0][1], 3000)

    def test_sync_and_reset(self):
        initial = copy.deepcopy(self.world)
        sim = Simulation(self.world)
        seen = []
        def controller(obs):
            seen.append(obs.own)
            return (999, -999, 999)
        sim.step(controller)
        self.assertEqual(seen, list(map(tuple, sim.frames[0])))
        self.assertEqual(sim.frames[1][0][4:7], [25,-25,10])
        sim.reset()
        self.assertEqual(len(sim.frames), 1)
        self.assertEqual(self.world, initial)
        with self.assertRaises(ValueError):
            sim.step(lambda obs: (1, 2, True))
        self.assertEqual(len(sim.frames), 1)

    def test_continuous_peer_minimum(self):
        a, b = ["U01", 500, 500, 1000], ["U02", 600, 690, 1000]
        self.assertTrue(collide(a, (100,0,0), b, (-100,0,0)))
        b[2] = 700
        self.assertFalse(collide(a, (100,0,0), b, (-100,0,0)))

    def test_cascade_and_permutation(self):
        states = [[f"U0{i}", x, 1000, 2000, vx, 0, 0, ""]
                  for i,(x,vx) in enumerate([(600,100),(825,100),(1050,-100)],1)]
        moves = [s[4:7] for s in states]
        new = advance(self.world, states, moves)
        self.assertEqual([s[7] for s in new], ["peer"]*3)
        self.assertEqual(new, advance(self.world, states[::-1], moves[::-1])[::-1])
        self.assertEqual([s[1] for s in new], [600,825,1050])

    def test_swept_object_and_boundary(self):
        self.world["objects"] = [["bamboo",1000,1000,0,13,2000,0]]
        a = ["U01", 900, 1000, 2000]
        self.assertEqual(blocked(self.world,a,(100,-100,0)), "object")
        a[3] = 2051
        self.assertEqual(blocked(self.world,a,(100,-100,0)), "")
        a[1] = 100
        self.assertEqual(blocked(self.world,a,(-51,0,0)), "bounds")
        self.assertEqual(blocked(self.world,a,(-50,0,0)), "")

    def test_ridge_between_endpoints(self):
        self.world["heights"][49*4+4] = 1000
        for x in [950,1050]:
            self.assertTrue(terrain_clear(self.world,(x,1000,1400),ZERO))
        self.assertFalse(terrain_clear(self.world,(950,1000,1400),(100,0,0)))

    def test_trajectory_limits(self):
        for kind in ("bamboo","hills","city","plain"):
            config = dict(DEFAULT,kind=kind,relief=30,seed=42,density=100)
            sim = Simulation(generate(config))
            for _ in range(120):
                old = sim.frames[-1]
                new = sim.step()
                for a,b in zip(old,new):
                    self.assertEqual([b[k]-a[k] for k in range(1,4)],b[4:7])
                    for k,(v,d) in enumerate(zip(SPEED,SLEW),4):
                        self.assertLessEqual(abs(b[k]),v)
                        self.assertLessEqual(abs(b[k]-a[k]),v if b[7] else d)
                    self.assertFalse(blocked(sim.world,a,b[4:7]))
                for i,a in enumerate(old):
                    for j,b in enumerate(old[:i]):
                        self.assertFalse(collide(a,new[i][4:7],b,new[j][4:7]))

    def test_edge_braking(self):
        self.world["nodes"][1][1:]=[1200,600,2000]
        self.world["nodes"][2][1:]=[9000,9000,2000]
        sim=Simulation(self.world)
        for _ in range(100):
            obs=sense(self.world,sim.frames[-1],0,0)
            self.assertTrue(all(0<=d<=500 for d in obs.edges))
            drone=sim.step()[0]
            self.assertNotEqual(drone[7],"bounds")
            self.assertGreaterEqual(min(drone[1:3]),100)

    def test_hover_repeat_and_cap(self):
        spec = dict(config=DEFAULT,steps=20,mode="hover")
        frames = simulate(spec)["frames"]
        self.assertEqual(frames, [frames[0]]*21)
        spec["mode"] = "patrol"
        a = simulate(spec)
        self.assertNotEqual(a["frames"][0],a["frames"][-1])
        self.assertEqual(a,simulate(spec))
        sim = Simulation(self.world,"hover")
        for _ in range(600):
            sim.step()
        with self.assertRaises(ValueError):
            sim.step()

    def test_simulate_endpoint(self):
        path = "/api/v1/simulate"
        spec = dict(config=DEFAULT,steps=3,mode="patrol")
        code,body = request(path,"POST",canonical(spec))
        self.assertEqual(code,200)
        self.assertEqual(body,canonical(simulate(spec)))
        for edit in (dict(steps=-1),dict(steps=True),dict(steps=601),dict(mode="invalid"),
                     dict(mode=[]), dict(config=None), dict(extra=True)):
            self.assertEqual(request(path,"POST",canonical({**spec,**edit}))[0],400)
        self.assertEqual(request(path)[0],405)
