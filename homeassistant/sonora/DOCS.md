# Sonora

Sonora is a web controller for Sonos S1 and S2 systems. This app runs it
on your Home Assistant machine and puts it in the sidebar.

## Installing

1. In Home Assistant, go to **Settings > Apps** and choose **Install App**.
2. Open the menu at the top right, choose **Repositories**, and add
   `https://github.com/Bretteroo/Sonora`.
3. Find **Sonora** in the store, install it, and start it.
4. Turn on **Show in sidebar**, or use **Open Web UI**.

Sonora finds your speakers by itself. Home Assistant has to be on the same
network as the speakers, which it already is if Home Assistant's own Sonos
integration works.

## Using it from a phone or another computer

Sonora also answers on its own web port on your Home Assistant machine,
50205 by default, so any browser in the house can use it without signing in
to Home Assistant: `http://homeassistant.local:50205`, or the machine's
address in place of `homeassistant.local`. If you've changed the web port on
the **Configuration** tab, use that number instead.

Sonora has no login of its own. Anyone who can reach that address on your
home network can control your speakers, just as anyone there can with the
Sonos app.

## Ports

The app uses the host's network, so its two ports have to be free on the
Home Assistant machine. By default they are:

- **50205**, the web port, for the page outside Home Assistant.
- **50206**, the speaker callback port, for the speakers to report changes
  back to Sonora.

If something else on the machine already uses one of them, change it on the
app's **Configuration** tab and restart the app. The page in Home Assistant's
sidebar doesn't use either port, so it keeps working whatever you choose.

## Your data

Sonora keeps its sign-ins to Sonos, to music services, and to your music
folders, and any themes you upload, in the app's data folder. Home Assistant
backups include it, so you shouldn't have to sign in again after you restore
one.

The sign-ins are encrypted, and a backup also holds the key that opens them.
Home Assistant encrypts its backups by default. If you turn that off, or
download a backup unencrypted, keep the file somewhere safe.

## Support

Please report any issues you find with Sonora on [GitHub](https://github.com/Bretteroo/Sonora/issues).

Sonora is free. If it's useful to you, you can
[support the project on Ko-fi](https://ko-fi.com/bretteroo).
