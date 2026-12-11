//
// Copyright(C) 2026 The Sonora contributors
//
// This file is part of Sonora's port of doomgeneric (by ozkl), which is derived
// from Chocolate Doom (Simon Howard) and Doom (id Software). This file covers only
// its platform layer; the game and its engine are their work.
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
//	doomgeneric's platform layer for a web page: the picture goes to the
//	page a frame at a time, keys and turns come from it, and the game's
//	files are kept in the browser. The page's side is web/player.js.
//

#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>

#include <emscripten.h>

#include "doomgeneric.h"
#include "doomkeys.h"
#include "doomstat.h"
#include "d_event.h"
#include "m_controls.h"
#include "m_menu.h"
#include "i_system.h"
#include "s_sound.h"
#include "m_config.h"

#define KEYQUEUE_SIZE 64

static unsigned short key_queue[KEYQUEUE_SIZE];
static unsigned int key_write = 0;
static unsigned int key_read = 0;

// The menu the game is showing and the row its cursor is on, as m_menu.c
// keeps them. The two structures are declared there and not in its header,
// so they are repeated here as they stand.
typedef struct
{
    short status;
    char name[10];
    void (*routine)(int choice);
    char alphaKey;
} sonora_menuitem_t;

typedef struct sonora_menu_s
{
    short numitems;
    struct sonora_menu_s *prevMenu;
    sonora_menuitem_t *menuitems;
    void (*routine)();
    short x;
    short y;
    short lastOn;
} sonora_menu_t;

extern sonora_menu_t *currentMenu;
extern short itemOn;

extern int messageToPrint;
extern boolean messageNeedsInput;

// The name a saved game is being given, as m_menu.c keeps it: whether one is
// being typed, the slot it is for, how far it has got, and the names.
#define SONORA_SAVESTRINGSIZE 24

extern int saveStringEnter;
extern int saveSlot;
extern int saveCharIndex;
extern char savegamestrings[10][SONORA_SAVESTRINGSIZE];
int M_StringWidth(char *string);

// A key of the page's, already a Doom key (doomkeys.h), down or up.
EMSCRIPTEN_KEEPALIVE
void sonora_key(int pressed, int key)
{
    key_queue[key_write] = (unsigned short) (((pressed ? 1 : 0) << 8) | (key & 0xff));
    key_write = (key_write + 1) % KEYQUEUE_SIZE;
}

// A turn of the player, as a mouse moved sideways gives one.
EMSCRIPTEN_KEEPALIVE
void sonora_turn(int dx)
{
    event_t ev;

    ev.type = ev_mouse;
    ev.data1 = 0;
    ev.data2 = dx;
    ev.data3 = 0;
    D_PostEvent(&ev);
}

// What the game is showing, for the page to choose what its keys mean:
// 1 a menu, 2 a message that waits for yes or no, 4 a level being played,
// 8 the menu's cursor is on a slider, which only left and right move,
// 16 a saved game is being given its name.
EMSCRIPTEN_KEEPALIVE
int sonora_state(void)
{
    int state = 0;

    if (menuactive) state |= 1;
    if (messageToPrint && messageNeedsInput) state |= 2;
    if (gamestate == GS_LEVEL && !demoplayback) state |= 4;
    if (menuactive && !messageToPrint && currentMenu != NULL
        && itemOn >= 0 && itemOn < currentMenu->numitems
        && currentMenu->menuitems[itemOn].status == 2) state |= 8;
    if (menuactive && saveStringEnter) state |= 16;
    return state;
}

// The name being typed, for the page to show on a keyboard of its own.
EMSCRIPTEN_KEEPALIVE
const char *sonora_savename(void)
{
    if (!saveStringEnter || saveSlot < 0 || saveSlot > 9) return "";
    return savegamestrings[saveSlot];
}

// The page's keyboard writes the name: emptied first, then a letter at a
// time, each held to what the game's own typing allows (the letters its
// font has, and no more than fit in the slot's box).
EMSCRIPTEN_KEEPALIVE
void sonora_name_clear(void)
{
    if (!saveStringEnter || saveSlot < 0 || saveSlot > 9) return;
    saveCharIndex = 0;
    savegamestrings[saveSlot][0] = 0;
}

EMSCRIPTEN_KEEPALIVE
void sonora_name_add(int ch)
{
    if (!saveStringEnter || saveSlot < 0 || saveSlot > 9) return;
    if (ch >= 'a' && ch <= 'z') ch -= 'a' - 'A';
    if (ch != ' ' && (ch < '!' || ch > '_')) return;
    if (saveCharIndex >= SONORA_SAVESTRINGSIZE - 1) return;
    if (M_StringWidth(savegamestrings[saveSlot]) >= (SONORA_SAVESTRINGSIZE - 2) * 8) return;
    savegamestrings[saveSlot][saveCharIndex++] = (char) ch;
    savegamestrings[saveSlot][saveCharIndex] = 0;
}

// Quitting. The engine's own I_Quit (set aside in the Makefile) runs every function registered
// to run at exit and then returns, the exit() after them being built only for its original
// platforms; and one of those functions, the demo's, is called through a pointer of another
// type, which a web page's program stops at as an error. Either way the game froze with no sound
// or picture. Here: the sound stopped and the settings saved, which is all of those functions
// that does anything in this program (no demo is recorded, there is no network game, and the
// closing text screen is not shown), and then the program ends, which tells the page (onExit).
void I_Quit(void)
{
    S_Shutdown();
    M_SaveDefaults();
    exit(0);
}

void DG_Init(void)
{
}

void DG_DrawFrame(void)
{
    EM_ASM({ Module.sonoraFrame($0, $1, $2); },
           DG_ScreenBuffer, DOOMGENERIC_RESX, DOOMGENERIC_RESY);
}

void DG_SleepMs(uint32_t ms)
{
    emscripten_sleep(ms);
}

// Held while the page that frames the game asks something: the loop stops
// ticking, and the game's clock leaves out the time held, so nothing is owed
// when it plays on.
static int held;
static double held_since, held_for;

EMSCRIPTEN_KEEPALIVE
void sonora_hold(int on)
{
    if (on && !held) { held = 1; held_since = emscripten_get_now(); }
    else if (!on && held) { held = 0; held_for += emscripten_get_now() - held_since; }
}

uint32_t DG_GetTicksMs(void)
{
    return (uint32_t) ((held ? held_since : emscripten_get_now()) - held_for);
}

int DG_GetKey(int *pressed, unsigned char *key)
{
    unsigned short data;

    if (key_read == key_write)
    {
        return 0;
    }

    data = key_queue[key_read];
    key_read = (key_read + 1) % KEYQUEUE_SIZE;
    *pressed = data >> 8;
    *key = data & 0xff;
    return 1;
}

void DG_SetWindowTitle(const char *title)
{
    (void) title;
}

int main(int argc, char **argv)
{
    // Saved games and the settings are written under here, which the page
    // keeps in the browser.
    chdir("/home/doom");

    doomgeneric_Create(argc, argv);

    // The page's key for the next weapon and the one before; the engine
    // leaves both unbound.
    key_nextweapon = ']';
    key_prevweapon = '[';

    for (;;)
    {
        if (held) { emscripten_sleep(50); continue; }
        doomgeneric_Tick();
        emscripten_sleep(0);
    }

    return 0;
}
