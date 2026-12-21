# Game restoration review

This guide maps the 32 areas identified in the earlier release comparison to the current game. The public review build is a free simulation. The local media library and operator console are excluded from both public hosting targets.

Legal review is required before any wider release. See the [open playtest decisions](PLAYTEST-REVIEW.md) for operator, contact, age, data handling and dispute questions.

For the current practice updates, start with the [design review tasks](docs/DESIGN-HANDOFF.md) and [Clubhouse guide](docs/CLUBHOUSE.md). The comparison below describes the original restoration and the current practice behavior.

## Art and identity

| Original area | Where to try it | Current behavior |
| --- | --- | --- |
| My NFTs | Locker → Studio | Collect gallery editions, favorite a marker, browse by category, view rarity and select a default. No token ownership is asserted. |
| NFT education | More → NFT guide | Learn the difference between a local collectible, an on-chain record and artwork rights. |
| Signatures and colors | Studio → Create | Choose from seven bundled font families or explicitly try one of twelve original device fonts. Adjust ink, preview and export. The game checks only a selected font. Use a pseudonym or a made-up signature. |
| Hand-drawn symbols | Studio → Drawing | Draw on the canvas, undo, change tools, preview and save to the local collection. |
| House artwork gallery | Studio → Gallery | Publicly reviewed originals and eight new helmets appear alongside foil and referee editions. Displayed editions sometimes share source art. The public build has 119 gallery entries. All 311 legacy catalog originals remain in the separate private collection. |
| AI art creator | Studio → Prompt art | Use the local illustration composer, compare draft treatments and copy a brief for an external art tool. No model endpoint is contacted. |
| Animated markers | Studio → Animated | Apply motion treatments or use a local video to make a short frame strip. Reduced-motion preferences are supported. |
| Marker palette and reuse | Game board → Square marker | Change all selections or equip one square. Markers have no effect on scoring. |
| Personal locker and upgrades | Locker | Five levels from Rookie to VIP Legendary. Earn customization through play. Shared showcases use only reviewed public IDs. |

## Boards and scoring

| Original area | Where to try it | Current behavior |
| --- | --- | --- |
| Team choice and personalization | Schedule → Choose home city | Choose a city or opt in to nearby suggestions. Only the selection is saved. The original four quick-play matchups remain available. |
| Weekly matchup selection | Schedule | The 2026 slate has 272 regular-season games. Unconfirmed kickoffs show a window. Playoff participants and scores are simulated. |
| Multi-game free play | Schedule → Quick pick | Pin a weekly three-game lineup, including a home city when available. My boards retains each active board and the last 12 other completed boards. Free replays have a separate slot. Zoom keeps digits visible and Fit returns to the full grid. |
| Tiered Quick Pick | Schedule → Compare tiers | Review casual, regular and high-roller options. Change tier on the draft keeps the picks, artwork and draw. A practice entry requires confirmation before credits are recorded. The wallet can recover a locked credit entry after an interrupted save. |
| Scoring variants | Game log | Inspect direct, reverse, plus five and reverse plus five. Ties split the last share across regulation Q4 and overtime. Quarter calls still compare four scoring intervals. Try an example gives four guided practice answers. |
| House and community rules | More → How to play | House boards use 95 or 97 seats and a full-pool guarantee. New 10-credit community boards require 98 with up to two House positions. Their winning period prizes fund a pool for occasional bonus payouts. Other community tiers retain 97 and their previous handling of unclaimed shares. Crowd seats are simulated. |
| Randomness proofs | More → Verify draw | Each new practice game draws digits at lock and one score per advance. Compare the SHA-256 opening fingerprint and replay the final receipt. The guide labels legacy draws. Device owners can replace local data. Shared rooms commit before picks and reveal after the final. |

## Competition and progression

| Original area | Where to try it | Current behavior |
| --- | --- | --- |
| Season Pass and Half Season Pass | More → Season pass | Join for free, select a starting week and simulate catch-up. Full season offers one seat and half season up to five. |
| Conference competition | Season pass → Standings | Five conferences with simulated participants. Inspect standings, a seat’s results and the top-21 trophy split. |
| Separate currencies and VIP | More → Rewards | Blue rewards participation, Orange rewards activities and Green rewards scoring. Practice VIP gives 1.5× Blue and expands credit-board picks. Referral bonuses use participation and hosting with no paid signup. |
| Player dashboards | Profile, My boards and Wallet | Track XP, daily goals, streaks, best scores, receipts and active boards. Each arcade has its own skill challenge. In Beat the crew, twelve opponents have different strategies. Direct hits decide the match. Correct predictions break a tie when the player makes a call. Profile tracks the record against each opponent. |

