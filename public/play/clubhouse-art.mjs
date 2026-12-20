// Original illustrations. Only the three built-in patterns can produce SVG paths.
const marks = {
  star: '<path d="m0-11 3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1z" fill="currentColor"/>',
  bolt: '<path d="M0-11h8L2-3h7L-6 12l3-10h-6z" fill="currentColor"/>',
  ball: '<g transform="rotate(-39)"><path d="M-12 0Q-1-14 12 0 1 14-12 0" fill="currentColor"/><path d="M-5 0H5M-3-2v4M0-2v4M3-2v4" stroke="#132641" stroke-width="1.4"/></g>'
}
export const emblems = Object.keys(marks)
export const venues = { skybox:'Skybox', tailgate:'Tailgate', 'film-room':'Film room' }
export const decoration = { lights:'String lights', cup:'Founders’ cup', pennants:'Pennants' }
const mark = key => marks[emblems.includes(key) ? key : 'star']
export function motif(key) {
  return '<svg viewBox="-13 -13 26 26" aria-hidden="true">'+mark(key)+'</svg>'
}

export function badge(key, paper = false) {
  const tip = paper ? '#e6975f' : '#e8b65b'
  return `<svg viewBox="-50 -50 100 107" aria-hidden="true">
    <path d="M-32 18h65l-4 37-16-10L0 55l-14-10-16 10Z" fill="#ad613d" stroke="#3c2333" stroke-width="3"/>
    <circle r="44" fill="#8c4f32" cy="4"/><circle r="44" fill="${tip}" stroke="#ffdf90" stroke-width="2"/>
    <circle r="37" fill="#152841"/><circle r="32" stroke="#f9c773" fill="none" stroke-dasharray="2 4" stroke-width="2"/>
    <path d="M-22-8v20l22 14 22-14V-8L0-21z" fill="#248181" stroke="#8cdcd0" stroke-width="1.8"/>
    <g color="#ffeab3" transform="scale(1.5)">${mark(key)}</g>
    <path d="M-33-29Q0-48 33-29" fill="none" stroke="#fff0c4" stroke-width="3" opacity=".8"/>
  </svg>`
}

// The final empty spot is on the lower edge. This flag has no board owners or scoring digits.
export function clubFlag(patches) {
  const cloth = ['#27506b','#c7604c','#27837f','#e6aa57','#243552']
  const symbols = Array.from({length:100},(_,i)=>{
    const col=i%10, row=Math.floor(i/10), key=patches[i]
    const color=cloth[(row*7+col*3+col*row*11+Math.floor(row/2)*3)%cloth.length]
    const empty=!emblems.includes(key)
    const cell=empty ? '#0d192b' : color
    const border=empty ? (i===patches.length?'#ffe9aa':'#5f6775') : '#fff5cc'
    return `<g transform="translate(${35+col*18} ${49+row*18})">
      <rect x="-8.3" y="-8.3" width="16.6" height="16.6" rx="1.4" fill="${cell}" stroke="${border}" stroke-opacity="${empty?1:.45}" stroke-width="${empty?1.35:.6}" stroke-dasharray="2 1.35"/>
      ${empty?(i===patches.length?'<path stroke="#ffd87c" d="M0-5V5M-5 0H5" stroke-width="2"/>':''):'<g transform="scale(.56)" color="'+(color===cloth[3]?'#253757':'#fff1ce')+'">'+mark(key)+'</g>'}
    </g>`
  }).join('')
  return `<svg viewBox="0 0 232 280" aria-hidden="true" fill="none">
    <path d="M18 16h201v226l-100 34-101-34z" fill="#14101a" opacity=".49"/>
    <path d="M14 12h204v222l-102 35-102-35z" fill="#111e36" stroke="#c88446" stroke-width="4"/>
    <path d="M20 19h192v211l-96 31-96-31z" stroke="#ffd284" stroke-width="2" stroke-dasharray="4 2"/>
    <path d="M6 10h220" stroke="#d89956" stroke-width="9"/><path d="M5 8h222" stroke="#ffe3a7" stroke-width="3"/>
    <circle cx="6" cy="10" r="6" fill="#ffe3a7"/><circle cx="226" cy="10" r="6" fill="#ffe3a7"/>
    <path d="M31 29h62m46 0h62M85 237h14m36 0h14" stroke="#ce9154" stroke-width="2"/>
    <g transform="translate(116 29) scale(.75)" color="#ffd17b">${mark('ball')}</g>
    ${symbols}
    <g transform="translate(116 238) scale(.85)" color="#ffd17b">${mark(patches.length===100 ? patches[99] : 'star')}</g>
  </svg>`
}

const lights = `<svg class="ch-lights" viewBox="0 0 800 100" aria-hidden="true" fill="none">
  <path d="M0 4 Q205 97 400 6 Q600 86 800 4" stroke="#171623" stroke-width="5"/>
  ${Array.from({length:16},(_,i)=>{
    const t=(i%8+.5)/8
    const y=5+(i<8?186:162)*t*(1-t)
    const fill=['#ffd98a','#79e5d9','#ffc39e'][i%3]
    return '<g transform="translate('+(25+i*50)+' '+y+')"><circle cy="15" r="19" fill="'+fill+'" opacity=".12"/><path d="M0 0v9" stroke="#161727" stroke-width="5"/><circle cy="13" r="6" fill="'+fill+'"/><circle cy="13" r="2.8" fill="#fff8d9"/></g>'
  }).join('')}
</svg>`
const cup = `<svg class="ch-cup" viewBox="0 0 100 120" aria-hidden="true">
  <ellipse cx="50" cy="113" rx="48" ry="6" fill="#0d111f" opacity=".56"/>
  <path d="M32 22H6q0 40 35 40m27-40h26q0 40-35 40" fill="none" stroke="#edb85c" stroke-width="6"/>
  <path d="M20 14h60q-3 46-25 54v15l19 8v8H26v-8l19-8V68Q23 60 20 14" fill="#c57b36" stroke="#f6ca77" stroke-width="2"/>
  <path d="M22 17h46q-2 39-18 49Q29 58 22 17" fill="#ffc857"/>
  <path d="M27 18h11q1 33 13 44-19-8-24-44" fill="#fff3ba"/>
  <path d="M18 13h64m-52 80h38" stroke="#ffe8a6" stroke-width="6"/>
  <path d="M18 96h64l7 18H11z" fill="#122337" stroke="#81553a" stroke-width="2"/><path d="M31 104h38" stroke="#f6c370" stroke-width="8"/>
  <g transform="translate(51 36)" color="#9d572e">${mark('star')}</g>
</svg>`
const pennants = `<svg class="ch-pennants" viewBox="0 0 224 130" aria-hidden="true">
  ${[0,1,2].map(i=>'<g transform="translate('+(i*76+3)+' 3)"><path d="M0 0h66v83l-33 33L0 83Z" fill="'+['#a03e44','#255b75','#236865'][i]+'" stroke="#faca7c" stroke-width="3"/><g transform="translate(33 46) scale(1.9)" color="#ffd991">'+mark(emblems[i])+'</g></g>').join('')}
</svg>`

export function ornaments(items) {
  return (items.includes('pennants') ? pennants : '')+(items.includes('lights') ? lights : '')+(items.includes('cup') ? cup : '')
}
