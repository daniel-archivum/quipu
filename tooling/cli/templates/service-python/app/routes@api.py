"""Request handling, kept apart from the server so it can be tested without opening a port."""


def handle(method: str, path: str) -> tuple[int, dict[str, str]]:
    if method == "GET" and path == "/health":
        return 200, {"status": "ok", "service": "{{name}}"}
    return 404, {"error": "not_found"}
