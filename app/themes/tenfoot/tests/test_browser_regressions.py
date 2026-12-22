"""Run Tenfoot's Firefox scenarios with mocked Sonora API responses."""

import os
from pathlib import Path
import shutil
import subprocess

import pytest


HERE = Path(__file__).resolve().parent
FRONTEND = HERE.parents[2] / "frontend"
HOME = Path.home()
NODE = shutil.which("node")
PLAYWRIGHT = os.environ.get("PLAYWRIGHT_CORE") or next(
    (str(path) for path in sorted(HOME.glob(".npm/_npx/*/node_modules/playwright-core/index.mjs"))),
    None,
)
FIREFOX = os.environ.get("PLAYWRIGHT_FIREFOX") or next(
    (str(path) for path in sorted(HOME.glob(".cache/ms-playwright/firefox-*/firefox/firefox"), reverse=True)),
    None,
)


@pytest.mark.parametrize("scenario", ["browse-return", "browse-selection-focus", "duration", "backspace", "escape-popup", "queue-move", "queue-selection-focus",
                                     "queue-shell-room", "queue-shell-startup", "queue-shell-jump", "queue-shell-portrait",
                                     "stale-playlist-removal", "player-messages"])
def test_tenfoot_browser_regression(scenario):
    if not (NODE and PLAYWRIGHT and FIREFOX and (FRONTEND / "node_modules/vite").is_dir()):
        pytest.skip("Requires Node, frontend npm dependencies, playwright-core, and Playwright Firefox")
    result = subprocess.run(
        [NODE, str(HERE / "browser-regressions.mjs"), PLAYWRIGHT, FIREFOX, scenario],
        capture_output=True,
        text=True,
        timeout=120,
    )
    assert result.returncode == 0, result.stdout + result.stderr
