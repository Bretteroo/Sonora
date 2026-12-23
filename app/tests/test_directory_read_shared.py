"""Everyone who asks for the service list before there is one waits on the same
read, and one of them leaving does not end it for the rest."""

import asyncio
from types import SimpleNamespace

from backend.sonos.controller import SonosController


def test_a_page_that_leaves_does_not_take_the_read_with_it():
    async def run():
        controller = SonosController.__new__(SonosController)
        controller._directories, controller._stale_directories, controller._directory_reads = {}, {}, {}
        household = SimpleNamespace(id="h")

        async def read(_household):
            await asyncio.sleep(0.05)
            return "the list"

        controller._read_and_keep_directory = read
        leaving = asyncio.create_task(controller.service_directory(household))
        staying = asyncio.create_task(controller.service_directory(household))
        await asyncio.sleep(0.01)
        leaving.cancel()
        return await staying

    assert asyncio.run(run()) == "the list"
