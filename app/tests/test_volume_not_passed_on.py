"""A volume level a stereo pair gave up on is not reported over a newer one.

A pair's first speaker passes a level to the other and, when that does not
arrive in two seconds, refuses the set with UPnP error 1001 or 1002. A wheel
has by then sent the notches after it, which the speaker took. The level given
up on is let go when a later one has replaced it, sent again after a pause when
it is the latest (twice at most), and reported only when the last of those
fails as well.
"""

import asyncio
from types import SimpleNamespace

import pytest

from backend.sonos.controller import Commands
from backend.sonos.soap import SoapFault


class _Pair:
    """A room whose speaker answers each set as the test lays out: a wait in
    seconds and then, where a code is given, a refusal with it."""

    def __init__(self, answers):
        self.answers = list(answers)
        self.calls = []

    async def call(self, host, service, action, args, **_kwargs):
        wait, code = self.answers.pop(0) if self.answers else (0, "")
        self.calls.append((action, args["DesiredVolume"]))
        await asyncio.sleep(wait)
        if code:
            raise SoapFault(code, "", "RenderingControl", action)
        return SimpleNamespace(args={})


def _commands(soap):
    room = SimpleNamespace(uuid="RINCON_R", host="192.0.2.10", name="A room")
    commands = Commands(SimpleNamespace(soap=soap, zone=lambda uuid: room))
    commands.VOLUME_SENT_AGAIN_AFTER = (0.01, 0.02)     # the pauses, shortened for the tests
    return commands


def test_a_level_given_up_on_is_let_go_when_a_later_one_was_asked_for():
    soap = _Pair([(0.3, "1002"), (0, ""), (0, "")])
    commands = _commands(soap)

    async def three_notches():
        first = asyncio.create_task(commands.set_volume("RINCON_R", 12))
        await asyncio.sleep(0.05)
        await commands.set_volume("RINCON_R", 14)
        await commands.set_volume("RINCON_R", 16)
        await first

    asyncio.run(three_notches())
    assert soap.calls == [("SetVolume", 12), ("SetVolume", 14), ("SetVolume", 16)]


def test_the_latest_level_is_sent_again():
    for code in ("1001", "1002"):
        soap = _Pair([(0, code), (0, "")])
        asyncio.run(_commands(soap).set_volume("RINCON_R", 20))
        assert soap.calls == [("SetVolume", 20), ("SetVolume", 20)]


def test_and_once_more_when_that_is_given_up_on_too():
    """Sent again at once, a level met the same bad stretch and was refused again."""
    soap = _Pair([(0, "1002"), (0, "1002"), (0, "")])
    asyncio.run(_commands(soap).set_volume("RINCON_R", 20))
    assert len(soap.calls) == 3


def test_given_up_on_every_time_is_reported():
    soap = _Pair([(0, "1002"), (0, "1002"), (0, "1001")])
    with pytest.raises(SoapFault) as refused:
        asyncio.run(_commands(soap).set_volume("RINCON_R", 20))
    assert refused.value.code == "1001"
    assert len(soap.calls) == 3


def test_a_level_replaced_while_it_waits_is_not_sent_again():
    soap = _Pair([(0, "1002"), (0, "")])
    commands = _commands(soap)
    commands.VOLUME_SENT_AGAIN_AFTER = (0.4, 0.4)

    async def a_notch_during_the_pause():
        first = asyncio.create_task(commands.set_volume("RINCON_R", 12))
        await asyncio.sleep(0.1)
        await commands.set_volume("RINCON_R", 14)
        await first

    asyncio.run(a_notch_during_the_pause())
    assert soap.calls == [("SetVolume", 12), ("SetVolume", 14)]


def test_the_last_try_failing_after_a_later_level_is_let_go():
    soap = _Pair([(0, "1002"), (0, "1002"), (0.5, "1002"), (0, "")])
    commands = _commands(soap)

    async def a_notch_during_the_last_try():
        first = asyncio.create_task(commands.set_volume("RINCON_R", 12))
        await asyncio.sleep(0.25)
        await commands.set_volume("RINCON_R", 14)
        await first

    asyncio.run(a_notch_during_the_last_try())
    assert soap.calls[-1] == ("SetVolume", 14)
    assert len(soap.calls) == 4


def test_any_other_refusal_is_reported_at_once():
    soap = _Pair([(0, "402")])
    with pytest.raises(SoapFault):
        asyncio.run(_commands(soap).set_volume("RINCON_R", 20))
    assert len(soap.calls) == 1


def test_a_level_without_an_answer_is_not_sent_again_over_a_later_one():
    """It may have arrived; sent again, it put the volume back to where the
    slider had passed."""
    sent = []

    class Unanswered:
        async def call(self, host, service, action, args, *, again, **_kwargs):
            # As the SOAP client has it: again for as long as it is wanted.
            for _ in range(3):
                sent.append(args["DesiredVolume"])
                if args["DesiredVolume"] != 12:
                    return SimpleNamespace(args={})
                await asyncio.sleep(0.02)
                if not again():
                    break
            raise ConnectionError("no answer")

    commands = _commands(Unanswered())

    async def two_notches():
        first = asyncio.create_task(commands.set_volume("RINCON_R", 12))
        await asyncio.sleep(0.01)
        await commands.set_volume("RINCON_R", 14)
        await first                     # and nobody is told of it

    asyncio.run(two_notches())
    assert sent == [12, 14]

    with pytest.raises(ConnectionError):
        asyncio.run(commands.set_volume("RINCON_R", 12))
    assert sent == [12, 14, 12, 12, 12]
