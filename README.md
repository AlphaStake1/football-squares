# Football Squares

Pick a square, reveal the digits, and follow four quarters of simulated football. A tied fourth quarter has a regulation winner and an overtime winner. All play is free. Credits and artwork have no cash value.

[Public game on GitHub Pages](https://alphastake1.github.io/football-squares/) · [Game features and release boundaries](RESTORATION.md)

## Start a design review

[Live Clubhouses](docs/LIVE-CLUBHOUSES.md) · [Practice design handoff](docs/DESIGN-HANDOFF.md) · [Clubhouse and Community Board Leader ideas](docs/CLUBHOUSE.md)

On this branch, run the local game and try [My Squares](http://localhost:3000/play/#series) to rehearse multiple boards for one game. Or visit [Clubhouse](http://localhost:3000/play/#clubhouse) to contribute to a club flag, collect original pins and design a watch party without picking a square. These are free practice features. The Pages link above tracks the published release.

## Try the restoration

Run `node tools/local.mjs` with Node 22 or later and open [the game](http://localhost:3000/play/). No account, wallet, or package installation is required. [God Mode](http://localhost:3000/god-mode/) is a separate local dashboard for this device. Use the Netlify preview attached to the pull request to play invite-only games across devices. A preview can change independently of the public game.

1. **Play a board.** The grid starts blank. Hover over one square to see its number (01–100). Tap or click to select it. Check the numbers in **Your picks** on any device. Quick play starts at three picks. Choose **5 picks** for Quick Five. Both teams get a stronger scoring chance late in Q2 and Q4. To switch back, remove extra picks first. Find weekly games in Schedule. A scheduled board allows five picks, or ten with a free VIP pass on a credit board. Tap a pick again to release it. Keyboard players can use arrows, Home, End, Space and Enter. Zoom enlarges the squares and keeps the axis digits visible. Fit restores the full grid. Use Change tier on a weekly draft to keep your picks when switching credit levels.
2. **Read the result.** Lock to reveal a shuffled digit on each row and column. At 17–13, follow home 7 across the top and away 3 down the side. Their intersection wins. Open the game log for reverse and plus-five scoring, or Verify draw for the replay data. Try an example walks you through all four scoring patterns. Replays have a separate slot so you can still inspect the first result.
3. **Build a locker.** Create a marker in Studio. Use your own art, choose from the collection or try a made-up signature. The pick panel can assign a different marker to each square. Original contributions stay in your browser.
4. **Play with others.** Choose Game night for 2–4 people on one device, Challenge to compare two sets of picks on a fresh draw, or Lounge → Host a board for a private room with up to 20 participants. Each player picks at least one square and marks Ready. At 100 confirmed player positions the board locks automatically. Otherwise the host declares the cutoff and locks an eligible lineup. The host plays the quarters. Each verified finish earns XP and season progress. For exactly two players, choose **Host one friend** in the Lounge. **Host Private Daily** uses the daily matchup on a separate room draw. A host can turn on quarter calls before creating a room. If enabled, every active player seals a home, away, tie or pass response. Players see the choices after each quarter. Correct calls break ties on direct hits. Calls do not affect practice credits. Everyone can earn extra practice credits by reacting before the final. Open the final on each device before the host closes the room.
5. **Keep playing.** Try Field Goal, Route Rush and Score Snap in the Arcade. Season passes simulate a conference with standings, catch-up games and trophy points. Choose More → Beat the crew to play against one of twelve guides. Direct hits decide the match. Quarter predictions break ties if you make at least one call. Ask opens the illustrated coaching staff. All advice is generated locally from game rules.

6. **Try multiple boards.** Under **More → My boards**, select **Try multiple boards**. Pick and confirm a Standard or VIP seat, sell out the first board, and open another. Try the 97, 98, 99 and 100 attendance options. At 10 credits on new community boards, the House covers at most two squares from its 20-credit share. Each winning House square contributes its full period prize to a pool for occasional bonus payouts. In the local series, fewer than 98 cancels only that board at cutoff. My boards shows saved IDs, digit pairs, period hits and final results. The series uses sample credits separate from the ordinary practice balance.
7. **Join without a board.** From **Lounge → Choose a clubhouse**, follow several leaders and switch by crest, name and short code. Visit your own club or choose a sample leader. Choose a patch to get a matching pin. Club leaders can change venue, decorate and select a challenge. Choose **Go live with your group** on Netlify or the local game server. Share the invitation with each follower. Confirmed contributions join one flag across browsers. **Pass the flag** still creates independent copies. Invite rooms remain a separate way to play boards together.

## What a draw means

A new practice board stores its public ID and choices while you pick. Locking draws the row and column digits. Each press of Play draws that quarter independently, so you can make a call without a later score already sitting in the save. The scheduled crowd estimate uses a separate calculation. Each new season pass generates its own game results as you advance. The shared playoff bracket sets the matchups only.

New challenge links include the nickname, matchup, picks and any weekly pick limit. The recipient compares both sets of picks on their device. A weekly invitation has a separate free slot and leaves a weekly credit entry intact. The daily card shares a matchup, with an independent draw on each device. A saved rematch repeats a finished draw for practice. Boards and links marked **Legacy** retain the original predictable simulation.

Keep the opening fingerprint from **Verify draw** to compare against the downloaded final receipt. The check replays the axes and all scoring periods. Local practice can be edited by the device owner. A new invite room publishes a fingerprint of the crowd seed and matchup before anyone picks. Once every position is assigned, it draws the score digits and publishes an additional fingerprint. Each quarter is drawn on advance. At the final the device checks the fingerprints and replays the game. Older rooms keep their original replay format. The local season standings are a simulation against computer players.

## Data and privacy

The playtest is for adults 18 and older. Review **More → Privacy notice** and **Terms of play**. Browser storage holds boards, practice series, credits, membership, achievements, marker artwork, followed clubs and their flags, the last club visited, Clubhouse pins, up to eight completed flags, settings and room access. Devices and site addresses have independent saves. Use the privacy controls to save an aggregate progress summary or erase the local game. Export personal artwork separately first.

A private invitation grants access to the room. Send it only to people you trust. The host confirms the lineup before kickoff. When quarter calls are enabled, a disconnected player must return to answer or leave before the next quarter. If they cannot return, the host can close the room and start over. Close or leave the room before erasing its key. Access expires 24 hours after creation and can end earlier if a host closes it, the local server restarts or the preview changes. The Netlify function stores encrypted records in a deploy-specific store. Expired records are removed on access or opportunistically when new rooms open. Inactive ciphertext can persist longer. No transfers, transactions, token minting, email delivery or remote AI service are enabled.

Live Clubhouses use separate seven-day invitations and encrypted storage scoped to this site's origin. Anyone with the link can participate. Close a live club in the original browser before clearing site data. Followers can leave without deleting the shared flag. See the [access and retention notes](docs/LIVE-CLUBHOUSES.md).

## Development and verification

The game in `public/play` uses browser modules. The loopback server uses the same room rules as the Netlify function, with temporary in-memory storage. Use a different browser profile or private window to try a second player.

```sh
node tools/verify-release.mjs
node --test tests/*.test.mjs
python -m pip install playwright==1.55.0
python -m playwright install --only-shell chromium
python tests/browser.py
python tests/restoration_browser.py
python tests/community.browser.py
python tests/series_browser.py
python tests/clubhouse_browser.py
python tests/clubhouses_live_browser.py
```

The complete browser suite is listed in [the game workflow](.github/workflows/game.yml). Each file starts an isolated test server or intercepts its own local test requests. Set `CHROMIUM_PATH` for an existing Chromium executable. The restoration test also accepts a trusted `GAME_BASE` ending in `/play/`. To test rooms across browsers, set `ROOM_ENGINES=firefox,webkit` for `tests/community.browser.py` with the matching Playwright browsers installed. Reverse the two names to switch host and guest roles.

```sh
npm ci --ignore-scripts
npm run build
```

The static Next.js export preserves older navigation links. The release check validates the public artwork hashes and excludes historic unused media from the generated export. Review rights and branding before adding any new public image to `tools/reviewed-art.json`. Netlify runs the room function. GitHub Pages serves only `public/play` and supports single-device games, challenge links and local host training. It cannot create live rooms. Publishing Pages requires a manual run on `main` after checks pass.

## Credits

Barlow and Barlow Condensed are provided under the [SIL Open Font License](public/play/OFL.txt). Signature typefaces have [individual license files](public/play/fonts). The [2026 schedule source notes](public/play/season-slate.mjs) document the public fixture data. Team names are represented by cities. No league, team, athlete or fantasy platform endorses this game.

Copyright 2025 Alpha Stake LLC. The project is licensed under Apache-2.0. Third-party fonts retain their own licenses.

## Release controls

The game workflow tests every pull request, including reviews based on a feature branch, and pushes to main. Neither event uploads a Pages artifact or publishes one. After this workflow is on the default branch, a maintainer can explicitly choose main and the **Publish the tested main commit to GitHub Pages** option in a manual run. The default is checks only. A successful test job is required.

This change cannot pause production publishing in the hosting provider’s dashboard. Confirm the production branch and stop automatic production publishing there before merging a preview-only release. Leave builds enabled so deploy previews can still run. The existing default branch keeps its previous behavior until the workflow change reaches it.
