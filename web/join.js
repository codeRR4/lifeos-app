/* The video meeting of an event, and the way to its place. lib/ics.js finds the meeting's address. */
const LINKS = /https?:\/\/[^\s<>"'“”‘’*]*[^\s<>"'“”‘’*),.;:!?\]]/gi;
const host = u => URL.canParse(u) ? new URL(u).hostname.replace(/^www\./, '') : u;
const NAMES = { 'zoom.us': 'Zoom', 'meet.google.com': 'Google Meet', 'teams.microsoft.com': 'Teams', 'teams.live.com': 'Teams', 'teams.cloud.microsoft': 'Teams', 'webex.com': 'Webex', 'facetime.apple.com': 'FaceTime', 'whereby.com': 'Whereby' };
const named = h => NAMES[Object.keys(NAMES).find(k => h === k || h.endsWith(`.${k}`))];
export const service = link => named(host(link)) || host(link);
// Any other address may be a map or a course page, so it is only opened.
export const verb = link => named(host(link)) ? 'Join' : 'Open';
// A long address in a place is said by its host name.
export const placeName = text => String(text ?? '').replace(LINKS, host);
// Maps would find nothing, or the wrong thing, for a room by itself, a meeting by name, or an address without https. In doubt it is a place.
const NOWHERE = /^(((class|lecture|meeting|seminar|conference|tutorial) ?)?room|rm|(lecture )?hall|lecture theatre|lab|studio|floor|level)(\.? ?#?[a-z]?[-.]?\d[\w.-]*|[ .]+[a-z])$|^(online|virtual)?[ ,:(-]*(via |on )?((microsoft )?teams|zoom|google meet|webex|facetime|whereby)?( meeting)?\)?$|^tb[acd]$|^\S+\.[a-z]{2,}\/\S*$/i;
export function directions(text) {
  const words = String(text ?? '').replace(LINKS, ' ').replace(/\(\s*\)/g, '').replace(/\s+/g, ' ').replace(/^[\s,;:|()-]+|[\s,;:|(-]+$/g, '');
  return words && !NOWHERE.test(words) ? `https://maps.apple.com/?q=${encodeURIComponent(words)}` : '';
}
