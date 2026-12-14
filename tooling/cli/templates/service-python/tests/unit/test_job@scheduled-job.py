from datetime import UTC, datetime

from app.job import run


def test_run_is_keyed_by_its_period() -> None:
    now = datetime(2026, 1, 2, 3, 4, 5, tzinfo=UTC)
    assert run(now) == {"period": "2026-01-02", "status": "done"}
