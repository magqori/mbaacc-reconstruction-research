#!/usr/bin/env python3
"""Call the loopback zword HTTP MCP server from the command line.

Usage:
    python -X utf8 tools/zword_http.py <tool-name> '<json-arguments>'

The bearer token is read from ZWORD_MCP_TOKEN or, for local-only use, from
work/zword-http-token.txt. Override the endpoint with ZWORD_MCP_URL if needed.
"""

from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
TOKEN_PATH = ROOT / "work" / "zword-http-token.txt"
DEFAULT_URL = "http://127.0.0.1:8765/mcp"


def decode_response(content_type: str, body: bytes) -> dict:
    text = body.decode("utf-8", errors="replace")
    if "text/event-stream" in content_type:
        events = []
        for line in text.splitlines():
            if line.startswith("data:"):
                payload = line[5:].strip()
                if payload:
                    events.append(json.loads(payload))
        if not events:
            raise ValueError(f"empty SSE response: {text[:500]}")
        return events[-1]
    return json.loads(text)


def call_tool(tool: str, arguments: dict) -> dict:
    token = os.environ.get("ZWORD_MCP_TOKEN", "").strip()
    if not token:
        if not TOKEN_PATH.exists():
            raise SystemExit(
                "Set ZWORD_MCP_TOKEN or create the ignored local file "
                f"{TOKEN_PATH}"
            )
        token = TOKEN_PATH.read_text(encoding="utf-8").strip()
    if not token:
        raise SystemExit("The zword MCP bearer token is empty")
    url = os.environ.get("ZWORD_MCP_URL", DEFAULT_URL)
    request_body = json.dumps(
        {
            "jsonrpc": "2.0",
            "id": 1,
            "method": "tools/call",
            "params": {"name": tool, "arguments": arguments},
        }
    ).encode("utf-8")
    request = urllib.request.Request(
        url,
        data=request_body,
        method="POST",
        headers={
            "Authorization": f"Bearer {token}",
            "Accept": "application/json, text/event-stream",
            "Content-Type": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=900) as response:
            content_type = response.headers.get("Content-Type", "")
            return decode_response(content_type, response.read())
    except urllib.error.HTTPError as exc:
        raise SystemExit(f"HTTP {exc.code}: {exc.read().decode('utf-8', errors='replace')}")


def extract_text(result: dict) -> str:
    payload = result.get("result", result)
    if isinstance(payload, dict):
        content = payload.get("content")
        if isinstance(content, list) and content:
            first = content[0]
            if isinstance(first, dict) and first.get("type") == "text":
                return str(first.get("text", ""))
        if "structuredContent" in payload:
            return json.dumps(payload["structuredContent"], ensure_ascii=False, indent=2)
    return json.dumps(payload, ensure_ascii=False, indent=2)


def main(argv: list[str]) -> int:
    if len(argv) < 2 or argv[1] in ("-h", "--help"):
        print(__doc__.strip())
        return 0
    tool = argv[1]
    raw_arguments = argv[2] if len(argv) >= 3 else "{}"
    arguments = json.loads(raw_arguments)
    if not isinstance(arguments, dict):
        raise SystemExit("arguments must be a JSON object")
    response = call_tool(tool, arguments)
    text = extract_text(response)
    print(text)
    result = response.get("result")
    if isinstance(result, dict) and result.get("isError"):
        return 1
    if "error" in response:
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
