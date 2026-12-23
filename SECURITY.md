# Security

Let's be safe!

## On Logins

**Sonora has no login of its own. Anyone who can reach it on the network in a browser can control your speakers.**

That's a decision, not an oversight.  This is how Sonos' official apps behave (a huge convenience for the user), so Sonora does the same.

## Environments

Sonora is intended to be run on your own trusted local network.  Putting it out on the public internet is not recommended.

If you'd like to control your Sonos speakers with Sonora while away from home, please do so over a VPN.

## Other websites

No login doesn't mean any website can drive Sonora through your browser. Sonora refuses a change that another site asks your browser to make, and it answers only to its own names: addresses, `localhost`, local names like `sonora.local`, and the machine's own name. That stops a page from pointing a domain of its own at your Sonora (DNS rebinding).

If you reach Sonora by some other name, through a reverse proxy or a tunnel, add that name to `SONORA_ALLOWED_HOSTS`.

## Installed themes

Most themes are style and data only. They can't run code, and they can't load anything from elsewhere: a theme's stylesheet may only use `data:` URLs.

A theme can also bring its own code. **Only run one if you trust whoever made it.** It can do anything you can do in Sonora, including playing music, changing settings, updating speakers, and reading what you type into the page, such as a password.

Sonora puts these limits around it:

- **It asks first.** Each browser asks before it runs a theme's code, and asks again every time the theme is installed, even if nothing in it changed. A theme swapped for another under the same name doesn't run until you agree.
- **It can't quietly reach other servers.** From the moment its code runs until you reload, the page can reach only Sonora, plus the two services Sonora's own themes use: LRCLIB for lyrics and YouTube for Karaoke Machine. Sonora fetches cover art and stations for it, but only ones it already knows about, not an address the theme makes up.
- **It doesn't run inside Home Assistant,** where it could reach your Home Assistant sign-in. Sonora's own port still works.

These limits make it harder for a theme to send your information away, but they can't rule it out. A theme could still send the whole page to another site, open a window when you click something, or have a speaker play an address of its choosing. They also don't stop it from misusing Sonora itself.

## What the Network check shows

The Network check reads four status pages from each speaker (its radio, its network interfaces, its bridge and its Ethernet ports) and shows only numbers worked out from them: channel, signal, errors, response times. The pages themselves are never shown, logged or saved. Everything else it lists, like room names and speaker addresses, is already visible to anyone who can open Sonora.

## Reporting a vulnerability

Use GitHub's private reporting: open the repository's **Security** tab and choose **Report a vulnerability**, or go straight to
<https://github.com/Bretteroo/Sonora/security/advisories/new>. Your report will be hidden from public view.

I want Sonora to be a safe and trusted part of your homelab.  Thanks for reporting!
