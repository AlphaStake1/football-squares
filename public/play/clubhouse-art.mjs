// Original illustrations. Only the three built-in patterns can produce SVG paths.
const football = lace => `<g transform="rotate(-39)"><path d="M-12 0Q-1-14 12 0 1 14-12 0" fill="currentColor"/><path d="M-5 0H5M-3-2v4M0-2v4M3-2v4" stroke="${lace}" stroke-width="1.4"/></g>`
const marks = {
  star: '<path d="m0-11 3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1z" fill="currentColor"/>',
  bolt: '<path d="M0-11h8L2-3h7L-6 12l3-10h-6z" fill="currentColor"/>',
  ball: football('#132641')
}
export const emblems = Object.keys(marks)
export const venues = { skybox:'Skybox', tailgate:'Tailgate', 'film-room':'Film room' }
export const decoration = { lights:'String lights', cup:'Founders’ cup', pennants:'Pennants' }
const mark = key => marks[emblems.includes(key) ? key : 'star']
export function motif(key) {
  return '<svg viewBox="-13 -13 26 26" aria-hidden="true">'+mark(key)+'</svg>'
}

// Club crests use separate silhouettes as well as color. Both the image
// and the accessible name come from this fixed, public set of originals.
export const crestNames=['Beacon','Summit','Bluebird','Football','Lightning','Comet']
const crestArt=[
  ['#10545c','#7beddb','<path fill="#ffe29a" d="M20 17 3 11v10l17-2zm8 0 17-6v10l-17-2Z"/><path d="m17 35 4-17h6l4 17zM19 16l5-6 5 6Z" fill="#fff5d9"/><path d="M19 24h10l1 5H18z" fill="#e76749"/><path fill="none" stroke="#8dfff1" stroke-width="3" d="M8 35q4 4 8 0t8 0 8 0 8 0"/>'],
  ['#743047','#ffad7c','<circle cx="33" cy="17" r="6.3" fill="#ffbe6e"/><path fill="#fff7db" d="M5 33 20 10l10 15 4-5 10 13Z"/><path fill="#e37450" d="M9 33 19 19l3 6 2-3 8 11Z"/><path fill="#381c38" d="m15 33 6-7 7 7 6-6 6 6Z"/>'],
  ['#16428a','#9ad3ff','<path fill="#61bcfa" d="M6 10q12 4 22 17L9 28l9-4Z"/><path fill="#fff8d9" d="m5 34 13-9 11-9q7-6 11 2l5 1-6 3Q34 36 17 33l-6 5 1-5Z"/><path fill="#95deff" d="M31 25Q21 17 10 19l6 4-8 1q15 10 23 1"/><circle cx="35" cy="18" r="1.5" fill="#152d55"/>'],
  ['#8a3b1e','#ffca73','<g transform="translate(24 24) scale(1.34)" color="#ffe5b3">'+mark('ball')+'</g>'],
  ['#4f318c','#dfb1ff','<g transform="translate(23 23) scale(1.28)" color="#fff184">'+mark('bolt')+'</g>'],
  ['#393265','#ffcf79','<path fill="#ff9f79" d="M4 12 23 16 21 20ZM3 22l18-1v4ZM5 32l16-6 3 3Z"/><g transform="translate(28 23) scale(1.13)" color="#ffdf8c">'+mark('star')+'</g>'],
]
export function crestIcon(index=0){
  const id=Number.isInteger(index)&&crestNames[index]?index:0
  const [base,rim,art]=crestArt[id]
  return `<svg viewBox="0 0 48 48" class="ch-crest" role="img" aria-label="${crestNames[id]} crest">
    <path fill="${base}" stroke="${rim}" stroke-width="2" d="M24 2 45 8v13q0 17-21 25Q3 38 3 21V8Z"/>
    <path d="m6 10 18-5 18 5" stroke="#fff" opacity=".4" fill="none"/>${art}
  </svg>`
}

