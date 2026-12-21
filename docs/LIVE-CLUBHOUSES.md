# Live Clubhouses

A Community Board Leader can start one shared 100-patch flag. Everyone who joins that invitation sees the same venue, decorations, crest, activity and confirmed patches. Playing a board is optional.

## Try it together

1. Open **Lounge → Clubhouse → My clubhouse** on the Netlify playtest. On the local game server, use two browser profiles on the same computer. The static Pages build supports local copies only.
2. Choose **Club leader** to set up the venue, alias, crest and activity. Choose **Go live with your group → Start live clubhouse**. This starts with your current flag, even if you already have a few patches.
3. Copy the invitation and send it privately. On a second device open the link, check the leader, crest and short code, then choose **Follow & enter**. Use this invitation once on each new browser. Everyone can add to the flag. Only the browser that started the club can change the settings, open the next flag or close the club.
4. Try a patch from each device at the same time. Both should appear on the same flag. Each contributor earns the corresponding pin locally. One person can take more than one turn. The patch count measures turns.
5. Open **Choose a clubhouse** to switch leaders. **Live clubs** shows saved invitations. **Following** holds independent copies. Names and crests can repeat. The short code expands to distinguish similar entries. **Unfollow** removes that invitation from the current browser. It leaves the shared flag intact.
6. At 100 patches the leader can start a new flag with the same invitation. Download any finished flag you want to keep. Choose **Close live club → Close for everyone** to end the session early. Close the club before erasing game data.

**Pass the flag** and older links still create independent copies. A name, alias or copy can be duplicated by anyone. An old copy cannot prove a membership or grant access. Start a live club from your own design, then give existing followers the new invitation once. The service never merges old copies.

## Update behavior

- A new patch appears on confirmation. Only the selected, visible live club checks for changes. The next check starts about 1.5 seconds after a reply, slowing to five seconds after a quiet period. Connection time adds to these intervals. Tabs resume on return and retry with a backoff after service errors. The main board and local copies make no Clubhouse requests.
- If the server may have accepted a patch but the reply went missing, use **Check this patch**. The same turn ID retrieves the original receipt on the current or previous flag. Reopening the same tab usually retains a pending ID. Offline edits never silently replace a shared flag.
- An activity change clears an unfinished challenge. A new patch by someone else preserves a play already being memorized. Competing for the last opening awards one patch. A late turn cannot land on the new flag.
- Free activities, pins and practice boards remain independent. The group shares room state. Each browser keeps its own list, pins, locker, boards and last eight completed flag designs. A browser that misses several rounds can catch the latest flag and its immediate predecessor.

## Scope and privacy

This preview uses a seven-day access window from creation. The invitation is a guest credential. Anyone holding it can share it again, see the club and submit turns. The app removes it from the address bar, stores it in the participating browser and submits it only to the same site's Clubhouse service. A separate leader key stays in the creator's browser and is presented to that service for leader actions. A downloaded flag contains preset shapes only. Avoid including invitations, access keys, storage dumps, request bodies or screenshots of the copy box in issues or handoffs.

The service keeps preset settings, flag patterns, versions, a leader verifier and anonymous turn receipts. There is no follower directory, free text, nickname, board data, balance or wallet in a club record. Encrypted records in Netlify storage are separated by site origin. A rebuild at the same preview address can retain a room. A different preview or domain has a different collection. The loopback server uses memory and loses rooms on restart. Closing removes the active record. Expiry blocks access immediately. Physical removal of expired records happens on access and during bounded cleanup when new clubs open. During inactivity encrypted records may persist longer.

Before a longer-lived release, review recovery and transfer of leadership, individual revocation, moderation, cleanup guarantees, access across devices and hosting cost under real traffic. A shared invitation provides group access without identifying individual members. Clearing the original browser can lose leader access. This playtest has no automated messaging, subscriptions or paid features.

## Implementation and verification

- [Room service](../services/clubhouses.mjs) validates the activity and appends a turn using conditional writes. It retries conflicting versions, rejects mismatched rounds and preserves current patches during style changes.
- [Netlify handler](../netlify/functions/clubhouses.mjs) and [local server](../tools/local.mjs) use the same request handler. [Sync client](../public/play/live-club.mjs) and [Clubhouse view](../public/play/clubhouse.mjs) load when the player opens the room. The [menu](../public/play/clubhouse-nav.mjs) also serves the Lounge.
- Run `node --test tests/clubhouses-live.test.mjs` and `python tests/clubhouses_live_browser.py`. With Playwright browsers installed, use `ROOM_ENGINES=firefox,webkit` for a Firefox leader with WebKit followers. The browser suite uses isolated, disposable local profiles.
- See the [Clubhouse brief](CLUBHOUSE.md) and [design handoff](DESIGN-HANDOFF.md) for the rest of the practice experience.
