import pytest

import security


@pytest.fixture(autouse=True)
def fresh_limits():
    security.reset_limits()
