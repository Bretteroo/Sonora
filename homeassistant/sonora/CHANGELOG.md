# Changelog

## 1.5.1

This release helps "This browser" recover when a connection drops, shows Play and Pause as soon as you press them, and fixes a long list of smaller things.

### This browser

* TuneIn's stations on S2 now play, along with stations that come as a list of addresses, like SomaFM's Groove Salad.
* When a song in the queue can't play here, Sonora goes on to the next one and tells you which it skipped. Before, it stopped without a word.
* Playback picks up by itself after a lost connection or a Sonora restart, from the same spot in the song.
* Info & Options works for its songs. You can open Album Info and Artist Info, and add songs to Sonos Favorites and Sonos Playlists.
* Save Queue can save over a playlist you already have.
* Quick presses of Next, Previous, Pause, and Stop all count, even while a song is still loading.
* Crossfade stays on after a reload.

### What's new

* Play, Pause, and Stop show as soon as you press them, even when a speaker is slow to answer.
* When a speaker can't play something, Sonora says so in the Sonos apps' own words, like "Unable to play 'Blue Monday' - unable to connect to Plex.", instead of showing a code. CR100 shows error messages now too, the way the real one did.
* Whole albums and playlists can be added to a service's own playlists, such as the ones you keep on Spotify. Before, only songs could.
* Album and artist pages opened from Info & Options now have the rows the Sonos apps have, including Browse the Artist, Related Artists, and Add Artist to Sonos Favorites.
* A music service that has closed down, such as CBC Radio & Music, can be removed right in Sonora.
* TuneIn is always on the list of music for an S1 alarm.
* Sonora tells music services less about your system when you browse, search, and play. It also doesn't contact any of them about signing in until you pick one.
* CR300 keeps song covers in view while you edit a playlist, shows them beside a song's choices, and describes each style where you choose it.

### Fixes

