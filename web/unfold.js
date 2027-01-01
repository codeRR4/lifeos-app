/* A pop-up opens out of the row that was tapped, and closes back toward it. */
// Where an element rests on the screen, without any movement it or what holds it is in.
export const rest = el => {
  const { x, y, width: w, height: h } = el.getBoundingClientRect(), at = { x, y, w, h };
  for (; el; el = el.parentElement) { const m = new DOMMatrix(getComputedStyle(el).transform); at.x -= m.m41; at.y -= m.m42; }
  return at;
};
// The first frame: the top left corner of the pop-up, moved onto the row and cut to its size. Only the part of the row between top and bottom counts; nothing if none of it shows.
export function slice(row, box, top, bottom) {
  const y = Math.max(row.y, top), h = Math.min(row.y + row.h, bottom) - y; if (h <= 0) return;
  return { transform: `translate(${row.x - box.x}px,${y - box.y}px)`, clipPath: `inset(0px ${Math.max(0, box.w - row.w)}px ${Math.max(0, box.h - h)}px 0px)` };
}
