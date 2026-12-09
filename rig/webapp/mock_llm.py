"""Tiny OpenAI-compatible mock for the webapp harness sandbox (127.0.0.1 only).

GET /v1/models, POST /v1/chat/completions (stream or not). Replies with a fixed
markdown answer that exercises headings, lists, code, a table and a quote, so
chat styling can be judged without a real model.

A user message containing "use a tool" first gets one call to `skills_list` (a
read-only built-in: it lists the sandbox's skills, so nothing changes on the
host); once the tool result comes back, the fixed answer follows. That puts an
ordinary tool row in the transcript (`todo_list` would not: Hermes draws it as
a task panel).

The reply names whichever model was requested, so a model id with a logo
(for example `claude-sonnet-4-5`) shows Monograph's model marks.

Three more scenarios put a session in a live state, so the sidebar and a
running turn can be judged as they look while work is under way:

- "hold the reply": the stream opens, says one word, then waits HOLD_S seconds
  (default 600) before the answer. The session stays working.
- "ask me": one `clarify` call with a question and two choices. Hermes waits
  for the answer, so the session needs input.
- "edit a file": `write_file` then `patch` on a small Python file in the
  sandbox's working directory, so a file edit with an inline diff shows.
- "slow tools": `skills_list`, then `terminal` running `sleep SLOW_S` (default
  540, kept under Hermes' 600 s foreground cap; a harmless sleep in the
  sandbox), then the answer. While the sleep runs the turn holds one finished
  tool row and one running tool row.
"""
import json
import os
import re
import sys
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 9232
HOLD_S = float(os.environ.get("HOLD_S", "600"))
SLOW_S = int(os.environ.get("SLOW_S", "540"))
MODELS = ["mock-model", "claude-sonnet-4-5"]
REPLY = """## Portal check

Here is a reply that covers the **common blocks** so the theme can be judged:

1. An ordered item with `inline code`
2. A second item with a [link](https://example.com)

- Bullet one
- Bullet two

```python
def hello(name: str) -> str:
    return f"hello {name}"
```

| Column | Value |
| --- | --- |
| alpha | 1 |
| beta | 2 |

> A quoted line, to check the quote rule.

Done."""

TOOL_NAME = "skills_list"
TOOL_ARGS = "{}"
CLARIFY_ARGS = json.dumps({"questions": [{"question": "Which shell should the check use?",
                                          "choices": ["Portal", "Classic"]}]})
# "edit a file": a small Python file in the sandbox's working directory, then one patch, so the
# transcript shows a file edit with an inline diff (added and removed lines, syntax colours).
# "(run 123)" in the message names the file mg-diff-demo-123.py: a file left by an earlier run
# would make the write a no-op and the patch miss.
EDIT_CONTENT = ("# Greets a name.\n"
                "def greet(name: str) -> str:\n"
                "    return f\"hello {name}\"\n"
                "\n"
                "LIMIT = 3\n")


def edit_plan(text):
    run = re.search(r"\(run (\d+)\)", text)
    path = f"mg-diff-demo-{run.group(1)}.py" if run else "mg-diff-demo.py"
    return [("write_file", json.dumps({"path": path, "content": EDIT_CONTENT})),
            ("patch", json.dumps({"mode": "replace", "path": path,
                                  "old_string": "    return f\"hello {name}\"\n",
                                  "new_string": "    if not name:\n        return \"hello\"\n    return f\"hello, {name}!\"\n"}))]


def latest_turn(messages):
    """The latest user message's text, and how many tool results came back after it."""
    results = 0
    for message in reversed(messages or []):
        if message.get("role") == "tool":
            results += 1
        elif message.get("role") == "user":
            content = message.get("content")
            if isinstance(content, list):
                content = " ".join(part.get("text", "") for part in content if isinstance(part, dict))
            return str(content).lower(), results
    return "", results


def next_step(messages):
    """(tool name, arguments) for the next tool call of this turn, None for the answer, and
    whether the answer is held."""
    text, results = latest_turn(messages)
    if "slow tools" in text:
        # The timeout stays under Hermes' foreground cap (600 s): above it the call is moved to a
        # background job and the turn ends at once.
        plan = [(TOOL_NAME, TOOL_ARGS), ("terminal", json.dumps({"command": f"sleep {SLOW_S}", "timeout": min(SLOW_S + 20, 590)}))]
    elif "ask me" in text:
        plan = [("clarify", CLARIFY_ARGS)]
    elif "edit a file" in text:
        plan = edit_plan(text)
    elif "use a tool" in text:
        plan = [(TOOL_NAME, TOOL_ARGS)]
    else:
        plan = []
    return (plan[results] if results < len(plan) else None), "hold the reply" in text


class Handler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):  # noqa: A002 - quiet; signature matches the base class
        pass

    def _json(self, code, payload):
        body = json.dumps(payload).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path.rstrip("/").endswith("/models"):
            return self._json(200, {"object": "list", "data": [
                {"id": model, "object": "model", "owned_by": "mock", "context_length": 64000} for model in MODELS]})
        return self._json(404, {"error": "not found"})

    def do_POST(self):
        length = int(self.headers.get("Content-Length") or 0)
        try:
            req = json.loads(self.rfile.read(length) or b"{}")
        except ValueError:
            req = {}
        if not self.path.rstrip("/").endswith("/chat/completions"):
            return self._json(404, {"error": "not found"})
        model = req.get("model") or MODELS[0]
        step, hold = next_step(req.get("messages"))
        tool = step is not None
        created = int(time.time())
        usage = {"prompt_tokens": 100, "completion_tokens": 80, "total_tokens": 180}
        call = {"id": f"call_mock_{created}_{step[0] if tool else 'none'}", "type": "function",
                "function": {"name": step[0], "arguments": step[1]}} if tool else None
        if not req.get("stream"):
            message = {"role": "assistant", "content": None, "tool_calls": [call]} if tool \
                else {"role": "assistant", "content": REPLY}
            return self._json(200, {
                "id": "mock-1", "object": "chat.completion", "created": created, "model": model,
                "choices": [{"index": 0, "finish_reason": "tool_calls" if tool else "stop", "message": message}],
                "usage": usage})
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()

        def send(obj):
            self.wfile.write(b"data: " + json.dumps(obj).encode() + b"\n\n")
            self.wfile.flush()

        base = {"id": "mock-1", "object": "chat.completion.chunk", "created": created, "model": model}
        send({**base, "choices": [{"index": 0, "delta": {"role": "assistant", "content": ""}, "finish_reason": None}]})
        if tool:
            send({**base, "choices": [{"index": 0, "delta": {"tool_calls": [{"index": 0, **call}]}, "finish_reason": None}]})
            send({**base, "choices": [{"index": 0, "delta": {}, "finish_reason": "tool_calls"}], "usage": usage})
        else:
            if hold:
                send({**base, "choices": [{"index": 0, "delta": {"content": "Working"}, "finish_reason": None}]})
                time.sleep(HOLD_S)
            for i in range(0, len(REPLY), 24):
                send({**base, "choices": [{"index": 0, "delta": {"content": REPLY[i:i + 24]}, "finish_reason": None}]})
                time.sleep(0.01)
            send({**base, "choices": [{"index": 0, "delta": {}, "finish_reason": "stop"}], "usage": usage})
        self.wfile.write(b"data: [DONE]\n\n")
        self.wfile.flush()


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
