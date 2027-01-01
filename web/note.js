/* The note of a reminder: free text under its title. */
// What a row shows of it: the first line with words. The row itself cuts it to its width (style.css).
export const firstLine = note => [...(note || '').split('\n').map(l => l.trim()).find(Boolean) || ''].slice(0, 120).join('');
// The web addresses in it, three at most, as { href, host }. The host comes from the parsed address, so "https://bank.com@evil.com" says evil.com.
export function links(note) {
  const found = new Map();
  for (let [s] of (note || '').matchAll(/(?<![a-z\d])https?:\/\/(?:(?!,https?:\/\/)[^\s<>"“”«»「」『』])+/gi)) {
    for (let t; t !== s;) { t = s; s = s.replace(/[.,;:!?'’*…]+$/, ''); for (const [a, b] of ['()', '[]', '{}']) if (s.endsWith(b) && s.split(b).length > s.split(a).length) s = s.slice(0, -1); }   // the end of the sentence is not part of it, but "/Bone_(disambiguation)" is
    try { const { href, host } = new URL(s); if (/^https?:/.test(href)) found.set(href, host); } catch {}
  }
  return [...found].slice(0, 3).map(([href, host]) => ({ href, host }));
}
