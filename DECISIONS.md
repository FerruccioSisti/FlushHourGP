# Decisions

## Plan
1. Shared code (`src/shared`): track, driving, items, CPU, traffic, one `RoomSim`. Solo runs it in the browser, the server runs it for rooms.
2. Client: port the demo's floors, sky, scenery, renderer, HUD and sounds. One renderer draws a "race view", which is either the local sim (solo) or the network view (online).
3. Server: one Node program holds every room, the page and the WebSockets. The room logic is a plain class (`src/server/room.ts`) with no hosting code in it.
4. Bad networks, dropping out, then vote, results, settings, front views, touch, polish.
5. Tests: rules in Vitest, online in Playwright against the built server.

## Hosting
- **Render, like Moertal Kombat.** I first built this for Cloudflare because I doubted Render's free plan could carry 8 players. Ferruccio asked for Render, to avoid another account. Measured since: a full 8 player race uses about 2% of one core on this PC, and the free plan has 10%.
- Rooms are only in memory. The free plan has no disk, so a restart loses them.
- The server is in Ohio, Render's closest region to Ontario.
- Every push to `main` deploys.
- Open pages ping the server so it doesn't fall asleep on a lobby. Hidden tabs stop after an hour, so a forgotten tab doesn't use up the free hours.
- Empty rooms are deleted after 2 minutes. If everyone drops out mid-race, the race pauses until someone is back or the room is deleted.
- Restarting or redeploying the server closes every room.

## Online
- Your own kart runs in your browser, so steering doesn't wait for the server. The server checks the result and runs everything else: CPUs, traffic, items, hits, laps and points.
- Other karts are drawn 100 ms behind the newest update, which hides uneven connections.
- If the server hears nothing from a racer for 3 seconds, a CPU drives until they return.
- Leaving the lobby frees your driver at once. Your points come back if you rejoin in the same tab.
- Room codes are 4 letters with no vowels, so they can't spell much. Names are up to 12 plain letters, numbers and simple marks.
- The server can hand out a chosen item for tests, but only when it is started with `TEST_HOOKS`. The deployed game isn't.

## Race rules the brief left open
- If more people are in the room than the race size, everyone still races.
- The grid is like the demo: CPUs ahead, people at the back with one CPU behind them.
- The vote ends 2 seconds after everyone has voted, rather than running the full timer.
- A race ends 4 seconds after the last connected person finishes. Otherwise there are 45 seconds after the first person finishes, and never more than 180 after the first kart.
- Internet cut out and Flight to Cancun aren't used up if you press them while in first.
- All CPUs together get one Internet cut out and one Flight to Cancun a race, and not in the first few seconds.
- A CPU holds a throwable item until it has someone to hit.
- CPUs speed up by at most 5% or slow down by at most 6%, depending on the nearest person.
- Getting hit cancels your drift.

## GP (asked for after the first version)
- A GP is 4 races. Then a leaderboard names the winner, and everyone goes back to the room after 30 seconds, or when the host presses the button. Points start again with the next GP, which replaces the running total for the night.
- CPUs score too and can win. The same CPUs stay for all 4 races.
- Level on points: more races won, then the better place in the last race.
- If too few people are left during a vote, the GP waits at the last results, so a refresh doesn't lose it.
- Solo is a 4 race GP too. With nobody to vote, you pick the next course on the results screen, and it suggests one you haven't raced. The leaderboard stays up until you press a button.
- Items can be switched off one by one in the room settings, solo too. Triples have their own switch. If everything for someone's place is off, the box gives another item that is still on.
- Flight to Cancun is gone if you don't use it within 10 seconds of getting it. A counter shows the time left. CPUs have the same limit.

## Look
- **Own font.** Pixelify Sans was hard to read at these sizes, so the headings use a font made from the lettering already in the art (`tools/make-font.py`).
- Sprites in menus are always exactly 2x, so every pixel is the same size.
- New front views of all 11 drivers are used on cards, in results and while spinning out.
- On a phone held sideways, the buttons sit beside the picture and don't cover the map or your place.
- First-time players are given a free driver in that driver's own kart. After that the game remembers what they picked.

## Repo
- `flush-hour-gp-kit.zip` isn't on GitHub. Its contents are already in the repo.
