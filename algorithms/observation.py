"""C architecture boundary: immutable simulated local geometry, not radio connectivity."""
from dataclasses import dataclass


@dataclass(frozen=True)
class Observation:
    own: tuple
    contacts: tuple


def observe(world, uid, radius_cm):
    if type(radius_cm) is not int or not 0 <= radius_cm <= 50000:
        raise ValueError("观测半径不合法")
    own = next((tuple(p) for p in world["nodes"] if p[0] == uid and p[0].startswith("U")), None)
    if own is None:
        raise ValueError("未找到该无人机")
    contacts = []
    for p in world["nodes"]:
        if p[0] == uid:
            continue
        delta = tuple(x-y for x, y in zip(p[1:], own[1:]))
        if sum(a*a for a in delta) <= radius_cm**2:
            contacts.append((p[0], *delta))
    return Observation(own, tuple(contacts))
