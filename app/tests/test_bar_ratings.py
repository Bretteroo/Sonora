"""The playing bar's reaction buttons: in every theme whose bar hides the player that has them."""

from pathlib import Path

import pytest

APP = Path(__file__).resolve().parents[1]
BARS = {"liquidglass": "NowBar.jsx", "sonofuture": "NowBar.jsx", "materialgirl": "Player.jsx"}


@pytest.mark.parametrize("theme", BARS)
def test_the_bar_has_them_only_where_it_is_wide(theme):
    source = (APP / "themes" / theme / BARS[theme]).read_text()
    assert "useWideBar(bar, RATINGS_FROM)" in source
    assert "{wide && " in source and "<BarRatings zone={zone}" in source
    # Looked up by the buttons themselves, so not at all while they are out of sight.
    assert "useBarRatings({ zone, ...useProviderMetadata(zone), onMessage })" in source


def test_the_bar_offers_what_the_service_declares():
    source = (APP / "frontend/src/lib/useBarRatings.js").read_text()
    assert "provider?.ratings" in source
    for service in ("spotify", "pandora", "amazon"):
        assert service not in source.lower()
