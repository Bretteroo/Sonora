"""Sunset and sunrise are worked out on the page, with no network.

The CR100 and CR200 themes light their keys between sunset and sunrise in the
browser's time zone. frontend/src/lib/sun.js places the zone (sunZones.js, from
the IANA time zone database) and applies the sunrise equation. These run the
module under node against almanac times for known places and days.
"""

import json
import pathlib
import shutil
import subprocess
import zoneinfo

import pytest

ROOT = pathlib.Path(__file__).resolve().parent.parent
LIB = ROOT / "frontend" / "src" / "lib"
NODE = shutil.which("node") or shutil.which("node", path=str(pathlib.Path.home() / ".local/opt/node-v22.14.0-linux-x64/bin"))

SCRIPT = """
const { sunTimes, sunIsDown, placeOf } = await import(%r)
const out = {}
for (const [key, zone, iso] of JSON.parse(process.argv[1])) {
  const place = placeOf(zone), date = new Date(iso), t = sunTimes(date, place)
  out[key] = { rise: t.rise ? new Date(t.rise).toISOString() : null, set: t.set ? new Date(t.set).toISOString() : null,
               always: t.always || null, down: sunIsDown(date, place) }
}
console.log(JSON.stringify(out))
"""

CASES = [
    ["la_solstice_noon", "America/Los_Angeles", "2026-06-21T20:00:00Z"],
    ["la_solstice_night", "America/Los_Angeles", "2026-06-22T04:00:00Z"],
    ["london_winter_noon", "Europe/London", "2026-12-21T12:00:00Z"],
    ["london_winter_evening", "Europe/London", "2026-12-21T17:00:00Z"],
    ["sydney_summer_day", "Australia/Sydney", "2026-12-21T02:00:00Z"],
    ["svalbard_midsummer_midnight", "Arctic/Longyearbyen", "2026-06-21T22:00:00Z"],
    ["svalbard_midwinter_noon", "Arctic/Longyearbyen", "2026-12-21T11:00:00Z"],
    ["old_name", "Asia/Calcutta", "2026-03-20T06:30:00Z"],
]


@pytest.fixture(scope="module")
def sun():
    if not NODE:
        pytest.skip("node is not installed")
    run = subprocess.run([NODE, "--input-type=module", "-e", SCRIPT % str(LIB / "sun.js"), json.dumps(CASES)],
                         capture_output=True, text=True, check=True)
    return json.loads(run.stdout)


def minutes(iso: str) -> int:
    return int(iso[11:13]) * 60 + int(iso[14:16])


def test_sunrise_and_sunset_match_the_almanac(sun):
    # Los Angeles, 21 June 2026: sunrise 05:42 and sunset 20:08 PDT. London, 21 December 2026:
    # 08:04 and 15:53 GMT. Within three minutes, the zone's city standing for the whole zone.
    assert abs(minutes(sun["la_solstice_noon"]["rise"]) - (12 * 60 + 42)) <= 3
    assert abs(minutes(sun["la_solstice_noon"]["set"]) - (3 * 60 + 8)) <= 3
    assert abs(minutes(sun["london_winter_noon"]["rise"]) - (8 * 60 + 4)) <= 3
    assert abs(minutes(sun["london_winter_noon"]["set"]) - (15 * 60 + 53)) <= 3


def test_the_sun_is_down_only_between_sunset_and_sunrise(sun):
    assert sun["la_solstice_noon"]["down"] is False
    assert sun["la_solstice_night"]["down"] is True
    assert sun["london_winter_noon"]["down"] is False
    assert sun["london_winter_evening"]["down"] is True
    assert sun["sydney_summer_day"]["down"] is False


def test_the_polar_day_and_night_are_handled(sun):
    assert sun["svalbard_midsummer_midnight"]["always"] == "up"
    assert sun["svalbard_midsummer_midnight"]["down"] is False
    assert sun["svalbard_midwinter_noon"]["always"] == "down"
    assert sun["svalbard_midwinter_noon"]["down"] is True


def test_an_old_zone_name_is_placed_too(sun):
    # Asia/Calcutta is the name some browsers still report for Asia/Kolkata; noon there.
    assert sun["old_name"]["down"] is False


def test_every_time_zone_has_a_place():
    table = (LIB / "sunZones.js").read_text(encoding="utf-8").split("'")[1]
    placed = {entry.split(":")[0] for entry in table.split(";")}
    unplaced = {name for name in zoneinfo.available_timezones()
                if name not in placed and not name.startswith("Etc/")}
    # These name no place; sun.js puts them on the equator at the longitude of their offset.
    assert unplaced <= {"Factory", "GMT", "UTC", "localtime", "GMT0", "GMT+0", "GMT-0", "Greenwich", "UCT", "Universal", "Zulu"}, unplaced


def test_nothing_about_the_sun_is_fetched():
    source = (LIB / "sun.js").read_text(encoding="utf-8")
    assert "fetch(" not in source and "http" not in source
