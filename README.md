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

It runs on Cloudflare's free plan, so you need a free Cloudflare account.

```
npx wrangler login
npm run deploy
```

- The first command opens your browser. Log in and press Allow.
- The first time you deploy, Cloudflare may ask you to pick a `workers.dev` name. Pick anything.
- When it finishes it prints the game's address, like `https://flush-hour-gp.YOURNAME.workers.dev`. A new `workers.dev` name can take a few minutes to start working.

To put up a new version later, run `npm run deploy` again. Do it between races: a deploy ends any race that is running.

`npm run deploy:check` does everything except the upload, and needs no account.

## Share a room

1. Open the game, type your name and press **Create room**.
2. Press **Copy link** and paste it in Discord. It shows a picture and the room code.
3. Everyone opens the link, types a name and presses **Join room**.
4. The host picks the settings and presses **Start**. Everyone votes for a course.

If somebody drops out, a CPU drives their kart. Refreshing or reopening the link in the same tab gives it back. In a new tab they join as a new person. If the host leaves, the next person becomes host.

## Free plan limits

The free plan has daily limits on requests and on how long rooms are running. A room goes to sleep when nobody is racing, so the lobby costs almost nothing. One evening with one room should fit easily. If you ever reach a limit, rooms stop working until the next day (midnight UTC). You aren't charged.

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
