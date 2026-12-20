from workspace import workspace, inputs
from datetime import datetime
from pathlib import Path

SOURCES = ["cli", "vscode", "exec", "appServer", "subAgent", "subAgentReview",
           "subAgentCompact", "subAgentThreadSpawn", "subAgentOther", "unknown"]
ACTIONS = {"rename": "thread/name/set", "archive": "thread/archive",
           "restore": "thread/unarchive", "stop": "turn/interrupt"}
REQUESTS = {"item/commandExecution/requestApproval", "item/fileChange/requestApproval",
            "item/permissions/requestApproval", "execCommandApproval", "applyPatchApproval",
            "item/tool/requestUserInput", "mcpServer/elicitation/request"}


def quota(snapshot):
    result = {}
    for key in ("primary", "secondary"):
        window = snapshot.get(key)
        if window:
            reset = window.get("resetsAt")
            result[key] = {
                "left": min(100, max(0, 100 - window["usedPercent"])),
                "reset": datetime.fromtimestamp(reset).astimezone().isoformat()
                if reset is not None else None}
    return result


def event_data(msg):
    method, params = msg["method"], msg.get("params") or {}
    if method == "account/rateLimits/updated":
        return {"event": "quota", "data": quota(params["rateLimits"])}
    if method.startswith(("command/exec/", "turn/", "item/", "thread/")) or method == "error":
        return {"event": method, "data": params}


def decision(req, answer):
    method = req["method"]
    ok = answer.get("allow") is True
    if method == "item/permissions/requestApproval":
        return {"permissions": req["params"]["permissions"] if ok else {}, "scope": "turn"}
    if method == "item/tool/requestUserInput":
        answers = answer.get("answers", {})
        questions = req["params"]["questions"]
        if not ok or not questions or any(
                not any(isinstance(v, str) and v.strip()
                        for v in answers.get(q["id"], {}).get("answers", []))
                for q in questions):
            raise ValueError("Bitte jede Frage beantworten.")
        return {"answers": answers}
    if method == "mcpServer/elicitation/request":
        return {"action": "accept" if ok else "decline", "content": answer.get("content")}
    if method in ("execCommandApproval", "applyPatchApproval"):
        return {"decision": "approved" if ok else "abort"}
    return {"decision": "accept" if ok else "decline"}


class Bridge:
    def __init__(self, push):
        self.push = push
        self.requests = {}

    async def dispatch(self, msg):
        if "id" in msg:
            key = msg["id"]
            if msg["method"] not in REQUESTS:
                await self.rpc.send({"id": key, "error": {
                    "code": -32601, "message": "Client method unavailable"}})
                return
            self.requests[key] = msg
            await self.push({"event": "request", "data": msg})
        elif msg["method"] == "serverRequest/resolved":
            key = msg["params"]["requestId"]
            if self.requests.pop(key, None):
                await self.push({"event": "resolved", "data": key})
        elif data := event_data(msg):
            await self.push(data)

    async def pages(self, method, **params):
        rows = []
        while True:
            page = await self.rpc.call(method, params)
            rows.extend(page["data"])
            if not page.get("nextCursor"):
                return rows
            params["cursor"] = page["nextCursor"]

    async def handle(self, action, p):
        call = self.rpc.call
        if action == "workspace":
            return await workspace(call, p)
        if action == "answer":
            key = p["key"]
            if key not in self.requests:
                raise ValueError("Codex hat diese Anfrage bereits geschlossen.")
            result = decision(self.requests[key], p)
            self.requests.pop(key)
            await self.rpc.send({"id": key, "result": result})
            return
        if action == "quota":
            return quota((await call("account/rateLimits/read"))["rateLimits"])
        if action == "models":
            models = await self.pages("model/list", includeHidden=False)
            return [model for model in models if not model.get("hidden")]
        if action == "list":
            rows = await self.pages("thread/list", archived=p["archived"],
                                    sourceKinds=SOURCES, limit=100)
            return [{k: row.get(k) for k in ("cwd", "id", "name", "preview", "updatedAt", "status")}
                    for row in rows]
        args = {"threadId": p.get("id")}
        if action in ACTIONS:
            if action == "rename":
                args["name"] = p["name"].strip()
            if action == "stop":
                args["turnId"] = p["turn"]
            await call(ACTIONS[action], args)
            return
        if action == "steer":
            args.update(expectedTurnId=p["turn"], input=inputs(p))
            return await call("turn/steer", args)
        if action == "send":
            args.update(model=p["model"], effort=p.get("effort"), summary="auto",
                        input=inputs(p))
            return (await call("turn/start", args))["turn"]["id"]
        if action == "new":
            cwd = Path(p["cwd"])
            if not cwd.is_absolute() or not cwd.is_dir():
                raise ValueError("Bitte einen vorhandenen absoluten Projektpfad eingeben.")
            args = {"cwd": str(cwd), "model": p["model"]}
            if p.get("readOnly") is True:
                args["sandbox"] = "read-only"
        elif action == "fork" and p.get("last"):
            args["lastTurnId"] = p["last"]
        method = {"new": "thread/start", "resume": "thread/resume", "fork": "thread/fork"}[action]
        info = await call(method, args)
        thread = info["thread"]
        if thread.get("historyMode") == "paginated" or info.get("turnsBackwardsCursor") or info.get("itemsBackwardsCursor") or any(
                t.get("itemsView", "full") != "full" for t in thread["turns"]):
            if action != "new":
                thread["turns"] = await self.pages("thread/turns/list", threadId=thread["id"],
                                                   itemsView="full", sortDirection="asc")
        if thread["turns"]:
            await self.message_times(thread)
        thread.update(model=info.get("model"), reasoningEffort=info.get("reasoningEffort"))
        return thread

    async def message_times(self, thread):
        messages = {(turn["id"], i["id"]): i for turn in thread["turns"]
                    for i in turn["items"] if i["type"] in ("userMessage", "agentMessage", "reasoning")}
        if not messages:
            return
        try:
            params = {"threadId": thread["id"], "sortDirection": "asc", "limit": 100}
            while messages:
                page = await self.rpc.call("thread/items/list", params)
                for entry in page["data"]:
                    item = messages.pop((entry["turnId"], entry["item"]["id"]), None)
                    if item is not None:
                        if item["type"] == "reasoning" and entry["item"].get("summary"):
                            item["summary"] = entry["item"]["summary"]
                        item.update(startedAtMs=entry.get("startedAtMs"),
                                    completedAtMs=entry.get("completedAtMs"))
                if not page.get("nextCursor"):
                    break
                params["cursor"] = page["nextCursor"]
        except (RuntimeError, TimeoutError):
            # Older threads may only expose timestamps on the turn.
            return
