from app.routes import handle


def test_health_answers_ok() -> None:
    assert handle("GET", "/health") == (200, {"status": "ok", "service": "{{name}}"})


def test_unknown_route_answers_404() -> None:
    assert handle("GET", "/nope")[0] == 404
