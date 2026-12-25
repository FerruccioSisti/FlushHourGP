# Build Flush Hour GP

Build a finished, online, pixel-art kart racer that runs in the browser, for 2 to 8 friends. Work through this whole document in one go. Make sensible calls yourself and write them down in `DECISIONS.md` instead of stopping to ask me. The only time you stop is when deploying needs me to log in.

There is already a single-player demo in `demo/` that my friends and I like. **Your job is to turn that demo into the real game: same look, same driving feel, same jokes, plus real online rooms.** It isn't a redesign.

## 1. Start here

Before writing code:

1. Open `demo/index.html` and race it. Double-clicking works, but music needs a local server (`npx serve demo`).
2. Read `demo/game.js` all the way through. It is compact, but it is the source of truth for the track building, renderer, driving, items, CPU drivers and HUD. If this document and the demo disagree, this document wins.
3. Look at every image in `reference/`.
4. If `../Moertal Kombat` exists, read how it handles hosting and online rooms. **Read only, never change anything in that folder.** If it already has a working server setup that can meet section 5, reuse that approach and host. If not, use the default in section 4.
5. Write a short plan in `DECISIONS.md`, then build.

### What's in this folder

| Path | What it is |
|---|---|
| `demo/` | The playable demo. Reference only, don't edit it. |
| `assets/atlas.png`, `assets/atlas.json` | Every sprite in one sheet. `pos` is `[x, y, w, h]` per sprite, `font` is `[x, width]` per character inside the `font` sprite (12 px tall), `seat` is where a driver sits in each kart's side view. |
| `assets/sprites/` | The same sprites as separate PNGs. |
| `assets/game-data.json` | Drivers, karts and stats, items, item odds, track points, laps. |
| `assets/audio/` | One song per course plus `lobby.mp3`. Loop points are in `music.json`. |
| `reference/` | Screenshots of the demo and labelled sprite sheets. |

Sprite names: `rb_`, `rd_`, `rf_` are kart back, driver and kart front seen from behind, with frames 0 left, 1 straight, 2 right. `rl_` is legs on the bike. `sb_`, `d_`, `sf_` are the same layers from the side, with `lw_` and `lm_` for legs in the wheelchair and on the bike. `h_` is a portrait. See `rear()` and `side()` in the demo for how they stack.

## 2. Things I've already decided

Don't change these.

- **Drivers are looks only, and unique in a room.** Once someone picks Moe, nobody else can.
- **Karts carry the stats and the perk.** Anyone can use any kart, and two people can use the same one.
- **Equal karts** is a room option. When it's on, stats, weight and perks are all switched off and kart choice is just looks.
- **2 to 8 racers.** A 1v1 is a proper mode, not an afterthought. So is one person against bots.
- **Only the host starts the race**, whenever they want, without waiting for a full room.
- **The host picks "Fill with CPUs" or "Players only".** Players only needs at least 2 people.
- **E uses an item. Q throws it backwards.** Space drifts. WASD or arrows drive.
- **No sharp turns.** Use the track points as they are. If you touch them, no corner may have a radius under 200 units.
- **Pixel art everywhere**, drawn at 384 x 216 and scaled up with no smoothing.
- **All 13 items, 11 drivers, 11 karts and 5 courses stay.** If you think something should go, ask me in `DECISIONS.md` and leave it in.
- Eric's name is just "Eric". Don't add nicknames for anyone.
- No real logos, brand names or real trading card art. The parody versions here are what I want.

## 3. The game

### Driving
Port the numbers from the demo and don't retune them: speed, acceleration, off-road slowdown, steering, drift, boost pads and slipstream. Run the simulation at a fixed 60 Hz, separate from the frame rate.

Drift: steer and hold Space above 150 speed. Sparks go white, then yellow at 0.7 s (small boost), then pink at 1.5 s (big boost). Release for the boost. Letting go of the steering ends the drift.

### Karts
Stats are in `game-data.json`. All 11 perks have to actually work: faster recovery, longer iced capps, shoving lighter karts, faster drift charge, better off-road, sharper turning, longer drift boosts, high top speed with longer spin-outs, blocking the first hit each lap, slipstream, and fastest but slow to launch.

### Items
Copy the demo's behaviour and timings. "Safe" means golden iced capp or vape: can't be hit, blinded, cut off or swapped.

