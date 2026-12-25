# Decisions

## Plan
1. Shared code (`src/shared`): track, driving, items, CPU, traffic, one `RoomSim`. Solo runs it in the browser, the server runs it for rooms.
2. Client: port the demo's floors, sky, scenery, renderer, HUD and sounds. One renderer draws a "race view", which is either the local sim (solo) or the network view (online).
3. Server: one Cloudflare Durable Object per room. The room logic is a plain class (`src/server/room.ts`) with no Cloudflare code in it, so it can be tested in Node and moved to another host.
4. Bad networks, dropping out, then vote, results, settings, front views, touch, polish.
5. Tests: rules in Vitest, online in Playwright against the built Worker.

## Hosting
- **Cloudflare, not Render.** Moertal Kombat uses Render's free service. I read it (changed nothing). Render's free plan is 0.1 CPU, 5 GB a month outbound, about a minute to wake up, and can restart at any time. An 8 player race with 20 snapshots a second would be at risk on that, so I used the default from the brief.
- This PC has Node 22.8. The newest Wrangler and Vite need a newer Node, so the versions are pinned to the last ones that work here. Nothing was changed on your PC.
