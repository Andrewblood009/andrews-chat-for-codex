import asyncio
import json
import shutil
import subprocess
from contextlib import suppress

import win32api
import win32job


def guard(pid):
    job = win32job.CreateJobObject(None, "")
    kind = win32job.JobObjectExtendedLimitInformation
    info = win32job.QueryInformationJobObject(job, kind)
    info["BasicLimitInformation"]["LimitFlags"] |= win32job.JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
    win32job.SetInformationJobObject(job, kind, info)
    handle = win32api.OpenProcess(0x101, False, pid)
    try:
        win32job.AssignProcessToJobObject(job, handle)
    finally:
        handle.Close()
    return job


class Rpc:
    def __init__(self, event, factory=asyncio.create_subprocess_exec):
        self.event = event
        self.factory = factory
        self.seq = 0
        self.pending = {}
        self.proc = self.job = self.reader = None

    async def open(self):
        pipe = asyncio.subprocess.PIPE
        self.proc = await self.factory(
            shutil.which("codex.exe") or "codex.exe", "app-server",
            "--enable", "default_mode_request_user_input",
            stdin=pipe, stdout=pipe, limit=128 * 1024**2,
            creationflags=subprocess.CREATE_NO_WINDOW)
        try:
            if self.proc.pid:
                self.job = guard(self.proc.pid)
            self.reader = asyncio.create_task(self.listen())
            result = await self.call("initialize", {
                "clientInfo": {"name": "andrews-chat-for-codex", "version": "1.0.0"}})
            await self.send({"method": "initialized"})
            return result
        except BaseException:
            await self.close()
            raise

    async def send(self, msg):
        self.proc.stdin.write(json.dumps(msg, ensure_ascii=False).encode() + b"\n")
        await self.proc.stdin.drain()

    async def call(self, method, params=None):
        if self.reader.done():
            raise ConnectionError("Codex getrennt. Seite neu laden.")
        self.seq += 1
        key = self.seq
        fut = self.pending[key] = asyncio.get_running_loop().create_future()
        try:
            msg = {"id": key, "method": method}
            if params is not None:
                msg["params"] = params
            await self.send(msg)
            return await asyncio.wait_for(fut, 90)
        finally:
            self.pending.pop(key, None)

    async def listen(self):
        try:
            while line := await self.proc.stdout.readline():
                msg = json.loads(line)
                if "method" in msg:
                    await self.event(msg)
                elif (fut := self.pending.get(msg.get("id"))) and not fut.done():
                    if "error" in msg:
                        fut.set_exception(RuntimeError(msg["error"]["message"]))
                    else:
                        fut.set_result(msg["result"])
        finally:
            for fut in self.pending.values():
                if not fut.done():
                    fut.set_exception(ConnectionError("Codex hat die Verbindung beendet."))

    async def close(self):
        if not self.proc:
            return
        try:
            self.proc.stdin.close()
            try:
                await asyncio.wait_for(self.proc.wait(), 3)
            except TimeoutError:
                if self.proc.returncode is None:
                    self.proc.kill()
        finally:
            if self.job:
                self.job.Close()
                self.job = None
            if self.reader:
                self.reader.cancel()
                with suppress(Exception, asyncio.CancelledError):
                    await self.reader
            await self.proc.wait()