| Item | What it does |
|---|---|
| Iced capp | Speed boost, 1.5 s. |
| Bidet blaster | Short spray that spins out karts close by. Throws both ways. |
| Green money bag | Flies straight and bounces off the edges. Can hit the person who threw it. Both ways. |
| Red money bag | Homes in on the next kart ahead. Thrown backwards it goes straight. |
| Eric's crutch | Boomerang. Can hit once going out and once coming back. Both ways. |
| Flight to Cancun | Swaps places with whoever is in first: position, lap, speed and direction. |
| Internet cut out | The leader's screen goes black for 1.7 s with "Sorry my internet cut out" while their kart coasts along the track slowly. |
| Youssef's hair | The user grows a giant broccoli. Everyone behind them gets hair over the top of their screen for 4.5 s. They can still see the road right in front. CPUs behind slow down and wobble instead. |
| The vape | Last place only. Up to 3.6 s of autopilot at 1.75x speed, safe, knocks karts and traffic aside, leaves clouds. Eases off on reaching 1st. |
| Golden iced capp | 6 s of being safe and faster. |
| Triple iced capp, triple green bags, triple red bags | Three uses, one press each, with a counter by the item slot. |

- Odds by position are in `itemOdds`. The vape is only for last place. In a 1v1 you must be more than 25 track nodes behind to count as last.
- Using Cancun or internet cut out with no valid target doesn't waste the item.
- In the demo, CPUs can only use internet cut out and Cancun once each per race, not in the opening seconds, and cut out only hits the player. Keep the once-per-race limits, and let either one hit whoever is really leading.

### Courses

| Course | Laps | Item box | Notes |
|---|---|---|---|
| Jackson Park | 3 | Girl's portrait | Night, fall trees, sunken garden, shades lurking on the grass. |
| Moe's Gym | 3 | Dumbbell | Front desk, change rooms, pool, sauna, machines, free weights, cardio, Moe's office. |
| The Card Shop | 3 | Card back | You're tiny and the track is a board game. |
| Bay Street HQ | 3 | Black bank card | Bay Street, marble lobby, sky park over the tracks, vault. |
| Windsor Roundabout | 5 | Angry goose | Live traffic. Cars and buses crash into each other and the wrecks stay as obstacles for a while. |

Rebuild each course's floor, zones, scenery, signs and sky the way the demo does. Scenery between the camera and the player must not block the view.

### CPU drivers
Easy, normal and hard. They follow the track, dodge traffic, use every item, throw backwards when someone is behind, and keep the remaining uses of a triple. **The demo's catch-up is tied to the one player. Change it** so each CPU reacts to the nearest human, gently, and never slows down so much that it looks fake.

### Seeing other people
In the demo every kart is drawn from behind. Online, people spin out, reverse and face you, so use the side view when a kart is roughly side-on to the camera, flipped for direction. For karts facing the camera, draw a matching front view in the same pixel style for each kart, with the driver's `h_` portrait as the head.

## 4. Tech

- TypeScript and Vite. Plain canvas, no game engine, no UI framework unless you really need one.
- **Default host: Cloudflare Workers with one Durable Object per room**, serving the built site from the same Worker. SQLite-backed Durable Objects work on the free plan. Check Cloudflare's current docs before writing the config.
- `npm run dev` must run the whole thing locally, rooms included, with no account.

Split it like this:

```
src/shared/   tracks, driving, items, CPU, traffic, rules, message types. No DOM, no network.
src/server/   the Worker and the room
src/client/   renderer, input, audio, HUD, menus, networking
tests/
```

`shared` contains one `RoomSim` class that runs a race. The server runs it for online rooms. **Solo against bots runs the exact same class inside the browser**, so solo works with no server and the rules can't drift apart. Pass in a seeded random source and never call `Math.random` inside `shared`.

## 5. Online play

This is the most important part. It has to feel good on ordinary home internet.

**Who decides what**
- **Your browser drives your own kart.** Your steering never waits for the network. It sends position, angle, speed, drift and lap progress 20 times a second.
- **The server decides everything shared:** countdown, item boxes and which item you get, item use, projectiles, hits, traffic, CPU karts, laps, positions, finishing order.
- The server sanity-checks what clients send: impossible speed or jumps, skipped sections of track, items you don't have. Correct the player instead of kicking them. These are friends, so this is mostly to survive lag and bugs.

**Making it smooth**
- The server sends snapshots 20 times a second. Draw other karts about 100 ms in the past and blend between snapshots, then extrapolate for at most 200 ms if one is late.
- Your item use shows its sound and animation straight away, then the server confirms it or takes it back.
- Kart bumps push only your own kart on your side, softly.
- Anything the server does to your kart (Cancun, a correction, the end of the vape) carries a number. Send it back in later updates, and the server ignores positions from before the teleport.
- Laps are counted by passing checkpoints in order, so reversing over the line does nothing.
- Sync clocks when joining, so "GO!" lands at the same moment for everyone.
- Compact binary messages for positions, JSON for lobby events. Put a protocol version in the first message, and if it's out of date, tell the player to refresh.
- Send at most 20 messages a second per player. Cloudflare counts 20 incoming messages as one request and the free plan has 100,000 requests a day, so a full room should get about 3.5 hours of nonstop racing a day. Stop all ticking when a room is empty or sitting in the lobby.

