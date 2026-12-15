export const reactions = ['Great pick!', 'What a play!', 'So close!', 'High five!', 'Go team!', 'Rematch?'];
export const announcements = ['Pick your squares', 'Check the rules', 'Ready up', 'Kickoff soon', 'Halftime huddle', 'Final drive', 'Great game!', 'Meet in the arcade'];
export const colors = ['Plum', 'Clay', 'Atlantic', 'Marigold'];
export const boosts = ['Standard', 'Full stands', 'Players only'];
export const roomCalls = ['home', 'tie', 'away', 'pass'];
export const roomLifetime = 24 * 60 * 60 * 1000;
export const isRoomId = s => typeof s === 'string' && /^\d{13}-[a-f0-9]{32}$/.test(s);
export const isKey = s => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
export const validLabel = (s, limit = 16) => typeof s === 'string' && s.length <= limit &&
  /^[\p{L}\p{N}][\p{L}\p{M}\p{N} _-]*$/u.test(s) && s === s.trim();
export const roomPath = '/.netlify/functions/rooms';
