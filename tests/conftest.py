import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent


def pytest_configure(config):
    config.addinivalue_line(
        "markers",
        "browser: needs Chrome or Edge; skipped when browser.find_browser() finds none",
    )


def pytest_collection_modifyitems(config, items):
    marked = [item for item in items if item.get_closest_marker("browser")]
    if not marked:
        return
    for p in (str(ROOT), str(ROOT / "bounce" / "render")):
        if p not in sys.path:
            sys.path.insert(0, p)
    import browser
    if browser.find_browser() is None:
        skip = pytest.mark.skip(reason="Chrome or Edge not found")
        for item in marked:
            item.add_marker(skip)


@pytest.fixture
def root():
    return ROOT
