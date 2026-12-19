import asyncio
from rpc import Rpc


def test_read_only():
    async def ignore(message):
        pass

    async def check():
        client = Rpc(ignore)
        try:
            assert await client.open()
            assert (await client.call("model/list", {}))["data"]
            assert isinstance((await client.call("thread/list", {"limit": 1}))["data"], list)
            limits = await client.call("account/rateLimits/read")
            assert "primary" in limits["rateLimits"]
        finally:
            await client.close()
            assert client.proc.returncode is not None

    asyncio.run(check())
