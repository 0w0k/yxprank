"""Exercise the actual DLL, window process and offline WebView without starting the game."""
import ctypes
import json
import sys
import time
from pathlib import Path

root = Path(sys.argv[1] if len(sys.argv) > 1 else "out").resolve()
bridge = ctypes.CDLL(str(root / "native" / "RankBridge.dll"))
bridge.yxmod_init.restype = bridge.exchange.restype = ctypes.c_char_p
assert bridge.yxmod_init(b"{}") == b"{}"

def exchange(key, **updates):
    state = dict(hero=1000001, career=0, strategies=[], round=1, panel="strategy", options=[24,14002,14017,14018])
    state.update(updates)
    data = json.dumps(dict(key=key, **state)).encode()
    for _ in range(400):
        reply = json.loads(bridge.exchange(data))
        if "error" in reply:
            raise RuntimeError(reply)
        if reply.get("key") == key:
            print(key, [(r["id"],r["total"],r["score"],r["scope"]) for r in reply["choices"]])
            return reply
        time.sleep(.15)
    raise TimeoutError(key)

def read(key, **updates):
    return exchange(key, **updates)["choices"]

rows = read("initial")
assert len(rows) == 4 and rows[0]["star"]
rows = read("refreshed", options=[999999,14017])
assert len(rows) == 2 and rows[0]["id"] == 14017 and not rows[1]["star"]
rows = read("next", round=4, career=1, strategies=[14002], panel="talent", options=[54,14])
assert rows[0]["total"] > 0
draw = exchange("draw", panel="dao", round=4, options=[27,11000019,999999], cards=[1000001,1010001,999999])
cards = {item["id"]: item["score"] for item in draw["cards"]}
assert cards[1000001] == cards[1010001] != "—" and cards[999999] == "—", cards
rows = draw["choices"]
assert rows[0]["id"] == 11000019 and rows[0]["star"] and float(rows[0]["score"]) > 1
assert rows[1]["id"] == 27 and rows[1]["score"] == "1.00"
assert rows[2]["total"] == 0 and rows[2]["score"] == "—"
rows = read("lateStrategy", round=13, career=1, strategies=[999999], options=[25,13002,13007,13009])
assert all(r["total"] > 0 and r["scope"] != "当前筛选" for r in rows)
rows = read("lateRealm", round=20, career=1, strategies=[999999], realm=5, panel="talent",
            options=[17,30008,30059,30116])
assert all(r["total"] > 0 and r["scope"] != "当前筛选" for r in rows)
# Wu Ce + painter: the two strategies have no joint matches in the original reports.
example = dict(hero=2000005, career=4, strategies=[31021,15021], panel="", options=[],
               exchangesLeft=3, cards=[22,4000001,4000002,4000003,4000004,4000061],
               hand=[4000001,4000002,4000003,4000004,4000061])
first = exchange("plan", **example, level=1, exchangesUsed=0)
assert first["peak"] > 1 and first["target"] > 0
assert any(c["swap"] for c in first["cards"])
assert 1 <= sum(c["keep"] for c in first["cards"]) <= 2
print("planning", first["peak"], first["target"], first["remaining"], first["cards"])
after = exchange("swap", **example, level=1, exchangesUsed=1)
assert after["remaining"] == max(0, min(3, first["target"] - 1))
for level in (2,3,4,5):
    reply = exchange("realm"+str(level), **example, level=level, round=7)
    assert (reply.get("peak",0)>0) == (level < 5)
skip = read("skip", hero=2000005, options=[31021,24,25])
assert all(r["count"] > 0 for r in skip)
bridge.exchange(b"{}")
