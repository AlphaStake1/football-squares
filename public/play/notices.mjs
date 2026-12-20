// Playtest facts only. See PLAYTEST-REVIEW.md before a production release.
const pending = '<strong>To be confirmed before release</strong>';
const privacy = [
  ['Your browser',
    'This site uses browser storage for your nickname, boards, picks, scores, streaks, progress, practice credits, coaching preferences, artwork, favorite city and room access. Anyone using the same browser profile can access these saves. Another browser, device or site address has separate saves.',
    'Local progress has no fixed deletion date. If a board fails to save, the practice journal can keep one backup of its final result, picks and calls until the next credit settlement or local erasure. Saves can be replaced, cleared or lost. If storage is unavailable, some changes last only in this tab.'],
  ['Private rooms',
    'This site’s room service receives room settings, nicknames, public marker IDs, VIP status, picks, readiness and preset reactions. Members see one another’s activity. Keep personal details out of nicknames and room titles.',
    'In rooms with optional quarter calls, the service receives each sealed prediction or pass. Other players initially see only whether you responded. They see your choice when the quarter advances. Calls share the same encrypted room record and access limit.'],
  ['Links grant access',
    'An invitation carries a room key and an admission code after the # in the link. The game clears them from the address bar and sends them to this site’s room service. The browser can send this site’s origin as the referrer without the page path or invite link. Your browser saves a separate key for your seat.',
    'Anyone with a valid invitation can preview the room and join while seats are open. Share privately. Hosts can renew invitations and remove guests before kickoff. Members can save copies or screenshots.'],
  ['Room retention',
    'Access ends 24 hours after creation. A host can close the room earlier. A guest who leaves before kickoff gives up their seat. After kickoff, leaving removes the nickname and marker. The room keeps anonymous picks, sealed calls, VIP status and participation for scoring.',
    'To prevent a delayed request from reclaiming a seat, the room can keep up to 64 anonymous codes for departed guests. Renewing the invitation or starting the game clears these codes. The next departure at that limit renews the invitation automatically.',
    'On Netlify, room records are encrypted. The service removes expired records on access or during cleanup when another room opens. Encrypted records may remain longer during inactivity. The local practice server keeps rooms in memory. A restart or new deployment can end a room early.'],
  ['Live Clubhouses',
    'Anyone with your live invitation can see the preset room and add patches. The game removes the invitation from the address bar and sends its access details to this site’s Clubhouse service. This browser remembers clubs you follow and holds a separate leader key for clubs you start. Treat both the invitation and browser profile as private.',
    'The service receives preset art, alias, activity, challenge choices and an anonymous code for each turn. It saves the settings, current and previous flags, turn receipts and a leader check in an encrypted record. Your pins, board activity and follow list stay on this device. A pending patch may stay in this tab until confirmed.',
    'Live access lasts up to seven days. The leader can close the club earlier from the original browser. Expired records are removed on access or during cleanup when clubs open. Encrypted records can remain longer during inactivity. The local practice server forgets live clubs on restart. Unfollowing only removes your saved invitation.'],
  ['Artwork and coaching',
    'Marker studio processes drawings, signatures, images and short clips on your device. Saved prompt drafts stay in this browser. Apply font checks only the typeface you choose. Use a made-up signature. Locker links contain selected public artwork IDs and locker style. Custom designs stay local unless you share them yourself.',
    'Character guides use local rules and game state. The game does not send questions to an AI service. Anything you paste into another app follows that app’s policies.'],
  ['Challenges and copies',
    'Practice series keep your board selections, simulated attendance, draws and results on this device. Replacing a finished series only clears that matchup. You can erase all local game data below.',
    'Your saved club copies, last selection, pins and up to eight completed flags stay in this browser. A Pass the flag link shares one preset club name, leader alias, crest, public club code, venue, decorations, activity and patch pattern. Copies change independently. Your follow list stays private to this browser. Passing a flag grants no access to a private room.',
    'New challenge links share only your nickname, matchup, picks and any applicable pick limit. Each recipient plays an independent draw. These links contain no outcome seed. Older links may include a replay seed that reproduces the original draw. Sharing a completed legacy game also includes its replay seed.',
    'Recipients can read and forward links. Copying uses your clipboard. Downloads and copies can remain after you erase game data.'],
  ['Optional location and wallet',
    'If you request nearby teams and allow location access, the game uses coordinates on this device to suggest cities. It saves only the city you choose.',
    'The optional account preview requests a public Solana account from the browser wallet you select. It displays a shortened address in memory. The game does not save the address, share it with a room or request signatures. Hide account clears the preview. Manage permissions in your wallet and browser.'],
  ['Hosting',
    'Hosting providers such as Netlify or GitHub Pages may process IP addresses, browser information and other request data. Their logs and retention are separate from game saves. The game has no advertising trackers, third-party analytics scripts or mailing-list registration.'],
  ['Your controls',
    'Change your nickname in My profile or remove a design in Marker studio. Choose Erase game data to clear Football Squares saves for this site in this browser profile. Close your live clubs and board rooms first. Erasing local data cannot delete shared room records, live flags, hosting logs, downloaded files or other people’s copies.'],
  ['Questions and contacts',
    pending,
    'The operator and monitored support and privacy contacts are still unknown. No public contact address is listed for this playtest.',
    'Choose Support draft to open the help tool. Copying or downloading a draft sends nothing. If you need help, share a short anonymous note with your organizer through a trusted channel. Leave out personal details, room links and account information.'],
];
const terms = [
  ['Scope and eligibility',
    'This optional Football Squares playtest is for adults aged 18 or older where participation is permitted. You decide whether you meet that requirement. The game does not verify age or ask for your date of birth or ID. You can stop playing and erase your local saves at any time.'],
  ['Free play', 'There are no wagers, entry payments, deposits, withdrawals, token sales or cash prizes. Practice credits, points, badges, passes, player ranks, host allocations and collectibles have no cash value. You cannot exchange them, transfer them to another player or redeem them for money or goods. Free practice refills are available.'],
  ['Game rules',
    'Scores are simulated. Schedules may differ from later fixture changes. See the in-game rules for scoring patterns, pass benefits and room bonuses. In a room with quarter calls, every active player must predict or pass before the host can play. Choices are revealed when the quarter advances. Correct calls break ties on direct hits without changing practice credits.',
    'Fresh solo games use separate randomness when picks lock and for each scoring period. New challenge links start an independent draw. Older links may replay a saved draw. Local saves can be edited. A replay check cannot certify a competition or an official result.'],
  ['Community conduct', 'Use a non-identifying nickname. Share a room link privately with people who want to join. Do not harass others, impersonate anyone, collect personal information, automate entries, interfere with a service or use the game for paid contests. Hosts may manage participation and close rooms. Leave any room you do not wish to participate in.'],
  ['Creators and collectibles', 'Use only artwork you created or have permission to use. The game processes it for local play. It does not mint tokens or verify ownership or scarcity. A marker, locker entry or download is no proof of rights to another person’s work.'],
  ['Assistants and third parties', 'The character guides use scripted, context-aware responses. Double-check gameplay advice against the rules. Nothing here is investment, financial, tax or legal advice. External websites, browser extensions and providers are independent. No league, team, player or fantasy platform sponsors or endorses this game.'],
  ['Disclaimers', 'This is a work in progress. Scores, fixtures, availability, storage and access can change or fail. A browser reset, server restart, new preview or expired invitation can cause data loss. Keep your own copy of artwork you want to retain. Results are for friendly practice only.'],
  ['Changes and help',
    pending,
    'The production launch checklist still needs a confirmed operator, monitored support and privacy contacts, governing law and a dispute process. These playtest rules leave those questions open.',
    'Check the date and in-game instructions before starting a new board. See Privacy notice for data controls. Support draft helps you prepare a note for your organizer. It does not submit a report.'],
];
export function notice(view) {
  const p=view==='privacy';
  return `<section class="guide-page notice-page">
    <span class="eyebrow">Adult playtest · Updated December ${p?'20':'14'}, 2026</span>
    <h1>${p?'Privacy notice':'Terms of play'}</h1>
    <p class="lede">${p?'Solo play works in your browser. Private rooms and live clubs share limited game data with people who have the invitation.':'Play for free, keep the competition friendly and use credits only inside this simulation.'}</p>
    <div class="note-body surface">${(p?privacy:terms).map(([h,...paragraphs],i)=>`<section><h2>${i+1}. ${h}</h2>${paragraphs.map(text=>`<p>${text}</p>`).join('')}</section>`).join('')}</div>
    ${p?`<section class="surface panel"><h2>Data on this device</h2>
      <p>Choose Save a summary to download aggregate scores, progress, points, VIP status and the practice balance. The summary excludes artwork, nicknames, account information, links and room access.</p>
      <p><strong>Before erasing,</strong> use Close room for rooms you host or Leave room as a guest. Use Close live club for any club you started. Erasing removes your access keys. Save any artwork separately and close other game tabs first.</p>
      <div class="guide-actions"><button class="secondary" data-guide="export">Save a summary</button><button class="secondary erase" data-guide="erase">Erase game data</button></div>
      <p data-privacy-status role="status"></p></section>`:''}
    <div class="guide-actions"><button class="primary" data-go="board">Back to game</button>
      <button class="secondary" data-go="${p?'terms':'privacy'}">${p?'Terms of play':'Privacy notice'}</button>
      <button class="secondary" data-go="support">Support draft</button></div></section>`;
}