* In Sonofuture, Liquid Glass, Material Girl, and Hi-Fi, Command or Ctrl with a number switches browser tabs again (#57). The themes' own sections now use the number alone. Thanks to @kdorepos for reporting it.
* Space, Ctrl+Y, and the other shortcuts keep working after you move a slider.
* Moving or removing a song far down a long playlist leaves you where you were, instead of back around song 100.
* When a long playlist has the same song twice, removing or playing a song further down no longer hits its neighbor.
* Long lists in installed themes, and the music list for alarms in eight of Sonora's own themes, stopped at 200 rows. They now go all the way to the end.
* When the computer running Sonora wakes from sleep, every room catches up right away. It could take up to half an hour.
* A page that has lost its connection no longer holds up every other open page.
* The volume slider goes back to the speaker's real level when the speaker doesn't take a change.
* Sonora no longer looks up every speaker each time a room starts or stops, so there's less chatter on your network.
* With two accounts for one music service, playback, covers, audio formats, and Info & Options links use the account the song came from.
* JazzGroove.org, Art Radio, and RadioSparx open their sign-in page when you link them, not the page for creating an account. Nova, Smooth, FIVEAA, and Star 104.5 no longer refuse to start a sign-in.
* Pandora and other services that borrow your speakers' login keep working after that login is renewed.
* Services that can't be searched, such as YouTube Music, are no longer offered in search.
* New Playlist works when you add a song to a Spotify playlist.
* The song playing from a queue can be added to Sonos Favorites, and so can an album opened from Album Info.
* A room keeps its AccuRadio station when one of the songs can't be read.
* The recording some stations play outside their region (Virgin Radio UK, for one) goes by the station's name everywhere and stays out of Recently Played.
* Some stations, such as 80s80s, showed part of their web address as the title. They now keep their name.
* Music that was already playing when Sonora started now makes it into Recently Played, and a song's cover no longer turns into the station's logo after a restart.
* SoundCloud's lists have their icons, and a picture with clear parts no longer shows the theme's own symbol through it.
* The tails of letters like g and y are no longer cut off in the desktop themes, Sonos Web, and Hi-Fi.
* Hi-Fi's transport bar stays on its LCD screen however much there is to show, and the filter field no longer pushes the list of services out of sight.
* Everything on Severed's screen glows in the phosphor color you chose, errors included, and the scan lines cross its menus too.
* CR300's wheel stays with the room you chose when another app regroups rooms. Its playlist editor is quick even at 1,000 songs, covers that load late now show in its left half, and the last square covers have rounded corners.
* CR200's list symbols match the real controller's, and CR200 and CR300 show one on rows that come without a picture, like those on Spotify's home page.
* Karaoke Machine counts every press of Next and Previous.
* Sonora shuts down and restarts promptly while someone is listening in "This browser". It could hang for up to 90 seconds.

## 1.5.0

The Style Release.

1.5.0 lays the groundwork for Sonora Pocket to reach its full potential, updates the theme engine to help creators build cooler stuff, gives CR300 four times as many styles, and brings another long list of fixes.

### <img src="https://sonoracontroller.com/pocket/img/pocket-icon.webp" width="40" align="absmiddle" alt=""> Sonora Pocket

<img src="https://sonoracontroller.com/img/pocket-y2.webp" width="120" align="right" alt="An Innioasis Y2 starting Sonora Pocket, its logo on the screen">There's a new Sonora in town!  Check out *Sonora Pocket*.  It's a self-contained version of Sonora that runs on inexpensive handheld MP3 players.

https://sonoracontroller.com/pocket/

Watch the [launch video](https://youtu.be/-lERkCXZq10).

A lot of work was done behind the scenes in this release to keep Sonora and Sonora Pocket in sync, visually and behaviorally.

Sonora Pocket only has one theme - a port of Sonora's CR300.  CR300 now has 200 styles to choose from, however!<br clear="right">

### Theme engine improvements

Sonora got its first user-submitted theme this month and it made me realize how limited external theme support was previously.

A theme installed from a .zip can now bring its own code and draw everything itself, just as Sonora's own themes do. Each browser asks before it runs a theme's code, and while that theme is in use, the page can reach only Sonora, LRCLIB, and YouTube. That can't rule out every misuse, so only run one if you trust whoever made it.

A theme can also name the GitHub repository it comes from. When a newer version is out, the theme chooser says "Update available" beside it, and uploading the new .zip offers to replace the one you have.

There's a new [theme gallery](https://github.com/Bretteroo/Sonora/blob/main/THEME-GALLERY.md) for the themes people make. It's empty so far, so yours could be the first. [THEMES.md](https://github.com/Bretteroo/Sonora/blob/main/THEMES.md) is now a complete guide to making a theme, publishing it, and getting it listed. It's written so you can hand it to an AI and describe the theme you want.

### 200 styles for CR300

CR300 arrived with 48 styles. Now it has a total of 200: 50 each of dark, light, dark animated, and light animated. You'll find them under Style, now the first row in Controller Settings.

CR300 also gains:

* A Power Settings page, for when the screen turns off, how long Now Playing stays on, and when the dimmed clock goes dark. You can also keep the screen on all the time.
* A place to sign in to your Sonos account.
* Play from Here, in a song's menu.
* The audio's format on Now Playing.
* The song, artist, and service under the cover on the lyrics page, which now keeps the screen on.

### What's new

* Pick a song on an album or playlist page, and the whole album or playlist plays from there, as in the Sonos apps. Double-click it in the desktop themes, or tap it in the phone-style ones (#50). Thanks to @kdorepos for the idea and the code.
* The "This browser" room can crossfade between songs.
* Hearts and thumbs are now on the playing bar in Liquid Glass, Sonofuture, and Material Girl (#55). Thanks again to @kdorepos for the idea.
* Queues of any length are shown in full. Only the first 500 songs were listed before.
* Sonora starts faster, and a speaker that doesn't answer no longer holds up the others.
* The list of music services is now exactly what's on your Sonos system. Linking an account in Sonora puts it on your speakers, and removing one takes it off.
* In Liquid Glass, Sonofuture, and Hi-Fi, a service with several accounts now has a button for choosing between them.
* CR100's Button Brightness now goes all the way down to off.

### Fixes

* Hi-Fi's Tape deck no longer freezes with a long queue (#49). Thanks to @tom-da-cat for reporting it.
* A station started in another app could take up to a minute to show in Sonora. It now shows right away.
* Some songs in the queue showed a long web address instead of a title. They now show their title, artist, and album.
* In a theme installed from a .zip, music now plays in the room you chose. It used to play in the first room of the system.
* Albums and playlists play from Spotify's home page, and stations play from the home pages of TuneIn (New) and Sonos Radio.
* Favorites are saved under their own names. A Plex album held in several libraries used to be saved as "Music".
* Lyrics and the playback clock start over when a song repeats.
* In "This browser", a song picked from a Sonos playlist starts at that song instead of the first one.
* Spotify's heart no longer goes missing after one failed lookup, and the add and remove rows in Info & Options work.
* A service that needs no sign-in can be removed from S2.
* A room no longer looks muted for several seconds after it starts playing.
* Repeat no longer gets stuck on All where a single track can't repeat.
* A sleep timer set in another app now shows in Sonora.
* TuneIn's station art is sharper.
* A paused Spotify Connect session keeps its name instead of turning into "AirPlay or Spotify Connect".
* Material Girl's play button, progress line, and large cover now show in Safari.
* CR300 no longer stops working in a browser with no working 3D graphics. Its moving styles show a still picture there.
* The fine lines on CR100 and CR200 stay whole at every size.
* On phones in Firefox, the wheels on CR100 and CR300 no longer have a moire effect across them.
* With "This browser" selected, CR300's Music menu lists the sources from all of your systems, not only the first.
* CR300's wheel clicks only when it moves something.

## 1.4.0

The Controller Release.

1.4.0 brings an homage to Sonos' tactile origins, sharper art, and a long list of fixes.

### CR100, CR200, and CR300 themes

This release adds three new themes to Sonora.

The original handheld Sonos Controller, the CR100, was released in 2005.  Sonos got out of the handheld business altogether in 2012 when they discontinued its successor, the CR200, in favor of a phone-apps-only approach.  Sonos never made a CR300.

I never had a chance to experience the CR100 or the CR200, so I've recreated both from artifacts found online (videos, reviews, ebay photos, user guides, etc).  They may not be 100% accurate, but should be pretty close!

The CR300 is a modern, purpose-built [virtual] hardware controller for today, not based on anything other than what I'd want to carry in my pocket.  CR300 has an OLED touchscreen that accepts taps and clicks, but it also has a clickwheel and buttons.  It's designed to be fully functional using either control mechanism.

All three of these themes can be operated docked or undocked.  Once docked, you can choose from a dozen different environments in which to place your virtual device.  CR300 also includes 48 on-screen themes of its own (called "styles") that change the appearance of its on-screen display.  All of those options combined with CR300's light and dark cases makes for a total of 1248 possible display combinations! 

Try using CR300 on your mobile device in full screen mode.  It's quite nice!

### What's new

* The quick theme switcher (Control + Y) shows each theme's screenshot and description when you hover its name and has a grip now for easy dragging.
* Now Playing shows the audio's format (encoding, bitrate, and sample format) on S1 and S2 alike.
* Software updates are offered per speaker: players on a legacy line are offered that line's build, each speaker can be updated on its own from the speaker table, and the update dialog lists every version with its device count and a link to Sonos' release notes.
* A speaker that drops out of its household stays listed as "not connected" for 90 days, in-line with Sonos' own docs.
* A TV input's name now comes from the speaker itself, so it no longer needs a Sonos sign-in.
* Music services' own error messages are shown instead of cryptic codes, and a speaker's refusal names the room and says what went wrong, in all 20 languages.
* Art that a service hands out at a low resolution are fetched at the size they're drawn on-screen (if the theme supports it) when the service offers a larger copy.
* Long playlists scroll smoothly, even at thousands of tracks (#46). Thanks to @tom-da-cat for reporting it.
* A station unavailable in your region that sends a short recording in place of its broadcast (Virgin Radio UK, for one) now plays that recording. 
* The "This browser" room picks up where it was after a page reload, and says which system's account its music comes from when S1 and S2 are both present.
* Rooms report when an alarm is sounding or snoozed, and Sonora's API can snooze it.
* Material Girl's colors fade with the album art, and its big player fits the window without scrolling.
* Severed's room strip slides out and back in when you change systems.  Praise Kier.

### Fixes

* Spotify Connect: seek, Next, and Previous no longer go missing for a whole song, and the CR themes and Karaoke Machine no longer show a "1/1" queue count during a session.
* A stereo pair no longer drops volume changes with UPnP errors 1001 and 1002.  This was rare, but annoying.
* The playback clock holds at 0:00 until a new track actually starts, instead of running ahead and jumping back.
* A stopped station keeps its cover, and Recently Played shows a station's own picture instead of the last song's.
* Favorites saved while browsing keep their pictures.
* Service tracks queued without a description now show their title, artist, album, length, and art.
* A soundbar on a TV input with no signal no longer shows those animated "playing" bars.
* The alarm list opens even when the room's own speaker stops answering.
* Recently Played no longer lists the same item twice.
* A service sign-in that belongs to another account is refused instead of linked under the wrong name.
* Hi-Fi no longer shows a gap beside the cover in Safari (#44). Thanks to @v1nc3lx for reporting it.
* Covers crossfade in as soon as they arrive, rating buttons fade in without moving the player, and the queue's drag ghost stays under the pointer.
* Karaoke Machine: idle frame rate in Firefox is much improved, key labels now move with their keys, and songs from stations with very long stream addresses play properly instead of failing.
* Installed themes' transport bar, tab row, font, and fixed colors, plus assorted drawing glitches across the built-in themes.
* The container now installs current versions of its Python packages. Releases 1.0.1 to 1.3.0 shipped the package versions pinned for 1.0.0.

## 1.3.0

The Karaoke Release. 1.3.0 brings a new "Karaoke Machine" theme, a much faster way to switch themes, and a long list of fixes.

### Karaoke Machine

A new theme brings karaoke to your Sonos system, with industrial and UI design inspired by some of the 1990s' finest LaserDisc players.

With Karaoke Machine, you'll select your songs from a three-ring binder filled with songs from your music library (and from any linked services that list songs by artist).  Sing along to chunky lyrics animated in time with your chosen songs over video backgrounds.  Every karaoke machine I've ever used has had a Korean-first UI, so I decided Sonora should do the same.

As before, lyrics are provided by the outstanding LRCLIB project.  If any aren't perfectly synced with the music, you can nudge them back or ahead a bit to make them perfect.

The video backgrounds are your own YouTube links (videos and/or playlists), pasted into Settings.  (At least 30 are suggested to avoid repeats.)  They will play randomly and won't repeat until each has played once.  Search YouTube for "karaoke bgv" to get started.

Settings also hides an alternate cabinet: same software, different hardware.

Karaoke Machine leaves out some features that aren't strictly required for a proper karaoke experience.  If you want to create sleep timers, alarms, or mess around with rooms' EQ settings, you'll need to do that in any of the other 14 themes before switching to KM.

Please drop your thoughts on Karaoke Machine in the discussions!

### What's new

* Fast theme switch: Control + Y (Command + Y on a Mac) opens a floating theme picker in every theme, so you can try out different themes without drilling into Settings.
* Tap a lyric line to jump to that point in the song.
* On touch screens, a tap beside a volume slider's handle moves the volume by one step instead of jumping to the tap, so a stray tap can't send a room to full volume (#33). Thanks to @hasifantasy for reporting it.
* Severed's "% Complete" heading now measures how far the room is through its whole queue, and reads "Live" for a live broadcast (#37). Thanks to @kzshantonu for the idea.
* The "This browser" room now plays Sonos playlists and service albums, and keeps its list after a page reload.
* A search with no filter picked labels each result (Song, Album), and picking a filter narrows the results already found instead of searching again.
* "View All Songs on Album" opens the album's full page, with its art, Play, Shuffle, and "..." menu.
* Liquid Glass on phones: the tab bar folds away while you scroll, the bars are clearer glass, and pages scroll and fade behind them. Sonofuture's pages scroll behind its bars too.
* Liquid Glass and Sonofuture: the big player's background fades from one album's colors to the next.
* Material Girl's big player shows the whole cover over a turning shape that pauses with the music, and Recently Played slides into its new order.
* A service already streaming on as many devices as the account allows now says so.
* Library files without tags are named after the file.
* Queues no longer show track lengths. Too many services only report a length once the track is playing, so the column was never consistent.

### Fixes

* Audio Delay, Height Level, and the other room sliders no longer jump to the middle after a click.
* Group volume follows the way the speakers scale each room more closely while the slider moves.
* Stop on a soundbar returns to the TV input.
* The "explicit" badge no longer gets stuck on for a service after its first explicit track.
* In-progress firmware updates are now reported as such.
* A song's initial buffering is no longer counted as a dropout in the network check.
* A station whose own lookup fails no longer leaves its songs without covers.
* A queue cleared while a stream was starting no longer keeps saying "Connecting...".
* The speaker health donut's last segment no longer spills past 12 o'clock.
* The system dropdown is readable again in the Windows and Hot Dog Stand themes.
* Round tiles' Play buttons are no longer cut off, and "..." menus open under their button, in Material Girl and Severed.
* Severed: the Mix key now only shows when a group is selected, long slider labels wrap instead of being cut off, and keys no longer flash before fading in.
* The scene editor in Liquid Glass and Sonofuture keeps Save and Cancel on screen on a phone.
* Sonofuture and Liquid Glass: tapped buttons no longer stay highlighted on phones, and the room name lines up beside Home's headings.
* Long song titles scroll smoothly in Firefox on phones.
* Error log entries now show the date as well as the time.

## 1.2.1

This release fixes several S2 services, gets rooms back up a little more smoothly after a network outage, and lets a sleep timer turn off your TV.

### What's new

* When a soundbar is playing from TV input, a sleep timer now also turns off the TV. This needs an HDMI soundbar, HDMI-CEC enabled on the TV, and for now it only works on S2 soundbars.  S1 CEC control isn't documented anywhere and I don't have an S1 soundbar to test with.
* Lyrics now show for stations that put the song on the Information line as "Artist - Title" instead of sending separate tags. Sonora also tries "Title - Artist", since some stations send it that way.
* Sonora checks in with your speakers less frequently: every half hour instead of every nine minutes, for less chatter on your network.
* Sonora now plays HLS stations more closely to the official apps, so other Sonos apps now show the station by name, not as an unnamed web stream.
* In Sonofuture and Liquid Glass, a row's "..." menu opens beside the button instead of way on the other side of the row. Clicking a song row no longer opens its menu: click its art or double-click the row to play it, and use "..." or a right-click for the menu.
* Every page in Sonofuture, Liquid Glass, and Material Girl now has consistently-styled headers.
* Scenes are now listed in every theme's keyboard shortcuts.
* The 'No speakers found' page now shows Sonora's version number.

### Fixes

* It worked in S1, and now Apple Music correctly browses and searches on S2 (#32). Thanks to @jgorhan for reporting it.
* Sonos Radio on S2 no longer shows "No selections are available."
* An S2 service whose login has lapsed in the Sonos app now shows the caution badge instead of failing.
* After a network outage, every room picks up again within seconds of the network coming back. Before, some rooms stayed frozen until Sonora was restarted.
* Slow stations (like CBC Radio) now get more time to start playing instead of ending in an error.
* A station's art and name no longer flicker as it starts (Planet Radio), and slow station art shows right away (NTS Radio).
* A queued station that can't be reached now shows an error instead of silently skipping to the next song.
* Stations listed as collections, like Radio France's, open as folders instead of failing to play.
* Shelves and album lists show a folder in Liquid Glass, Sonofuture, Hi-Fi, Severed, and Material Girl, instead of the stack icon.
* Opening a service that can't be searched no longer takes over the search box.
* Letters like g and y are no longer cut off under "Next" in some themes.
* Hi-Fi's Tuner tile names sit centered on their icons.
* Severed's date and time fields, placeholder covers, and choice boxes are drawn in the phosphor instead of browser colors.
* The Sonos sign-in now stays alive perpetually instead of lapsing after a day.
* If one speaker doesn't answer a household browse, Sonora asks another.
* Sonora's update notice now requires a single button press to dismiss.  An accidental unfocused errant click at just the wrong time could mean you'd be running an old version of Sonora for months without ever knowing about the better life that awaited you.

## 1.2.0

### Added support for Scenes

Scenes are a way of setting a variety of content, volume levels, and tone settings in several different rooms with just one click.  Once you’ve created a few scenes, interacting with your Sonos system can become a single-button endeavor, not a drillfest through menus.  I built support for scenes over the course of a week based on my best guesses as to how they should work, so its implementation may not be ideal for your particular use case.  Please let me know if you’ve got any feedback on scenes over in the Discussions!

### Music service improvements

Many more music services can now be searched, browsed, and played with this release (Apple Music and SoundCloud work now), but some (YouTube Music, maybe others) can never fully work with Sonora due to their required use of Sonos’ own private keys.  Requiring Sonos’ own signing key is a design decision Sonos has made and Sonora is bound to respect it.  Sonora does not (and cannot) contain these keys.

### What’s new

* Scenes. One tap sets up a whole listening session: which rooms are grouped, each room’s volume and tone, and what plays where, for as long as you like or on a timer. Every theme supports scenes, and each has its own themed editor. Check the readme to learn more about how scenes work. Thanks to reddit user larryboy44 for the suggestion to add scenes to Sonora!
* Alarms can now activate scenes.  The Sonora server must be running for scene alarms to fire, so installing it on a laptop or a PC that you regularly power down is not recommended.
* Apple Music, SoundCloud, and other services that can only be linked in a Sonos app now browse, search, and play in Sonora, using the login your speakers already hold. These services also no longer need to be linked a second time in Sonora. Thanks to BookCatKid’s SoCo music-services fork for showing how this is possible.
* A service that only works with Sonos’ own apps (like YouTube Music) now says so instead of showing an error.
* Apple Music radio and other HLS stations now show what’s on, with the artist and album.
* Service rows have better placeholder art in many spots.
* The “This browser” room now takes Add to Queue, Play Next, and Sonos playlists.
* In the “This browser” room, a stream locked with DRM (like Apple Music radio) now shows the appropriate error message instead of playing silence.
* Severed: The Apply button lights up when you change the phosphor, key sounds, or color art.
* Mobile users can now access the easter egg.

### Fixes

* Rooms no longer disappear after Sonora sits idle and the network stops answering discovery (#24). Thanks to @hasifantasy for reporting it.
* S2 speakers on the “legacy device” firmware branch are no longer offered S2.1 updates that they can’t take (#23). Thanks to @Fabri1960 for reporting it.
* A factory-reset speaker no longer shows up as a second system.
* One slow service on S1 (frequently the CBC) no longer empties the whole list of music services.
* A room no longer appears twice for a moment while its group changes hands on S1.
* A station whose first item fails while the next one loads is no longer reported as failed.
* Group volume popovers, confirmation dialogs, and the Add Music Services icon match their theme in more of the desktop themes.
* Hi-Fi’s mute keys stay down the moment they’re pressed instead of double-pressing.
* Severed’s keyboard deck stays whole in narrow windows.
* Alarm times follow your system’s 12- or 24-hour setting in every theme.
* Severed’s alarm list keeps its columns lined up from row to row.
* A music library password can no longer end up in Sonora’s log.

## 1.1.0

### What’s new

* Sonora can be installed on Unraid from the Apps tab. Search for Sonora.
* Long lists now load 100 rows at a time as you scroll.
* Adds a vertical alphabet bar for long lists in ten themes, with magnification, instant jumps back to loaded sections, and a loading indicator. Hello, big local libraries!
* Sonora silently checks GitHub for a new release once a week, and every theme shows a simple notification when one is out with a link to the changelog.  If this is annoying, let me know.
* Now-playing text that’s too long to fit scrolls in every theme’s player, bar, and room cards.
* Podcast episodes name their show under them in every bar and card. Sonos Web and Hi-Fi also show a podcast’s release date, an audiobook’s narrator and book, and a broadcast’s show or what’s on air.
* Stations that announce the song on air in their stream text now show that song and artist (#19). Thanks to @v1nc3lx for reporting it.
* Modals fade in and out, and modals with a title bar can be dragged.
* TV rooms, Sonos Favorites, and Recently Played follow the official apps more closely. Recently Played fills in missing art from your Favorites and leaves out announcements, chimes, and alerts from things like Home Assistant.
* Sonos Web: Manage and “+” on Your Services open Content Services pages. Removing a service asks whether to remove it from Sonos, Sonora, or both.
* Liquid Glass and Sonofuture: a reworked big player. A group shows one volume slider, the whole player fits a phone screen, and the queue slides in from the right. Optimizations to Liquid Glass mean it now runs a full 60 frames a second instead of about 18.
* Material Girl: time and date pickers match Material Design 3.
* A user's Sonos account login has its own page in Settings.
* Removing a music folder shows it being removed, and a folder being added survives a Sonora restart.
* The upgrade advisor’s answer folds shut and open when you choose a different plan.
* When the “This browser” room is selected, the search box switches to whatever service it’s playing, and Alarms opens for it.
* Easter egg added

### Fixes

* A stereo pair no longer vanishes when both speakers report the channel map (#15). Thanks to @prasta1 for the fix.
* Group volume keeps up with the slider, and in Sonos Web the room sliders inside a group can be reached again.
* The seek bar no longer jumps back after a seek, and Sonos Web’s seek bar takes clicks reliably.
* Two rooms with the same name stay two rooms, and a room’s new icon arrives with its new name.
* Services found only on S2 (like TuneIn (New)) keep their icons, and Sonos Web shows each system’s own service icons.
* Station text with escaped commas reads cleanly. A stream station that names no song reads as On Now in the Windows theme.
* The sleep timer in the Windows and macOS themes behaves like the apps’, and its countdown shows in the header and the button row.
* The "Clear queue?" and "Save queue?" dialogs no longer appear layered behind the music sources.
* Phone tab bars stay tappable and visible when the page is slightly zoomed.  You're welcome, fellow fat finger fellows.
* Settings now fit short windows in Hi-Fi and Material Girl, and settings pages no longer cut off shadows and focus rings.
* Menus near the window’s right edge no longer squeeze, and dropdown arrows no longer jump on hover.
* The “lost its connection” screen is spaced out in the desktop themes, and its text is now legible in Hot Dog Stand.
* Severed’s dropdowns had missing scanlines, and Severed's text sizes match in the Upgrade Advisor and Network Check.
* Material Girl’s group and queue counts no longer look like warnings.

## 1.0.5

### What’s new

* More polish to theme switching.  Themes fade into each other and their preview screenshots do, too.
* The built-in themes' version numbers now match the version of Sonora they came with.
* Opening Music Library from the list of sources makes the search box switch to Music Library, just as opening a service already did.
* Rating buttons for services like Pandora and AccuRadio now appear in the "This browser" room.
* The upgrade advisor’s affiliate disclosure now says even more explicitly that its “Buy now” buttons are Amazon affiliate links.
* Toasts don't pile up any more - a new one replaces the old.  Errors and warnings are still kept in the Log.

### Fixes

* Home Assistant: opening Sonora from the sidebar no longer fails with “Sonora does not answer to the name…” when Home Assistant is reached via domain name (#14).
* Clicking a Music Library search result opens it, instead of returning to the list of sources (#16). Thanks to @prasta1 for reporting it and tracking down the cause.
* Sonos Web on a phone: the Language and Theme lists in Settings fit inside their rows.
* Sonofuture and Liquid Glass draw service rating icons at their proper shape.
* General cleanups to the Severed theme.

## 1.0.4

The big changes for 1.0.4:

* A new theme, Severed.
* The Home Assistant app's port settings now take effect.

### What's new

* Severed: A desk terminal for doing mysterious and important work. Soothing scanlines and a phosphor glow pour over your music library. Uniquely suited for macrodata refinement.
* Hi-Fi: lyrics without timings open whole in a panel from the display, and a long lyric line runs on to a second line.
* Material Girl: a group's Sound and settings now step through every speaker in the group.
* Settings in Material Girl, Sonofuture, Liquid Glass, and Hi-Fi: the list of pages and the page beside it now scroll independently.

### Fixes

* Home Assistant: changing the web port or the speaker callback port on the Configuration tab now takes effect. 1.0.3 ignored them.
* Sonora keeps up with your speakers when the computer running it gets a new network address. Previously if an IP changed, it would only show old data.
* The search service you picked from the menu stays picked while the room plays from that service, instead of switching back whenever the list of services reloads.
* The Network check no longer counts a speaker connected over the household's Wi-Fi as part of SonosNet.
* About shows the version of the Sonora serving the page.
* Installs run from a git clone show a development version (such as 1.0.5-dev) when they're ahead of the latest release, and are still told when the next release is out.

## 1.0.3

The big changes for 1.0.3:

* Sonora now shows lyrics!  Big thanks to the [LRCLIB](https://lrclib.net/) project for existing.
* Speaker discovery now works for Docker Desktop installs on macOS.
* “About Sonora” now reports when new versions are available.

### What’s new

* Lyrics: follow along with the words to whatever’s playing, timed to the music where possible. They come directly from LRCLIB to your browser, bypassing the Sonora server entirely.
* Sonora now works properly in Docker Desktop on macOS. Turn on host networking in Docker Desktop’s settings, then install as the README describes.
* Home Assistant users can now change the ports that Sonora uses on the Configuration tab.
* The About card says when a newer Sonora is available.
* You can now “Add to Home Screen” from mobile browsers.
* Coromar, Hot Dog Stand, and Solarized have a Troubleshooting page. The Network check shows only the system you picked, and its mesh advice is a short list.
* Players are named the way Sonos names them (without the “Sonos” prefix, in most cases), and the two generations of Connect:Amps are now properly identified.

### Fixes

* In Firefox, clicking the position bar seeks to where you clicked in all cases.
* Search matches are more legible, the search menu shows service icons, and the results header is fixed in Solarized, Outrun, Sedona, and Hot Dog Stand.
* Pictures for Recently Played and for service items no longer go missing.
* A favorite whose item the service has removed now says so.
* Lyrics wait their turn with LRCLIB instead of failing when it’s busy.
* A speaker stays online while its household lists it, a household no longer shows up twice when speakers have a less than ideal connection, and a speaker that stops taking subscriptions is reported once instead of again and again.
* General polish across all themes.

## 1.0.2

Sonora can now run inside Home Assistant.

* Sonora can be installed as a Home Assistant app and opened from Home Assistant's sidebar. Phones and other computers can still reach it directly on port 50205.
