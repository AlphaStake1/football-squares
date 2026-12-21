# Football Squares design handoff

**20 December 2026 · Public practice draft · Based on main at `104f18f`.** The most important visit is short. Someone opens the board, chooses a few positions, confirms, leaves and later checks the result. Someone else may visit every week for art and friends without ever picking a square. Both visits should feel complete.

For the current visual review, read the [sports icon and badge assignments for Gemini, Claude and Grok](SPORTS-INSIGNIA.md) and [live Clubhouse flow](LIVE-CLUBHOUSES.md).

Read the [game guide](../README.md), [feature map](../RESTORATION.md), [Clubhouse brief](CLUBHOUSE.md) and [playtest review](../PLAYTEST-REVIEW.md). The playable client is the browser application in `public/play`. The older framework notes in the root Claude guide describe the surrounding Next.js site. Start with the game modules below for changes to playing screens.

## What is here

| Area | Working behavior in this branch | Limits of the demonstration |
| --- | --- | --- |
| Board | Quick Three, optional Quick Five, schedule, group play, hover-only position IDs, direct scoring, overtime and saved boards | Simulated football and free credits. Quick modes have their own pick limits. |
| My boards | Saved single-player games show position IDs, revealed home / away pairs and period hits. Group sessions keep their existing roster. | This view reads one site's browser storage. A different device or host starts separately. |
| Practice series | Multiple boards can follow one matchup. Each completed lineup gets a fresh draw and the same football scores. Choose Standard or VIP, lower a host limit and rehearse attendance and cutoff. | Four example matchups, one current series per matchup. Sample amounts never debit the ordinary practice balance. Opening another board is manual. |
| Invite rooms | A fully confirmed player sellout locks automatically. Otherwise the host declares the cutoff. The service assigns remaining seats before drawing. | One board per room. Requires the loopback server or a room-enabled preview. The room lifetime and the host's cutoff action are separate. |
| Clubhouse | Multi-leader dropdown, six selectable crests, a 100-patch flag, free challenges, pins, a leader editor and an event kit. | A live invitation opens one shared room for seven days on Netlify or the local server. Saved copies stay independent. Pins and follow lists stay local. |
| Characters | Twelve original borderless portraits lead the coach galleries. OC Phil has clear frames, a lean build and no hat. Older prints remain available. | Art, progress and unlocks have no cash value. Advice runs locally. |

## Experience decisions to preserve

- Leave the direct route to the board open. Keep the six primary destinations in their current order. Put more activities in Lounge, Locker and More. Avoid compulsory tours, popups and extra sign-up screens.
- A player may follow multiple Community Board Leaders. Keep the crest, club name, leader alias and short code together wherever a player chooses a club. Duplicate display names are valid. Use the full club identifier for stored copies. A visual mark never grants authority.
- Treat 01–100 as **positions**. A fine pointer reveals only the hovered ID as a faint watermark. A keyboard or touch player can check IDs in the selection list. Keep accessible square names and arrow navigation.
- Treat the ten top digits and ten left digits as **score axes**. Top is home and left is away. Each is a permutation of 0–9. Display neither during selection. Never show an open square after revealing the axes.
- Count confirmed picks per board. Standard allows five and VIP ten, subject to a smaller host limit. Keep the matchup total visible as information. Quick Three and Quick Five are separate short games.
- Sellout means 100 confirmed player positions. Drafts and projected crowd totals do not qualify. A sold board can open another before the common cutoff. Players may choose the same position ID on two different boards. Each board has its own draw even when the football score is shared.
- Keep practice, simulated attendance and actual participants distinguishable in copy. A replay check helps a player compare the recorded example. It cannot certify the operator, ownership or an outside score source.
- Use warm paper, ink, violet, sky blue and sparing gold on the public board. Preserve the dark illustrated venue inside Clubhouse. Avoid lime green, gold-tinted open squares, brand imitations and decorative metrics with no data source.

## Ten-credit community example

These rules apply to **new ten-credit community boards** and the local practice series. Legacy rooms retain their saved terms. Other tiers keep their existing rules.

| Confirmed positions at cutoff | House positions | Total pool | Period prizes | Host | House left after coverage |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 97 or fewer | 0 | 0 | 0 | 0 | 0 |
| 98 | 2 | 1,000 | 950 | 30 | 0 |
| 99 | 1 | 1,000 | 950 | 30 | 10 |
| 100 | 0 | 1,000 | 950 | 30 | 20 |

At 98, the two vacant positions use the entire 20-credit House allocation. The host's 30 stays separate. **Each House hit contributes its entire period prize to a pool for occasional bonus payouts.** This includes repeated hits and overtime. No share goes to the board’s players or simulated crowd, the host, or the House to offset coverage. The playtest records each contribution on the receipt. The hosting record totals verified finals viewed as host in that browser. Local practice series use separate sample credits. The figures above omit costs and separate participation bonuses.

In a series, use **Cancel at cutoff** below 98. Only that board cancels. A players-only invite room below the threshold refuses to start. Its host may continue collecting picks or close the room. When simulation is enabled, the service clearly labels its crowd seats. Only confirmed human sellouts trigger early automatic locking. The server fixes the seating seed at room creation, generates the axes at lock and generates each quarter on advance. The final receipt checks both fingerprints and the scoring replay.

## Five review tasks

Run `node tools/local.mjs` from the repository root with Node 22 or later. These links use the default loopback address. Test in a fresh browser profile to leave existing saves alone.

