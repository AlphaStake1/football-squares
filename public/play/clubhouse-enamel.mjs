import { navy } from './clubhouse-art.mjs'

// The Clubhouse renders a single enamel pin in the saved turn.
const ballShape = 'M-32 0C-21-24 21-24 32 0C21 24-21 24-32 0Z'
const enamelCenters = {
  ball: `
    <g transform="translate(50 48) rotate(-38)">
      <ellipse cx="0" cy="3.2" rx="30" ry="15.5" fill="#070E1A" opacity=".48"/>
      <g clip-path="url(#pinBallClip)">
        <path d="${ballShape}" fill="url(#pinLeather)"/>
        <path d="M-25-5C-11-17 11-17 25-5C11-11-11-11-25-5Z" fill="#FFD9A8" opacity=".44"/>
        <path d="M-19.5-13C-24-4.5-24 4.5-19.5 13M19.5-13C24-4.5 24 4.5 19.5 13" stroke="#4D1A0E" stroke-width="5.6" fill="none"/>
        <path d="M-19.5-13C-24-4.5-24 4.5-19.5 13M19.5-13C24-4.5 24 4.5 19.5 13" stroke="#FFF1CC" stroke-width="3.2" fill="none"/>
      </g>
      <path d="${ballShape}" fill="none" stroke="#F6CE7E" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M-12.5 0H12.5M-8.5-5.2V5.2M-2.8-5.6V5.6M2.8-5.6V5.6M8.5-5.2V5.2" stroke="#4D1A0E" stroke-width="4.4" stroke-linecap="round" fill="none"/>
      <path d="M-12 0H12M-8.5-4.8V4.8M-2.8-5.2V5.2M2.8-5.2V5.2M8.5-4.8V4.8" stroke="#FFF9E8" stroke-width="2.3" stroke-linecap="round" fill="none"/>
    </g>`,
  star: `
    <g transform="translate(50 49)">
      <path d="M0-28L7.8-10.5L26.8-8.3L12.6 4.4L16.5 23.2L0 13.8L-16.5 23.2L-12.6 4.4L-26.8-8.3L-7.8-10.5Z" fill="#070E1A" opacity=".45" transform="translate(0 3)"/>
      <path d="M0-28L7.8-10.5L26.8-8.3L12.6 4.4L16.5 23.2L0 13.8L-16.5 23.2L-12.6 4.4L-26.8-8.3L-7.8-10.5Z" fill="url(#pinMetal)" stroke="#FFF5D6" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M0-28V13.8L-16.5 23.2L-12.6 4.4L-26.8-8.3L-7.8-10.5Z" fill="#FFF7DC" opacity=".32"/>
      <path d="M0-14L3.6-5.2L12.6-4.2L5.8 1.9L7.6 10.8L0 6.4L-7.6 10.8L-5.8 1.9L-12.6-4.2L-3.6-5.2Z" fill="${navy}" stroke="#F6CE7E" stroke-width="1.3"/>
    </g>`,
  bolt: `
    <g transform="translate(50 48)">
      <path d="M2-27H20L6-5H21L-11 27L-3 4H-19Z" fill="#070E1A" opacity=".45" transform="translate(0 3)"/>
      <path d="M2-27H20L6-5H21L-11 27L-3 4H-19Z" fill="url(#pinMetal)" stroke="#FFF5D6" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M2-27H11L-3-4H-19Z" fill="#FFF8DE" opacity=".4"/>
    </g>`
}

export function enamelPin(key) {
  const k = Object.hasOwn(enamelCenters, key) ? key : 'ball'
  return `<svg width="70" height="70" viewBox="0 0 100 100" aria-hidden="true">
  <defs>
    <linearGradient id="pinMetal" x1="12%" y1="6%" x2="88%" y2="94%">
      <stop offset="0" stop-color="#FFF4CF"/>
      <stop offset=".26" stop-color="#F1C873"/>
      <stop offset=".52" stop-color="#C48636"/>
      <stop offset=".76" stop-color="#E8B659"/>
      <stop offset="1" stop-color="#8A521B"/>
    </linearGradient>
    <radialGradient id="pinWell" cx="34%" cy="28%" r="72%">
      <stop offset="0" stop-color="#213B63"/>
      <stop offset=".55" stop-color="${navy}"/>
      <stop offset="1" stop-color="#0B1628"/>
    </radialGradient>${k === 'ball' ? `
    <linearGradient id="pinLeather" x1="18%" y1="10%" x2="82%" y2="92%">
      <stop offset="0" stop-color="#E4884B"/>
      <stop offset=".42" stop-color="#B84B22"/>
      <stop offset=".78" stop-color="#8A3016"/>
      <stop offset="1" stop-color="#5C1D0E"/>
    </linearGradient>
    <clipPath id="pinBallClip"><path d="${ballShape}"/></clipPath>` : ''}
  </defs>
  <circle cx="50" cy="52" r="46" fill="#5D3316" stroke="#202442" stroke-width="2"/>
  <circle cx="50" cy="48" r="46" fill="url(#pinMetal)" stroke="#4C2B12" stroke-width="1.6"/>
  <path d="M12.5 34A40 40 0 0 1 62 9.5" stroke="#FFF9E6" stroke-width="2.4" stroke-linecap="round" fill="none" opacity=".82"/>
  <circle cx="50" cy="48" r="39.5" fill="#1C2C45" stroke="#5E3818" stroke-width="1.6"/>
  <circle cx="50" cy="48" r="36" fill="url(#pinWell)" stroke="#EBC06B" stroke-width="1.4"/>
  <path d="M18 39A34 34 0 0 1 65 17L47 45A34 34 0 0 1 18 39Z" fill="#FFFFFF" opacity=".09"/>
  ${enamelCenters[k]}
</svg>`
}
