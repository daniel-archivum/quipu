from app.handler import handle_message
from app.main import process_with_retry


def test_same_message_twice_has_the_effect_of_once() -> None:
    seen: set[str] = set()
    assert handle_message({"id": "m1"}, seen) == "done"
    assert handle_message({"id": "m1"}, seen) == "duplicate"


def test_message_that_keeps_failing_goes_to_dead_letter() -> None:
    def failing(_: dict[str, object]) -> str:
        raise RuntimeError("boom")

    assert process_with_retry({"id": "m2"}, failing, base_delay=0) == "dead-letter"
