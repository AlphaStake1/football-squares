# Football Squares

[Play Football Squares](https://alphastake1.github.io/football-squares/) in a desktop or mobile browser. All four matchups are simulated. Play is free, with no wallet, cash entry or payout.

## Game day

1. Pick a matchup and claim one to three numbered tiles, or use Quick pick. Tap a selected tile again to remove it. Keyboard players can move with the arrow keys, Home and End, then select with Space or Enter.
2. Lock your picks to shuffle the digits along the top and left edges of the board. The tile number stays the same.
3. Play four quarters, one at a time or automatically. If the score is 17–13, the winning tile sits at home column 7 and away row 3. The final score includes overtime when needed. Select any quarter in the game log to inspect its score and winner.
4. Earn 25 XP per new board, 40 per winning square each quarter and 10 per correct quarter call. A call compares points scored in that quarter alone. Replays award no extra board XP.

## Play together

- **Game night** gives two to four people their own picks on one device. Take turns, then follow the standings. The first seat earns profile progress.
- **Sports lounge** includes a daily matchup, goals, a game history and pass-and-play rematches. Daily goals refresh at midnight UTC.
- **Challenge links** carry the matchup, simulation seed, nickname and picks in the URL fragment. Share with people you trust. A friend can make their own picks, play the same game and compare hits. Each browser tracks its own result. There's no account, chat server or synchronized leaderboard.
- **Arcade** offers Field Goal and Route Rush. Aim a kick against the wind or repeat a growing sequence using taps or arrow keys.

Your browser stores your current board, XP, achievements, streaks and personal bests locally. Clearing site data erases them. With storage disabled, progress lasts only for the current session. Results are for friendly play and can be reproduced from a seed.

## Development

The public game is a standalone HTML, CSS and JavaScript app with no runtime packages or external services. Run these commands from the repository root.

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory public/play
```

Open [the local game](http://127.0.0.1:8000/). For tests, use Node 22 or later and Python 3.11 or later with Playwright installed in an isolated environment.

```sh
node --test tests/*.test.mjs
python -m pip install playwright==1.55.0
python -m playwright install --only-shell chromium
python tests/browser.py
```

The browser suite starts its own loopback server. To use an existing Chromium executable, set CHROMIUM_PATH. Pull requests run both test suites. The workflow deploys only public/play from main to GitHub Pages after checks pass. The separate Next.js shell embeds the game and retains the legacy guides. It is outside the Pages artifact.

## Credits

Barlow and Barlow Condensed by the Barlow Project Authors are bundled under the [SIL Open Font License](public/play/OFL.txt).

Copyright 2025 Alpha Stake LLC. The project is licensed under Apache-2.0.
