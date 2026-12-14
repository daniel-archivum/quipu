"""One run of the scheduled job. Safe to run twice for the same period: schedulers retry."""

from datetime import UTC, datetime


def run(now: datetime | None = None) -> dict[str, str]:
    period = (now or datetime.now(UTC)).date().isoformat()
    # Business logic goes here, keyed by `period` so a second run changes nothing.
    return {"period": period, "status": "done"}
