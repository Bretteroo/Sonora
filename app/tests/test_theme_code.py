"""A theme installed from a file may bring a shell of its own, as theme.js.

The page asks before running it and remembers the hash it was shown, so what
matters here is that the hash is always the code's own and that no other code
is ever served under it.
"""
from __future__ import annotations

import asyncio
import io
import json
import time
import zipfile

import pytest
from fastapi import HTTPException

from backend import main, themes

PIXEL = bytes.fromhex("89504e470d0a1a0a0000000d49484452")
CODE = "export default { Shell() { return null } }\n"


def _zip(program: str | None = CODE, **manifest) -> bytes:
    body = {"themeEngine": "1.2", "id": "coded", "version": "1", **manifest}
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as archive:
        archive.writestr("theme.json", json.dumps(body))
        archive.writestr("thumbnail.png", PIXEL)
        if program is not None:
            archive.writestr("theme.js", program)
    return out.getvalue()


@pytest.fixture(autouse=True)
def folder(tmp_path, monkeypatch):
    monkeypatch.setattr(themes, "directory", lambda: tmp_path)


def _served(digest: str):
    return asyncio.run(main.theme_code("coded", digest))


def test_a_theme_with_code_needs_no_layout():
    assert themes.install(_zip())["code"] == CODE


def test_a_theme_with_neither_is_refused():
    with pytest.raises(themes.ThemeError, match="layout"):
        themes.install(_zip(None))


def test_code_in_the_manifest_is_not_code():
    with pytest.raises(themes.ThemeError, match="layout"):
        themes.install(_zip(None, code=CODE))


def test_the_list_names_the_code_by_hash_and_does_not_send_it():
    themes.install(_zip())
    listed = asyncio.run(main.list_themes())["items"][0]
    assert "code" not in listed
    assert listed["codeHash"] == themes.code_hash(CODE)
    answer = _served(listed["codeHash"])
    assert answer.body.decode() == CODE
    assert answer.media_type == "text/javascript"


def test_installing_again_is_a_new_install_of_the_same_code():
    def listed():
        return asyncio.run(main.list_themes())["items"][0]
    themes.install(_zip())
    first = listed()
    assert listed() == first
    themes.remove("coded")
    time.sleep(0.02)
    themes.install(_zip())
    again = listed()
    assert again["codeHash"] == first["codeHash"]
    assert again["installedAt"] != first["installedAt"]


def test_a_replaced_theme_is_not_served_under_the_hash_agreed_to():
    themes.install(_zip())
    themes.install(_zip(CODE + "// other\n"))
    with pytest.raises(HTTPException) as refused:
        _served(themes.code_hash(CODE))
    assert refused.value.status_code == 404