**Dropping out**
- If someone disconnects or switches tabs mid-race, a CPU takes over their kart at once and everyone sees "Sorry my internet cut out" with their name.
- They get their kart back if they return before the race ends. Keep a private rejoin token in session storage.
- If the host leaves, the person who has been there longest becomes host. The race carries on.
- Someone who opens the link mid-race watches, then joins the next one.
- Leaving frees up your driver. Empty rooms clean themselves up.

**Race end:** once the first human finishes, everyone else has 45 seconds. After that, whoever is left is ranked by how far they got.

## 6. Screens

1. **Title.** Name box (remembered), **Create room**, **Join with code**, **Solo**.
2. **Room.** Four-letter code and a big **Copy link** button, since we'll paste it in Discord. Eight slots with everyone's name, driver, kart and ping. Driver picker with taken ones greyed out, kart picker with perks. Ready is just for show and never blocks the host. Give the link a good preview title and image for Discord.
3. **Host settings**, visible to everyone: fill with CPUs or players only, race size (2 to 8), CPU difficulty, items (off, rare, normal, chaos), laps (course default, 1, 3, 5, 7), equal karts. Locked during a race. "Fill with CPUs" fills up to the race size. The Start button says exactly what will happen, like "Start 1v1" or "Start 6 player race", and says why when it can't start.
4. **Course vote.** 15 seconds, one vote each, ties broken at random. The host can skip the vote and pick.
5. **Race.** The demo's HUD: item slot with counter, position, lap, timer, portraits in order, minimap, messages. Show people's names over their karts, without letting them pile on top of each other in a pack.
6. **Results.** Finishing order, times, points, and a running total for the night. Points by place: 15, 12, 10, 8, 6, 4, 2, 1. Host picks "Next race" or "Back to room".
7. **Settings**, reachable any time, even mid-race: remappable controls, music and sound volume, camera distance, auto-accelerate, reduced shake and flashing. A controls and drifting guide lives here and on the title screen.

Phones: keep the demo's touch controls and make the menus fit a 390 px wide screen.

Two people picking the same driver at the same moment: the first one gets it, the other stays on their old pick and is told why.

## 7. Look and sound

- Match the demo's menu style: chunky black outlines, flat pale blue, yellow, red and off-white, pixel headings, readable body text.
- New art has to match the existing sprites: same pixel size, 1 px dark outline (`#17121f`), a couple of shades per colour, no gradients or blur. Never scale some sprites to a different pixel density in the menus.
- Each course plays its own song, looping at the points in `music.json`. The lobby plays `lobby.mp3`. Start audio on the first click or key.
- Sound effects are synthesized in the demo. Port them, including the power chord when Julian's guitar kart boosts.

## 8. How to work

Build in this order and get each stage really working before the next. Commit after each one.

1. Project setup, shared code, and solo racing on all 5 courses matching the demo.
2. Rooms, lobby, and two people racing online on Jackson Park.
3. 8 people, CPUs filling seats, all courses, all items online.
4. Dropping out, rejoining, host changes, spectating, bad connections.
5. Vote, results, points, settings, front-view sprites, touch, polish.

Don't leave placeholders, dead buttons or TODOs. When something breaks, find the cause instead of hiding it.

## 9. Done means tested

Write these as automated tests, run them, and fix what fails.

**Rules**
- With a fixed seed, all 5 courses finish with 2, 4 and 8 karts at every CPU difficulty.
- Every item: does its job, both directions where it applies, triples give exactly three uses, safe karts are immune.
- The vape never goes to anyone but last place. The 1v1 distance rule works.
- Equal karts gives everyone identical stats and no perks.

**Online, with real browser windows (Playwright)**
- 2 players only, 2 players plus CPUs, and 8 players each finish a race, and every window shows the same final order.
- Two clients grabbing the same driver at once: one gets it.
- Only the host can start or change settings, checked on the server too.
- Host leaves in the lobby and mid-race. A player drops and rejoins. A ninth person joins a full room and gets a clear message.
- Cancun works between two humans, with no snapping back.
- Repeat a race with 150 ms delay, 30 ms jitter and 2% of updates delayed badly. Your own kart must still feel instant, and other karts must not teleport.

**Performance:** 60 fps on a normal laptop with 8 karts. The server's tick should average under 4 ms.

Then take screenshots of every screen and all 5 courses, on desktop and at 390 px wide. **Actually look at them** next to `reference/` and fix anything that's cut off, overlapping, blurry, unreadable or off-style.

## 10. When you're finished

- `README.md`: how to run it, test it, deploy it and share a room, in plain steps for Windows.
- Get the deploy ready and check it as far as you can without an account. Then stop and tell me the exact commands to log in and deploy. Don't create accounts, buy anything or turn on a paid plan.
- Finish with a short summary: what works, what you tested and the results, anything you couldn't check, and any decision I should look at.
