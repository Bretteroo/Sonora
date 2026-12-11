"""The two lock files keep up with pyproject.toml.

The container, and anyone installing from source, gets the versions pinned in
requirements.lock. pyproject.toml only says what Sonora needs at least, and
both installs put Sonora itself in with dependency checks off, so pip never
compares the two. Raise a minimum in pyproject.toml without regenerating the
locks and what ships sits below what is declared, with nothing to say so.
These tests say so.

Regenerate both files with the two commands in docs/DEVELOPING.md.
"""

from __future__ import annotations

import pathlib
import re
import tomllib

from packaging.requirements import Requirement
from packaging.utils import canonicalize_name
from packaging.version import Version

ROOT = pathlib.Path(__file__).resolve().parent.parent
PROJECT = tomllib.loads((ROOT / "pyproject.toml").read_text())["project"]
LOCK = ROOT / "requirements.lock"
DEV_LOCK = ROOT / "requirements-dev.lock"
# One pinned package: its name, its version, and the --hash lines that follow it.
PIN = re.compile(r"^([A-Za-z0-9][A-Za-z0-9._-]*)==([^\s;\\]+)[^\n\\]*((?:\\\n[ \t]+--hash=\S+[ \t]*)*)", re.M)


def pins(path):
    """Each package a lock file pins: its version, and how many hashes it carries."""
    return {canonicalize_name(name): (Version(version), hashes.count("--hash="))
            for name, version, hashes in PIN.findall(path.read_text())}


def behind(path, requirements):
    """Where a lock file falls short of these requirements, in words."""
    found = pins(path)
    short = []
    for text in requirements:
        need = Requirement(text)
        if need.marker and not need.marker.evaluate():
            continue
        got = found.get(canonicalize_name(need.name))
        if got is None:
            short.append(f"{need.name} is not pinned")
        elif not need.specifier.contains(got[0], prereleases=True):
            short.append(f"{need.name} is pinned at {got[0]}, pyproject.toml asks for {need.specifier}")
    return short


def test_the_lock_meets_what_pyproject_asks_for():
    short = behind(LOCK, PROJECT["dependencies"])
    assert not short, f"requirements.lock is behind pyproject.toml, regenerate it: {short}"


def test_the_dev_lock_meets_what_pyproject_asks_for():
    short = behind(DEV_LOCK, PROJECT["dependencies"] + PROJECT["optional-dependencies"]["dev"])
    assert not short, f"requirements-dev.lock is behind pyproject.toml, regenerate it: {short}"


def test_the_dev_lock_is_the_lock_plus_what_the_tests_need():
    # The suite is run against the dev lock, so it vouches for the other only while they agree.
    lock, dev = pins(LOCK), pins(DEV_LOCK)
    apart = {name: (str(version), str(dev[name][0]) if name in dev else "absent")
             for name, (version, _) in lock.items() if name not in dev or dev[name][0] != version}
    assert not apart, f"pinned one way in requirements.lock and another in requirements-dev.lock: {apart}"


def test_every_pin_carries_a_hash():
    # Both installs pass --require-hashes, which refuses a pin that has none.
    for path in (LOCK, DEV_LOCK):
        found = pins(path)
        assert found, f"{path.name}: no pins read"
        bare = sorted(name for name, (_, hashes) in found.items() if not hashes)
        assert not bare, f"{path.name}: no hash for {bare}"
