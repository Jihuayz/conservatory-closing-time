# The Conservatory at Closing Time

[![make.fun · best-escape-room-game-20261221-1600](https://make.fun/badge/best-escape-room-game-20261221-1600.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600?utm_source=github&utm_medium=readme&utm_campaign=best-escape-room-game-20261221-1600)
[![rank](https://make.fun/badge/best-escape-room-game-20261221-1600/Jihuayz/conservatory-closing-time/rank.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-escape-room-game-20261221-1600)
[![reward](https://make.fun/badge/best-escape-room-game-20261221-1600/Jihuayz/conservatory-closing-time/reward.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600?utm_source=github&utm_medium=readme&utm_campaign=best-escape-room-game-20261221-1600)

An original one-room escape game that plays offline in a desktop browser
from its own static files — no build step, no library, no network
request. You are the evening volunteer at a glass conservatory, and at
19:45 the garden gate clicked shut behind you. The keeper has gone home.
Moss the cat is asleep on the potting bench and will not be helping.

The whole room sits in a single frame — arched glass, string lights, a
fountain, tagged plants, a seed cabinet, a locked bench drawer and the
iron gate — with your inventory, the lock count and a running clock
always in view. Three locks chain in an order the room itself teaches:

1. **The seed cabinet's three dials.** A pencilled tag says the dials
   follow the blooms. Count the hibiscus, the orchid and the moonflower
   vine, left to right — the clue is hidden in plain sight, tagged.
2. **The potting-bench drawer.** The cabinet holds a brass crank; the
   crank turns the fountain valve; the drained basin gives up a small
   silver key; the key opens the drawer.
3. **The garden-gate keypad.** The drawer holds a ceramic fuse for the
   junction box, and the keeper's label gives the code away: closing
   time, obviously — the same 19:45 painted on the sign over the gate.

Everything is clickable and answers back: the stopped clock, the
watering can, the cat. Hover labels name each hotspot, an objective
line always says what you are working on, and H asks for a hint that
points at the next link in the chain without solving it for you.
WebAudio supplies dial ticks, a success chime and a disappointed buzz.

## Controls

- Mouse — click objects to examine, take and use them; click dials and
  keypad keys in the close-up panels
- Tab / Shift+Tab + Enter — cycle hotspots and interact by keyboard
- Digits — type on the keypad (Backspace deletes) or shift the dials
- H — hint · M — mute · Esc — close a panel · R — restart

## Run

```sh
node serve.ts            # then open http://localhost:8080
```

Or open `game/index.html` directly in a desktop browser.
`MAKEFUN_OUTPUT_DIR=/tmp/out-conservatory node main.ts` copies `game/`
and `screenshots/` to the output directory and writes `dossier.json`
there (Node 22+, standard library only).

## License

MIT — see [LICENSE](LICENSE).
