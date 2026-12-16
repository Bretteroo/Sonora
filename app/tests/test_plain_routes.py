"""Routes answer as they are, with no response model built from their annotations."""


def test_no_route_builds_a_response_model():
    from backend import main
    routes = [r for r in main.app.routes if hasattr(r, "response_model")]
    assert routes and all(r.response_model is None for r in routes)
