import pytest

from accessdesk import AccessDesk


@pytest.fixture
def workspace():
    return {
        "roles": {
            "reader": {
                "rules": [
                    {"id": "read", "effect": "allow", "action": "read", "scope": "/"},
                ],
            },
            "publisher": {
                "inherits": ["reader"],
                "rules": [
                    {"id": "publish", "effect": "allow", "action": "publish",
                     "scope": "/manual"},
                    {"id": "archive", "effect": "deny", "action": "publish",
                     "scope": "/manual/archive"},
                ],
            },
        },
        "bindings": [
            {"subject": "press", "role": "publisher", "scope": "/manual"},
            {"subject": "support", "role": "reader", "scope": "/manual/releases"},
        ],
    }


@pytest.fixture
def desk(workspace):
    return AccessDesk(workspace)
