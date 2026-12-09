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
"""
import json
import sys
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 9232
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


def wants_tool(messages):
    """A tool call for the latest user turn, unless its result is already in."""
    for message in reversed(messages or []):
        if message.get("role") == "tool":
            return False
        if message.get("role") == "user":
            content = message.get("content")
            if isinstance(content, list):
                content = " ".join(part.get("text", "") for part in content if isinstance(part, dict))
            return "use a tool" in str(content).lower()
    return False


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
        tool = wants_tool(req.get("messages"))
        created = int(time.time())
        usage = {"prompt_tokens": 100, "completion_tokens": 80, "total_tokens": 180}
        call = {"id": "call_mock_1", "type": "function", "function": {"name": TOOL_NAME, "arguments": TOOL_ARGS}}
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
            for i in range(0, len(REPLY), 24):
                send({**base, "choices": [{"index": 0, "delta": {"content": REPLY[i:i + 24]}, "finish_reason": None}]})
                time.sleep(0.01)
            send({**base, "choices": [{"index": 0, "delta": {}, "finish_reason": "stop"}], "usage": usage})
        self.wfile.write(b"data: [DONE]\n\n")
        self.wfile.flush()


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
