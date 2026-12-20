import asyncio
import os
import sys
import win32api
import win32event
import winerror
from pathlib import Path

from aiohttp import web, WSMsgType
from bridge import Bridge
from rpc import Rpc
from voice import MAX_BYTES, dictate

HOST = "127.0.0.1"
PORT = int(os.getenv('ANDREWSCHAT_PORT', '8765'))
URL = f"http://{HOST}:{PORT}"
STATIC = Path(__file__).parent / "static"
clients = {}
stop = asyncio.Event()
timer = None


@web.middleware
async def protect(request, handler):
    if request.host != f"{HOST}:{PORT}" or request.headers.get("Origin", URL) != URL:
        raise web.HTTPForbidden()
    response = await handler(request)
    response.headers.update({
        "Content-Security-Policy": f"default-src 'self'; img-src 'self' data:; connect-src 'self' ws://{HOST}:{PORT}; "
                                   "frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
        "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"})
    return response


async def serve(ws, bridge, msg):
    try:
        result = await bridge.handle(msg["action"], msg.get("params", {}))
        reply = {"result": result}
    except Exception as exc:
        reply = {"error": str(exc) or type(exc).__name__}
    if not ws.closed:
        await ws.send_json({"id": msg["id"], **reply})


async def socket(request):
    global timer
    if request.headers.get("Origin") != URL:
        raise web.HTTPForbidden()
    ws = web.WebSocketResponse(heartbeat=20, max_msg_size=16 * 1024**2)
    await ws.prepare(request)
    tab = request.query.get('tab')
    clients[ws] = tab
    if timer:
        timer.cancel()
    bridge = Bridge(ws.send_json)
    bridge.rpc = Rpc(bridge.dispatch)
    tasks = set()
    try:
        await bridge.rpc.open()
        print("Codex PID", bridge.rpc.proc.pid, flush=True)
        def disconnected(reader):
            if not reader.cancelled() and not ws.closed:
                asyncio.create_task(ws.close(code=1011, message=b"Codex disconnected"))
        bridge.rpc.reader.add_done_callback(disconnected)
        await ws.send_json({"event": "ready", "data": str(Path.cwd())})
        async for message in ws:
            if message.type != WSMsgType.TEXT:
                break
            task = asyncio.create_task(serve(ws, bridge, message.json()))
            tasks.add(task)
            task.add_done_callback(tasks.discard)
    except Exception as exc:
        if not ws.closed:
            await ws.send_json({"event": "fatal", "data": str(exc)})
    finally:
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        await bridge.rpc.close()
        clients.pop(ws, None)
        if not clients:
            timer = asyncio.get_running_loop().call_later(0.8, stop.set)
    return ws


async def leave(request):
    if request.headers.get("Origin") != URL:
        raise web.HTTPForbidden()
    tab = request.query.get("tab")
    for ws, key in list(clients.items()):
        if tab and key == tab:
            await ws.close()
    return web.Response(status=204)


async def index(request):
    return web.FileResponse(STATIC / "index.html")


async def shutdown(app):
    await asyncio.gather(*(ws.close() for ws in list(clients)))


def on_loop_error(loop, context):
    # Chrome can reset a closed TCP socket before the Windows proactor calls shutdown.
    exc = context.get("exception")
    if (isinstance(exc, ConnectionResetError) and getattr(exc, "winerror", None) == 10054
            and "_ProactorBasePipeTransport._call_connection_lost" in context.get("message", "")):
        return
    loop.default_exception_handler(context)


async def main():
    global timer
    asyncio.get_running_loop().set_exception_handler(on_loop_error)
    app = web.Application(middlewares=[protect], client_max_size=MAX_BYTES+1)
    app.router.add_post('/dictate', dictate)
    app.router.add_get("/", index)
    app.router.add_post("/leave", leave)
    app.router.add_get("/ws", socket)
    app.router.add_static("/static", STATIC)
    app.on_shutdown.append(shutdown)
    runner = web.AppRunner(app)
    await runner.setup()
    try:
        await web.TCPSite(runner, HOST, PORT).start()
        print("Andrew's Chat for Codex", URL, "- Beenden mit Strg+C", flush=True)
        timer = asyncio.get_running_loop().call_later(120, stop.set)
        if "--open" in sys.argv and not os.getenv("ANDREWSCHAT_NO_BROWSER"):
            os.startfile(URL)
        await stop.wait()
    finally:
        await runner.cleanup()


if __name__ == "__main__":
    # Keep the handle alive until this instance exits.
    instance = win32event.CreateMutex(None, False, f"Local\\AndrewsChatForCodex-{PORT}")
    if win32api.GetLastError() == winerror.ERROR_ALREADY_EXISTS:
        sys.exit(0)
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
