"""Handles one message. Consumers must be idempotent: the same message can arrive twice."""

from typing import Any


def handle_message(message: dict[str, Any], seen: set[str]) -> str:
    message_id = message.get("id")
    if not message_id:
        raise ValueError("message without id cannot be deduplicated")
    if message_id in seen:
        return "duplicate"
    seen.add(message_id)
    # Business logic goes here.
    return "done"
