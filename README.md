# Flush Hour GP

A pixel art kart racer for the browser. Up to 8 people race in a room, CPUs fill the empty spots, and solo works on its own. Nobody installs anything or makes an account to play.

## Set up (once)

1. Install Node.js 22 or newer from <https://nodejs.org> (the LTS button).
2. Open the project folder in File Explorer, click the address bar, type `cmd` and press Enter.
3. Run:

```
npm install
```

## Play on your own PC

```
npm run dev
```

Open the address it prints, normally <http://localhost:5173>. Press Ctrl+C in the window to stop it.

Rooms work here too, but only on this PC. To try one, open the room link in a second browser window. Two tabs of the same browser share a name and driver, so use a private window for the second person.

## Put it online

It runs on Render's free plan as one web service. `render.yaml` holds all the settings.

1. Log in at <https://dashboard.render.com>.
2. Press **New**, then **Blueprint**.
3. Pick the **FlushHourGP** repo and press **Connect**. If it isn't in the list, use the link there to give Render access to it on GitHub.
4. Type any Blueprint name, leave the branch on `main`, and press **Deploy Blueprint**.
5. Wait a few minutes until the `flush-hour-gp` service says **Live**. Its address is at the top of its page, like `https://flush-hour-gp.onrender.com`.

To put up a new version, push to `main` on GitHub. Render does the rest. Do it when nobody is playing: a new version closes every room and ends any GP in progress.

## Share a room

1. Open the game, type your name and press **Create room**.
2. Press **Copy link** and paste it in Discord. It shows a picture and the room code.
3. Everyone opens the link, types a name and presses **Join room**.
4. The host picks the settings and presses **Start**. Everyone votes for a course.
5. A GP is 4 races. After the last one the leaderboard shows who won, then everyone goes back to the room and the host can start a new GP.

To ban an item, the host presses it under **Which items** in the room. It only counts for that room; a new room starts with every item on.

If somebody drops out, a CPU drives their kart. Refreshing or reopening the link in the same tab gives it back. In a new tab they join as a new person. If the host leaves, the next person becomes host.

## Free plan limits

- The server falls asleep after 15 minutes with nobody on it. The next person to open the link waits about a minute.
- Rooms live in the server's memory. If Render restarts it, rooms and points are gone and you make a new room. This is rare, but the free plan allows it at any time.
- Hours and traffic are shared with everything else on your Render account. Check what you have used on the Billing page. If you run out with no card on file, Render pauses your free services until next month.

## Tests

```
npm run typecheck
npm test
```

`npm test` checks the rules: karts, items, perks, laps, CPUs finishing every course, rooms and points.

The online tests open real browser windows. Download the test browser once, then run them:

```
npx playwright install chromium
npm run test:online
```

To photograph every screen into `screenshots/`, run `npm run serve:test` in one window and `npm run shots` in another.

## If something goes wrong

- **`npm` is not recognized**: install Node.js, then open a new window.
- **The port is in use**: another copy is running. Close its window, or use the new address it prints.
- **Someone sees "The game was updated"**: they had the page open while you deployed. Refresh.
- **No sound**: browsers wait for a click or key press before playing sound.

## Where things are

| Folder | What is in it |
| --- | --- |
| `src/shared` | Driving, items, CPUs, courses. The browser and the server run the same code |
| `src/client` | Everything you see and hear |
| `src/server` | Rooms |
| `assets` | Pictures and `game-data.json`, which has the numbers for karts, items and courses |
| `tests` | Rules tests, online tests and the screenshot tool |
| `demo`, `reference` | The original demo and pictures. Not part of the game |

`DECISIONS.md` says why things are the way they are.
