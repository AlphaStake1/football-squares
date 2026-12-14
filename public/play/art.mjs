const paths = {
 schedule:'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4M8 14h2m3 0h2m-7 3h2',
 season:'M12 2 5 4v9q1 6 7 9 6-3 7-9V4zM8 10h8M12 6v8',
 locker:'M4 3h16v18H4zM12 3v18M7 6h2m6 0h2M7 9h2m6 0h2M9 13v2m6-2v2',
 studio:'M3 21q5 0 7-4l-3-3q-4 2-4 7ZM8 14l10-11a2 2 0 0 1 3 3L10 17',
 more:'M5 12h.1m6.9 0h.1M19 12h.1M6 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0m7 0a1 1 0 1 1-2 0 1 1 0 1 1 2 0m7 0a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
 wallet:'M4 7V5l13-2v4M3 7h18v14H3zM21 12h-6v4h6',
 info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6M12 7h.1',
 plus:'M12 5v14M5 12h14',
 swap:'M3 7h17l-4-4M21 17H4l4 4',
 arrow:'M9 5l7 7-7 7',
 flag:'M5 21V3q4-2 7 0t7 0v10q-4 2-7 0t-7 0',
 verify:'M12 2 3 6v5q0 7 9 11 9-4 9-11V6z M8 12l3 3 5-6',
 gear:'M12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M5 19l3-3M16 8l3-3M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
 board:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 lounge:'M3 13a3 3 0 0 1 4-2V7a3 3 0 0 1 3-3h4a3 3 0 0 1 3 3v4a3 3 0 0 1 4 2v5H3z M7 11v3h10v-3M6 18v2m12-2v2',
 arcade:'M7 6h10c3 0 4 5 5 11a2 2 0 0 1-3 2l-4-4H9l-4 4a2 2 0 0 1-3-2C3 11 4 6 7 6z M6 11h4M8 9v4m7-2h.1m2-2h.1',
 sound:'M3 9h4l5-4v14l-5-4H3z M16 8q4 4 0 8m3-11q7 7 0 14',
 mute:'M3 9h4l5-4v14l-5-4H3z M16 10l5 5m0-5-5 5',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 4 3q-1 0-1 2m0 3h.1',
 shuffle:'M3 6h2c6 0 8 12 14 12h2m-3-3 3 3-3 3M3 18h2q3 0 5-4m4-5q2-3 5-3h2m-3-3 3 3-3 3',
 lock:'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
 up:'M5 15l7-7 7 7',down:'M5 9l7 7 7-7',close:'M6 6l12 12M6 18 18 6',
 check:'M4 12l5 5L20 6',next:'M4 12h16m-6-6 6 6-6 6',
 share:'M18 8a3 3 0 1 0 0-6 3 3 0 1 0 0 6zm0 14a3 3 0 1 0 0-6 3 3 0 1 0 0 6zM6 15a3 3 0 1 0 0-6 3 3 0 1 0 0 6zm3-4 6-4m-6 6 6 4',
 bolt:'M13 2 4 14h7l-1 8 10-13h-8z',
 cup:'M7 3h10v6a5 5 0 0 1-10 0zM7 5H3v2q0 5 5 5m9-7h4v2q0 5-5 5m-4 2v6m-4 1h8',
 user:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21a8 7 0 0 1 16 0'
}
export const icon = (name,size=18) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`
const crests = [
 'M45 7 17 43h18L23 72l42-43H45L58 7z',
 'M9 17 58 24 73 39 55 37 31 62l7-18-19-6 20-2-24-9 34 3z',
 'M11 20 31 28 40 11 49 28 69 20 63 54 17 54zM20 59h40v5H20z',
 'M6 22 28 30 40 23 52 30 74 22 60 45 53 40 52 55 40 67 28 55 27 40 20 45z',
 'M40 8 50 30 73 31 55 47 61 70 40 57 19 70 25 47 7 31 30 30z',
 'M12 59 33 15 43 38 52 23 72 59 51 46 42 56 33 42z',
 'M9 28Q30 2 66 24L57 28Q42 19 37 36Q53 27 70 43Q48 35 38 63L20 56Q11 35 37 21Z',
 'M10 20 37 27 40 13 43 27 70 20 63 34 49 42 56 52 40 69 24 52 31 42 17 34z'
]
export function crest(team) {
  const motif = crests[team.id]
    ? `<path d="${crests[team.id]}" transform="translate(6 10) scale(.86)" fill="#fff8e9" stroke="#212040" stroke-width="2.7" stroke-linejoin="round"/>`
    : `<text x="42" y="53" text-anchor="middle" font-size="29" fill="#fff" font-family="Condensed" font-weight="bold">${team.abbr}</text>`
  return `<svg class="crest" aria-hidden="true" viewBox="0 0 84 88" style="color:${team.color}"><path d="M42 3 79 15 74 50Q69 70 42 85 15 70 10 50L5 15Z" stroke="#212040" stroke-width="4" fill="currentColor"/><path d="M42 8 74 18 69 50Q63 68 42 79Z" fill="#18203c" opacity=".22"/>${motif}</svg>`
}

// Original side-view equipment illustration. League fixtures use only city
// initials. The four fictional quick matchups have their own symbols.
export function helmet(team) {
  const emblem = crests[team.id] ? `<path d="${crests[team.id]}" transform="translate(19 14) scale(.62)" fill="#fff6dc" stroke="#1f213f" stroke-width="3.5"/>`
    : `<text x="44" y="46" font-family="Condensed" font-size="21" font-weight="bold" fill="#fff8ed" stroke="#202442" stroke-width="2" paint-order="stroke" text-anchor="middle">${team.abbr}</text>`
  return `<svg class="helmet" viewBox="0 0 139 106" aria-hidden="true" style="color:${team.color}">
  <g stroke="#fff9ed" stroke-width="10" stroke-linejoin="round" stroke-linecap="round">
    <path d="M15 70Q-6 18 41 8Q90-2 105 45L100 54 90 54 91 65 130 71 128 90 92 98 59 83 35 86 25 78Z" fill="#fff9ed"/>
  </g>
  <g stroke="#202442" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">
    <path d="M12 67Q-2 25 34 10 54 1 76 10 99 18 105 46L96 51 77 51 77 72 68 84 43 86 30 78 19 78Z" fill="currentColor"/>
    <path d="M14 61Q39 74 73 53L69 79 45 82 31 75 20 74Z" fill="#181735" stroke="none" opacity=".29"/>
    <path d="M51 7Q80 8 92 41L87 41Q75 12 44 9Z" fill="#fff9ed" stroke="none"/>
    <path d="M19 36Q23 21 40 16" stroke="#fff9ed" stroke-width="4" fill="none" opacity=".55"/>
    <path d="M97 52 81 54 92 70 106 67Z" fill="#201e41"/>
    <path d="M66 65 67 54Q67 47 76 46L105 43 108 50 78 53 77 69Z" fill="#fcbd58"/>
    <path d="M74 65 93 61 92 69 76 73Z" fill="#f5ead3"/>
    <path d="M92 66 126 70 130 85 120 95 86 93 70 73 87 76 128 80M107 68 103 94M118 70 119 92M81 82 104 85" fill="none" stroke-width="5"/>
    <path d="M92 66 126 70 130 85 120 95 86 93 70 73 87 76 128 80M107 68 103 94M118 70 119 92M81 82 104 85" fill="none" stroke="#fff0d5" stroke-width="1.4"/>
    <circle cx="68" cy="70" r="7" fill="#e3d8c4"/><circle cx="68" cy="70" r="2"/>
    <path d="M23 64 31 69M36 72l4 2"/>
  </g>
  ${emblem}</svg>`
}
