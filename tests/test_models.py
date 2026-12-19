import asyncio
from unittest.mock import AsyncMock

from bridge import Bridge


def test_picker_reads_all_pages_and_skips_hidden():
    bridge = Bridge(AsyncMock())
    bridge.rpc = AsyncMock()
    first = {"displayName":"First", "model":"first", "hidden":False}
    last = {"displayName":"Last", "model":"last", "hidden":False}
    bridge.rpc.call.side_effect = [
        {"data":[first, {"model":"internal", "hidden":True}], "nextCursor":"more"},
        {"data":[last]}]
    assert asyncio.run(bridge.handle("models", {})) == [first, last]
    assert bridge.rpc.call.await_count == 2
    bridge.rpc.call.assert_awaited_with("model/list", {"includeHidden":False, "cursor":"more"})
