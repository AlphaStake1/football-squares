# Football Squares playtest review

The [Privacy notice and Terms of play](public/play/notices.mjs) describe the free adult playtest. The privacy notice has 11 sections and was updated December 20, 2026. The terms have eight sections and were updated December 14, 2026. They do not establish production policies or certify a competition.

## To be confirmed before release

| Open decision | What a reviewer should confirm |
| --- | --- |
| Operator | Who runs the game and who is responsible for player requests |
| Support and privacy contacts | Which channels are monitored, who handles requests and how a player can reach them |
| Governing law and dispute process | Which rules apply and how players can raise and resolve disputes |
| Intended audience | Whether self-selection for adults aged 18 or older is appropriate for the planned release. The playtest does not request birth dates or IDs or verify age. |
| Data retention and deletion | How long hosting records and expired room data can remain, who checks cleanup, and how to handle deletion requests beyond browser storage |

Keep unconfirmed contacts out of the game. The support tool prepares a draft only. Check the final wording and operating arrangements with the responsible reviewer before a production launch.

## Check the combined build

The notices describe the version with independent challenge draws, fresh solo draws and optional room calls. Verify these behaviors together before publishing the notices. Text checks alone cannot establish how a particular deployment works.

- [ ] Create a new challenge. Decode its link and confirm it shares only the nickname, matchup, picks and any applicable pick limit. Each recipient starts an independent draw. Check that an older link with a replay seed is identified as a replay.
- [ ] Start a fresh solo board. Check that the game draws separately at lock and each scoring period. A replay check cannot establish who played or certify a competition.
- [ ] Use two test browsers in a room with calls enabled. Choose a prediction and a pass. Confirm that the other player sees participation only until the quarter advances, then sees each choice. Check the encrypted room record and test leaving before and after kickoff. Include stale requests and the invitation renewal at the departure limit.
- [ ] Check that room access ends 24 hours after creation or earlier when closed. Inspect cleanup separately. Encrypted records can remain after expiry when the service is idle.
- [ ] Start a live Clubhouse with no invite rooms. Check the leader warning in **Erase game data**, cancel, then use **Manage my live club** to close it. Check guest access after closure and separately at seven-day expiry.
- [ ] Open **Privacy notice** and use **Save a summary**. Check that the download excludes nicknames, artwork, account information, links and room keys. Confirm that erasing also clears any emergency final in the practice journal. Try **Erase game data** with an active room and cancel. Close or leave the room before clearing a disposable browser profile’s game data. Confirm unrelated site data remains.
- [ ] Open **Support draft**. Confirm that preparing, copying or saving a draft submits nothing. Check the links between both notices, support and the board on mobile and desktop.

Run `node --test tests/notices.test.mjs` for the notice wording, routes and erase confirmation. Use the room, game, sharing and browser tests for the behavior checks above.