1. [Pick without distractions](http://localhost:3000/play/#board). Check hover on 01 and 100. Use arrow keys, Space, and touch. Lock choices and check the intersection of each score's last digits. Leave and resume from [My boards](http://localhost:3000/play/#active).
2. [Run two boards](http://localhost:3000/play/#series). Confirm five, add a simulated crowd to 100 and open board two. Select VIP, set the host limit to three and confirm three. Stop at 98. Reload and check that only board one has digits. Cover at cutoff, play all four quarters, then return to My boards. Expect eight confirmed positions, two sets of pairs, one game score and two practice receipts.
3. [Check cancellation](http://localhost:3000/play/#series). Pick another matchup, confirm one and fill to 97. Cancel at cutoff. No axes should appear. Return to the first game and verify its results remain intact.
4. [Make something without entering a board](http://localhost:3000/play/#clubhouse). Add a patch, find the pin in Locker and return. As a club leader, choose a venue, add a trophy, switch to Route Recall and copy the event kit. Open the link in a fresh profile. Finish a turn and confirm the original club stays unchanged. Then [open a live club](LIVE-CLUBHOUSES.md) and use its new invitation in both profiles. Confirm that the same flag updates.
5. [Switch clubhouses](http://localhost:3000/play/#lounge). Follow Northstar and Bluebird in the sample list. Change clubs, confirm the flags differ, refresh the page, and unfollow just one leader. Check the picker using only the keyboard. Compare clubs with matching aliases and crests. See the [follow and copy rules](CLUBHOUSE.md#choose-a-leader).
6. [Host a room](http://localhost:3000/play/#host). Join from a separate profile. Compare players-only and simulated attendance. Watch the invite close at lock. If quarter calls are on, both players must call or pass. Check the final statement in both profiles before closing.

## Where to edit

| Concern | Files |
| --- | --- |
| Routes, shared controls and navigation | [game.mjs](../public/play/game.mjs), [guide.mjs](../public/play/guide.mjs), [index.html](../public/play/index.html) |
| Position labels, axes, scoring, replay | [board.mjs](../public/play/board.mjs), [engine.mjs](../public/play/engine.mjs), [scoring.mjs](../public/play/scoring.mjs), [proof.mjs](../public/play/proof.mjs) |
| Practice series | [series.mjs](../public/play/series.mjs), [series-view.mjs](../public/play/series-view.mjs), [series.css](../public/play/series.css) |
| Community and pool | [pool.mjs](../public/play/pool.mjs), [rooms.mjs](../services/rooms.mjs), [community.mjs](../public/play/community.mjs), [community-views.mjs](../public/play/community-views.mjs) |
| Live invitation, leader controls and shared flag | [Browser sync](../public/play/live-club.mjs), [room service](../services/clubhouses.mjs), [club selector](../public/play/clubhouse-nav.mjs) |
| Venue, activity, stored progress, flag drawing | [clubhouse.mjs](../public/play/clubhouse.mjs), [clubhouse-state.mjs](../public/play/clubhouse-state.mjs), [clubhouse-art.mjs](../public/play/clubhouse-art.mjs), [clubhouse.css](../public/play/clubhouse.css) |
| Coaches and locker | [coach-prints.mjs](../public/play/coach-prints.mjs), [coach-playbook.mjs](../public/play/coach-playbook.mjs), [studio-locker.mjs](../public/play/studio-locker.mjs) |
| Art review and publication | [asset hashes](../tools/reviewed-art.json), [release check](../tools/verify-release.mjs), [game workflow](../.github/workflows/game.yml) |

## Open design questions

| Question | What to compare before deciding |
| --- | --- |
| Where should returning players land? | Resume the last board versus My boards. Measure time to find one specific player's last two results. |
| What should happen when attendance is just short? | Compare the clarity of cancel, extend and close wording. Preserve the agreed threshold and hidden digits. |
| How many boards should open? | Compare manual opening and suggested opening with a cutoff buffer. Show who controls it, how to avoid fragmenting attendance and what happens to an unfinished last board. |
| How should a follow work across devices? | Decide whether saved club copies can later become synchronized memberships. Explore leader verification, club transfers, private follows, per-club announcements, mute controls and blocking. |
| What does a live flag need for a full season? | Evaluate renewal, guest moderation, deletion, accessibility and the return visit. |
| What should a leader keep across seasons? | Prototype a permanent room and optional seasonal services. Keep the free visit complete. See the [Clubhouse brief](CLUBHOUSE.md). |

## Suggested parallel design reviews

**Board and accessibility review.** Sketch the fastest path from an invitation to a saved receipt. Show a novice on a 390 px phone, a returning player on desktop and a keyboard-only player. Include pending, sold out, covered, cancelled, overtime and interrupted states. Start with the saved-board list and series view.

**Clubhouse and illustration review.** Sketch an inviting first visit with no square selection. Show the same room empty, halfway through a flag and at the final patch. Use actual portraits and room art. Show what changes on a phone, a laptop and a display across a room. Preserve the space reserved for the flag and the coach.

Each reviewer should identify the file or screen, the observed issue, one preferred change, an alternative and an acceptance check. Label suggestions as proposals until reviewed. Agree on ownership before editing shared routing, CSS or test files. Preserve the existing characters and features. Explain any proposed removal first.

## Checks before sharing

Run `node tools/verify-release.mjs`, `node --test tests/*.test.mjs` and the [browser suite](../.github/workflows/game.yml). Include `python tests/series_browser.py`, `python tests/clubhouse_browser.py` and `python tests/clubhouses_live_browser.py`. The [README](../README.md) covers installation and the static build. Check 320, 390, 768 and 1300 px, keyboard focus, hover-only labels, storage denial, refresh, stale tabs and a return visit. Use synthetic examples. Do not publish access links, browser saves, personal names, unreviewed artwork or third-party video. Leave release decisions to the owner. All play remains free.
