# Decisions

## Plan
1. Shared code (`src/shared`): track, driving, items, CPU, traffic, one `RoomSim`. Solo runs it in the browser, the server runs it for rooms.
2. Client: port the demo's floors, sky, scenery, renderer, HUD and sounds. One renderer draws a "race view", which is either the local sim (solo) or the network view (online).
3. Server: one Cloudflare Durable Object per room. The room logic is a plain class (`src/server/room.ts`) with no Cloudflare code in it, so it can be tested in Node and moved to another host.
4. Bad networks, dropping out, then vote, results, settings, front views, touch, polish.
5. Tests: rules in Vitest, online in Playwright against the built Worker.

## Hosting
- **Cloudflare, not Render.** Moertal Kombat uses Render's free service. I read it (changed nothing). Render's free plan is 0.1 CPU, 5 GB a month outbound, about a minute to wake up, and can restart at any time. I judged an 8 player race to be at risk on that and used the default from the brief. I never tested it on Render, and by the numbers measured since (0.06 ms a tick here, very roughly 0.2 GB an hour with 8 people) it would probably fit.
- This PC has Node 22.8. The newest Wrangler and Vite need a newer Node, so the versions are pinned to the last ones that work here. Nothing was changed on your PC.
- A room sleeps in the lobby. The free plan counts time awake, so idle lobbies cost almost nothing.
- Empty rooms are deleted after 2 minutes. If everyone drops out mid-race, the race pauses until someone is back or the room is deleted.
- Restarting or redeploying the server ends any race that is running. People land back in the lobby with their points.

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
- Only people get a running total for the night. CPUs show points for that race only.

## Look
- **Own font.** Pixelify Sans was hard to read at these sizes, so the headings use a font made from the lettering already in the art (`tools/make-font.py`).
- Sprites in menus are always exactly 2x, so every pixel is the same size.
- New front views of all 11 drivers are used on cards, in results and while spinning out.
- On a phone held sideways, the buttons sit beside the picture and don't cover the map or your place.
- First-time players are given a free driver in that driver's own kart. After that the game remembers what they picked.

## Repo
- `flush-hour-gp-kit.zip` isn't on GitHub. Its contents are already in the repo.