## Community

| Original area | Where to try it | Current behavior |
| --- | --- | --- |
| Host a board | Lounge → Host a board | Pick a matchup, nickname, room name, tier, color, crowd and cap. Admission is by private invitation. Choose a group of 2–20, a two-player friend match or a private group on the Daily matchup. Each player has a square reserved. The host reviews the ready lineup before locking. |
| Hosted lounges | Invite rooms | Rotate invitations, remove guests before kickoff, react, signal readiness and play together. The host can close a room and guests can leave. Standings count regulation and overtime separately. Tied players share a rank unless the host and guests opted into quarter calls. Correct calls break direct-hit ties in that format. Each active seat must answer or pass before the next period. The fourth call includes overtime. Verified finishes earn XP, season progress and house art picks on direct wins. |
| Host operations and discovery | Host dashboard | Practice calculator, fill settings, activity preferences, room totals, five coaching styles and preset announcements. The host confirms each announcement. The live feature runs on Netlify. The local server provides temporary rooms. GitHub Pages includes training, settings and the calculator. A public directory or automatic promotional messaging would expose private groups or send invitations without the player’s review. |
| In-game character assistants | Ask | Coach B, Coach 101, Coach Monaé, Ref Flags, OC Phil, Max Buzz, Dali Palette, Data Dave, Vicky Cash, Coach Right, Doc Patch and Trainer Reviva offer specialized, local guidance and handoffs. |

## Accounts and operations

| Original area | Where to try it | Current behavior |
| --- | --- | --- |
| Wallet identity | More → Practice wallet | Optional extension account preview shows only a shortened snapshot. It cannot sign in, check balances, transfer assets or establish ownership. |
| Paid boards and VIP pricing | Schedule → New boards | The eight original price points from 5 to 1,000 are practice credits. Refill free. VIP access is earned through a free pass. |
| Shared board storage | Invite rooms | The same-site function manages seats and resolves simultaneous selections with conditional writes. Solo profiles stay local. The preview has no production account migration. |
| Settlement and payouts | Practice breakdown and final room statement | Integer hundredths balance each pool. Room allowances and host shares are separate from the device wallet. Group members gain 5 credits per teammate up to 20, plus 10 more each if all react. View the final on each device. A receipt pays once per browser while local data remains. A full browser can retry the award. Invite-room draws earn Starter points for the current round and regular Green points, independent of the room tier and matchup. |
| God Mode and admin | Local server only | Nine diagnostic areas and isolated rehearsals. No remote administration, live account control or payment capability is published. |

## Presentation and support

| Original area | Where to try it | Current behavior |
| --- | --- | --- |
| Original game-day media | Game board and Locker | Illustrated stadium, team helmets and printed ticket layout with ink, violet, terracotta, cream and gold. Third-party marks and unverified videos stay outside the public release. |
| Landing page and feeds | More → Game day guide, Fantasy and Support | Launch directly into a playable board. Explore the schedule, local news and calendar downloads, external fantasy resources and a scoring lab. No targeted ads or email capture. |
| Support and testing pages | More → Support | Prepare requests, reports, feedback and business intake locally. The player must deliver a saved draft through a trusted channel. No server claims to have received it. |

## Release boundaries

- The previous transaction, wallet, minting and support paths included simulations or lacked a verified end-to-end service. The preview keeps the corresponding game decisions playable without moving money, sending messages, processing identity documents or representing a collectible as a token.
- The legacy free-board page disagreed with its grid on pick limits. Quick games start at three. The optional Quick Five has a five-pick cap and a late scoring push before halftime and the final whistle. Free weekly boards allow five and VIP weekly credit boards ten. The new format preserves the original digit shuffle. A host can lower the cap. Replaying a finished matchup cannot award duplicate entry or result credits.
- The old FAQ and policies disagreed about the intended age. The current notices describe an 18+ playtest and do not implement identity verification. Confirm the operator, a monitored contact, intended audience, retention and applicable terms before any broader release.
- Local collection ownership, practice balances and replay hashes are convenience features. No result is suitable for financial settlement. The in-game notices describe what each link shares and how to clear this device.