const silhouettes = {
  ball: '<path fill-rule="evenodd" transform="rotate(-38 12 12)" d="M1.2 12C4.8 3.8 19.2 3.8 22.8 12C19.2 20.2 4.8 20.2 1.2 12ZM5.6 8.2C4.3 10.6 4.3 13.4 5.6 15.8L6.9 15.1C5.9 13.1 5.9 10.9 6.9 8.9ZM18.4 8.2L17.1 8.9C18.1 10.9 18.1 13.1 17.1 15.1L18.4 15.8C19.7 13.4 19.7 10.6 18.4 8.2ZM7.4 11.3H8.6V9.4H9.9V11.3H11.35V9.4H12.65V11.3H14.1V9.4H15.4V11.3H16.6V12.7H15.4V14.6H14.1V12.7H12.65V14.6H11.35V12.7H9.9V14.6H8.6V12.7H7.4Z"/>',
  star: '<path d="M12 1.4L15.1 8.1L22.4 9.1L17.1 14.2L18.4 21.5L12 18L5.6 21.5L6.9 14.2L1.6 9.1L8.9 8.1Z"/>',
  bolt: '<path d="M13.2 1.2H20.4L14.2 9.4H20.5L7.4 22.8L10.4 13.2H4.2Z"/>'
}

export function patchSymbol(key) {
  return '<svg aria-hidden="true" width="32" height="32" viewBox="0 0 24 24" fill="currentColor">' + (Object.hasOwn(silhouettes,key) ? silhouettes[key] : silhouettes.star) + '</svg>'
}

// Every pin has the same navy well, independent of club and collection order.
export const navy = '#13243E'

export function lockerPin(key) {
  const k = Object.hasOwn(silhouettes, key) ? key : 'star'
  const sym = silhouettes[k]
  return `<svg aria-hidden="true" width="44" height="44" viewBox="0 0 48 48">
  <circle cx="24" cy="24" r="22.5" fill="#7D5614" stroke="#202442" stroke-width="2"/>
  <circle cx="24" cy="24" r="18.2" fill="${navy}" stroke="#F4C86B" stroke-width="1.3"/>
  <g transform="translate(11.5 11.5) scale(1.04)" fill="#FFF5DC">${sym}</g>
</svg>`
}

// The final empty spot is on the lower edge. This flag has no board owners or scoring digits.
export function clubFlag(patches,{preview=false}={}) {
  const cloth = ['#27506b','#c7604c','#27837f','#e6aa57','#243552']
  const symbols = Array.from({length:100},(_,i)=>{
    const col=i%10, row=Math.floor(i/10), key=patches[i]
    const color=cloth[(row*7+col*3+col*row*11+Math.floor(row/2)*3)%cloth.length]
    const empty=!emblems.includes(key)
    const cell=empty ? '#0d192b' : color
    // Small screens show progress. Give the next opening a solid border
    // and a plus. The saved SVG below retains every individual design.
    if(preview){
      const x=35+col*18,y=49+row*18
      const next=empty && i===patches.length
      const style=next?'stroke="#ffe9aa" stroke-width="2.5"':empty?'stroke="#53647b"':'fill="'+color+'"'
      return `<rect x="${x-8}" y="${y-8}" width="16" height="16" ${style}/>`+
        (next?`<path d="M${x-5} ${y}h10m-5-5v10" stroke="#ffe9aa" stroke-width="3"/>`:'')
    }
    const border=empty ? (i===patches.length?'#ffe9aa':'#5f6775') : '#fff5cc'
    const symbol=key==='ball' && color===cloth[3]?football('#fff1ce'):mark(key)
    return `<g transform="translate(${35+col*18} ${49+row*18})">
      <rect x="-8.3" y="-8.3" width="16.6" height="16.6" rx="1.4" fill="${cell}" stroke="${border}" stroke-opacity="${empty?1:.45}" stroke-width="${empty?1.35:.6}" stroke-dasharray="2 1.35"/>
      ${empty?(i===patches.length?'<path stroke="#ffd87c" d="M0-5V5M-5 0H5" stroke-width="2"/>':''):'<g transform="scale(.56)" color="'+(color===cloth[3]?'#253757':'#fff1ce')+'">'+symbol+'</g>'}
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
    ${preview?'<g fill="#0d192b" stroke="#fff5cc" stroke-width="1.25">'+symbols+'</g>':symbols}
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
