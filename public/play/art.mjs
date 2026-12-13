const paths = {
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
 return `<svg class="crest" aria-hidden="true" viewBox="0 0 84 88" style="color:${team.color}"><path d="M42 3 79 15 74 50Q69 70 42 85 15 70 10 50L5 15Z" stroke="currentColor" stroke-width="3" fill="#071427"/><path d="M42 8 74 18 69 50Q63 68 42 79Z" fill="currentColor" opacity=".22"/><path d="${crests[team.id]}" transform="translate(6 9) scale(.9)" fill="currentColor" stroke="#efffff" stroke-width="2" stroke-linejoin="round"/></svg>`
}
