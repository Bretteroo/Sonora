//
// Copyright(C) 2026 The Sonora contributors
//
// This file is part of Sonora's port of doomgeneric (by ozkl), which is derived
// from Chocolate Doom (Simon Howard) and Doom (id Software). This file covers only
// its sound and music output; the game and its engine are their work.
//
// This program is free software; you can redistribute it and/or
// modify it under the terms of the GNU General Public License
// as published by the Free Software Foundation; either version 2
// of the License, or (at your option) any later version.
//
// This program is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU General Public License for more details.
//
// DESCRIPTION:
//	Sound and music for a web page. Each sound effect's lump and each
//	song's score is handed to the page, which plays it through Web Audio
//	(web/player.js); nothing is mixed here.
//

#include <stdio.h>
#include <string.h>

#include <emscripten.h>

#include "doomtype.h"
#include "i_sound.h"
#include "m_misc.h"
#include "w_wad.h"
#include "z_zone.h"

static boolean sfx_prefix;

// Two settings of the engine's own sound code that its configuration file
// still names. Neither applies here: the browser does the resampling.
int use_libsamplerate = 0;
float libsamplerate_scale = 0.65f;

static boolean Web_InitSound(boolean use_sfx_prefix)
{
    sfx_prefix = use_sfx_prefix;
    return true;
}

static void Web_ShutdownSound(void)
{
}

static int Web_GetSfxLumpNum(sfxinfo_t *sfx)
{
    char name[9];

    // A sound that is another's under a different name plays the other's.
    if (sfx->link != NULL)
    {
        sfx = sfx->link;
    }

    if (sfx_prefix)
    {
        M_snprintf(name, sizeof(name), "ds%s", sfx->name);
    }
    else
    {
        M_StringCopy(name, sfx->name, sizeof(name));
    }

    return W_GetNumForName(name);
}

static void Web_UpdateSound(void)
{
}

static void Web_UpdateSoundParams(int channel, int vol, int sep)
{
    EM_ASM({ Module.sonoraSfxSet($0, $1, $2); }, channel, vol, sep);
}

static int Web_StartSound(sfxinfo_t *sfx, int channel, int vol, int sep)
{
    int lump = sfx->lumpnum;
    void *data = W_CacheLumpNum(lump, PU_STATIC);
    int length = W_LumpLength(lump);

    EM_ASM({ Module.sonoraSfx($0, $1, $2, $3, $4, $5); },
           channel, lump, data, length, vol, sep);
    W_ReleaseLumpNum(lump);
    return channel;
}

static void Web_StopSound(int channel)
{
    EM_ASM({ Module.sonoraSfxStop($0); }, channel);
}

static boolean Web_SoundIsPlaying(int channel)
{
    return EM_ASM_INT({ return Module.sonoraSfxBusy($0) ? 1 : 0; }, channel) != 0;
}

static void Web_CacheSounds(sfxinfo_t *sounds, int num_sounds)
{
    (void) sounds;
    (void) num_sounds;
}

static snddevice_t web_sound_devices[] =
{
    SNDDEVICE_SB,
    SNDDEVICE_PAS,
    SNDDEVICE_GUS,
    SNDDEVICE_WAVEBLASTER,
    SNDDEVICE_SOUNDCANVAS,
    SNDDEVICE_AWE32,
};

sound_module_t DG_sound_module =
{
    web_sound_devices,
    arrlen(web_sound_devices),
    Web_InitSound,
    Web_ShutdownSound,
    Web_GetSfxLumpNum,
    Web_UpdateSound,
    Web_UpdateSoundParams,
    Web_StartSound,
    Web_StopSound,
    Web_SoundIsPlaying,
    Web_CacheSounds,
};

// Music: a song is its score as the WAD holds it, which the page reads and
// plays. The handle is the page's number for the song.

static boolean Web_InitMusic(void)
{
    return true;
}

static void Web_ShutdownMusic(void)
{
    EM_ASM({ Module.sonoraSongStop(); });
}

static void Web_SetMusicVolume(int volume)
{
    EM_ASM({ Module.sonoraSongVolume($0); }, volume);
}

static void Web_PauseMusic(void)
{
    EM_ASM({ Module.sonoraSongPause(1); });
}

static void Web_ResumeMusic(void)
{
    EM_ASM({ Module.sonoraSongPause(0); });
}

static void *Web_RegisterSong(void *data, int len)
{
    return (void *) (intptr_t) EM_ASM_INT({ return Module.sonoraSong($0, $1); }, data, len);
}

static void Web_UnRegisterSong(void *handle)
{
    EM_ASM({ Module.sonoraSongDrop($0); }, (int) (intptr_t) handle);
}

static void Web_PlaySong(void *handle, boolean looping)
{
    EM_ASM({ Module.sonoraSongPlay($0, $1); }, (int) (intptr_t) handle, looping ? 1 : 0);
}

static void Web_StopSong(void)
{
    EM_ASM({ Module.sonoraSongStop(); });
}

static boolean Web_MusicIsPlaying(void)
{
    return EM_ASM_INT({ return Module.sonoraSongBusy() ? 1 : 0; }) != 0;
}

static void Web_PollMusic(void)
{
}

static snddevice_t web_music_devices[] =
{
    SNDDEVICE_ADLIB,
    SNDDEVICE_SB,
    SNDDEVICE_PAS,
    SNDDEVICE_GUS,
    SNDDEVICE_WAVEBLASTER,
    SNDDEVICE_SOUNDCANVAS,
    SNDDEVICE_GENMIDI,
    SNDDEVICE_AWE32,
};

music_module_t DG_music_module =
{
    web_music_devices,
    arrlen(web_music_devices),
    Web_InitMusic,
    Web_ShutdownMusic,
    Web_SetMusicVolume,
    Web_PauseMusic,
    Web_ResumeMusic,
    Web_RegisterSong,
    Web_UnRegisterSong,
    Web_PlaySong,
    Web_StopSong,
    Web_MusicIsPlaying,
    Web_PollMusic,
};
