import asyncio
import json
from datetime import datetime
from unittest.mock import AsyncMock

import pytest

from bridge import Bridge, decision, event_data, quota
from rpc import Rpc


class MockProcess:
    pid = 0

    def __init__(self):
        self.stdin = self
        self.stdout = asyncio.StreamReader()
        self.sent = []
        self.end = asyncio.Event()
        self.responses = {}

    def write(self, line):
        msg = json.loads(line)
        self.sent.append(msg)
        if "id" not in msg or "method" not in msg:
            return
        response = self.responses.get(msg["method"], {})
        if response == "pending":
            return
        packet = {"id": msg["id"], "result": response}
        if response == "error":
            packet = {"id": msg["id"], "error": {"message": "Testfehler"}}
        self.feed(packet)

    def feed(self, msg):
        self.stdout.feed_data(json.dumps(msg).encode()+b"\n")

    async def drain(self):
        pass

    def close(self):
        self.stdout.feed_eof()
        self.end.set()

    async def wait(self):
        await self.end.wait()


async def setup():
    proc = MockProcess()
    bridge = Bridge(AsyncMock())
    bridge.rpc = Rpc(bridge.dispatch, AsyncMock(return_value=proc))
    await bridge.rpc.open()
    assert [m["method"] for m in proc.sent] == ["initialize","initialized"]
    return bridge, proc


def test_correlation_errors_and_close():
    async def check():
        bridge, proc = await setup()
        rpc = bridge.rpc
        proc.responses.update(a="pending", b="pending", bad="error")
        tasks = [asyncio.create_task(rpc.call(m)) for m in ("a","b")]
        await asyncio.sleep(0)
        for msg in reversed(proc.sent[-2:]):
            proc.feed({"id": msg["id"], "result": msg["method"]})
        assert await asyncio.gather(*tasks) == ["a","b"]
        with pytest.raises(RuntimeError, match="Testfehler"):
            await rpc.call("bad")
        task = asyncio.create_task(rpc.call("a"))
        await asyncio.sleep(0)
        proc.close()
        with pytest.raises(ConnectionError):
            await task
        await rpc.close()
        assert not rpc.pending
    asyncio.run(check())


@pytest.mark.parametrize("action,method,extra", [
    ("rename","thread/name/set",{"name":"Küche"}),
    ("archive","thread/archive",{}), ("restore","thread/unarchive",{}),
    ("stop","turn/interrupt",{"turnId":"t"}),
    ("steer","turn/steer",{"expectedTurnId":"t","input":[{"type":"text","text":"Hallo"}]}),
    ("fork","thread/fork",{"lastTurnId":"old"}), ("resume","thread/resume",{}),
    ("send","turn/start",{"input":[{"type":"text","text":"Hallo"}],"model":"m","effort":"high","summary":"auto"})
])
def test_actions(action, method, extra):
    async def check():
        bridge, proc = await setup()
        proc.responses[method] = {"thread":{"id":"b","turns":[]},"turn":{"id":"t"}}
        await bridge.handle(action, dict(id="a", name="Küche", last="old", turn="t",
                                         text="Hallo",model="m",effort="high"))
        assert proc.sent[-1] == {"id":2,"method":method,"params":{"threadId":"a",**extra}}
        await bridge.rpc.close()
        assert proc.end.is_set()
    asyncio.run(check())


def test_new_and_paginated():
    async def check():
        bridge, proc = await setup()
        from pathlib import Path
        cwd = str(Path.cwd())
        proc.responses["thread/start"] = {"thread":{"turns":[]}}
        await bridge.handle("new", dict(cwd=cwd,model="m"))
        assert proc.sent[-1]["params"] == {"cwd":cwd,"model":"m"}
        proc.responses["thread/resume"] = {"thread":{"id":"a","turns":[],"historyMode":"paginated"}}
        proc.responses["thread/turns/list"] = {"data":[{"id":"t","items":[]}]}
        thread = await bridge.handle("resume", {"id":"a"})
        assert thread["turns"][0]["id"] == "t"
        assert proc.sent[-1]["params"]["itemsView"] == "full"
        await bridge.rpc.close()
    asyncio.run(check())


def test_notifications_and_request():
    async def check():
        bridge, proc = await setup()
        params = dict(threadId="a",turnId="t",itemId="i",delta="Grüße")
        proc.feed({"method":"item/agentMessage/delta","params":params})
        proc.feed({"id":2,"method":"item/commandExecution/requestApproval","params":{}})
        await bridge.rpc.call("model/list")
        assert bridge.push.await_args_list[0].args[0] == {
            "event":"item/agentMessage/delta","data":params}
        await bridge.handle("answer",{"key":2,"allow":False})
        assert proc.sent[-1] == {"id":2,"result":{"decision":"decline"}}
        await bridge.rpc.close()
    asyncio.run(check())
    req = {"method":"item/permissions/requestApproval","params":{"permissions":{"network":{}}}}
    assert decision(req,{"allow":True}) == {"permissions":{"network":{}},"scope":"turn"}
    assert decision(req,{})["permissions"] == {}


def test_questions_require_explicit_answers():
    async def check():
        bridge, proc = await setup()
        req = dict(id=14, method="item/tool/requestUserInput",
                   params=dict(questions=[dict(id="q")], isBlocking=True))
        await bridge.dispatch(req)
        initial = len(proc.sent)
        for reply in [{}, {"q":{"answers":[" "]}}]:
            with pytest.raises(ValueError):
                await bridge.handle("answer", dict(key=14, allow=True, answers=reply))
        assert len(proc.sent) == initial and 14 in bridge.requests
        answer = {"q":{"answers":["Ja"]}}
        await bridge.handle("answer", dict(key=14, allow=True, answers=answer))
        assert proc.sent[-1] == {"id":14,"result":{"answers":answer}}
        await bridge.dispatch(dict(req,id=15))
        await bridge.dispatch(dict(method="serverRequest/resolved",params=dict(requestId=15)))
        assert 15 not in bridge.requests
        await bridge.rpc.close()
    asyncio.run(check())


def test_history_timestamps():
    async def check():
        bridge, proc = await setup()
        proc.responses["thread/items/list"] = {"data":[dict(
            turnId="two", item={"id":"m"}, startedAtMs=1234000, completedAtMs=1235000)]}
        turns = [dict(id=k,items=[dict(id="m",type="agentMessage")]) for k in ("one","two")]
        await bridge.message_times(dict(id="history",turns=turns))
        assert "startedAtMs" not in turns[0]["items"][0]
        assert turns[1]["items"][0]["startedAtMs"] == 1234000
        await bridge.rpc.close()
    asyncio.run(check())


def test_quota():
    limits = {"primary":{"usedPercent":22,"resetsAt":1812345678},
              "secondary":{"usedPercent":101}}
    data = event_data({"method":"account/rateLimits/updated","params":{"rateLimits":limits}})
    assert data == {"event":"quota","data":quota(limits)}
    assert data["data"]["primary"]["left"] == 78
    assert datetime.fromisoformat(data["data"]["primary"]["reset"]).timestamp() == 1812345678
    assert data["data"]["secondary"] == {"left":0,"reset":None}
