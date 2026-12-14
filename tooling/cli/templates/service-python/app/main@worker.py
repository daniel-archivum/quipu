"""Worker loop. Connect your queue here; retry with backoff and move a message to a
dead-letter queue after the last attempt, so one bad message never blocks the rest."""

import time
from collections.abc import Callable
from typing import Any

from app.handler import handle_message

MAX_ATTEMPTS = 5


def process_with_retry(
    message: dict[str, Any],
    handler: Callable[[dict[str, Any]], str],
    base_delay: float = 0.1,
) -> str:
    for attempt in range(1, MAX_ATTEMPTS + 1):
        try:
            return handler(message)
        except Exception:  # noqa: BLE001 - any failure is retried, then dead-lettered
            if attempt == MAX_ATTEMPTS:
                return "dead-letter"
            time.sleep(2**attempt * base_delay)
    return "dead-letter"


def main() -> None:
    seen: set[str] = set()

    def handler(message: dict[str, Any]) -> str:
        return handle_message(message, seen)

    print("{{name}} worker started", flush=True)
    while True:
        # message = queue.receive()
        # if message:
        #     process_with_retry(message, handler)
        time.sleep(1)


if __name__ == "__main__":
    main()
