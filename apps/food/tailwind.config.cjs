// Same accent mapping the CDN config in index.html used: emerald/teal utilities follow --accent-* variables.
const accent = Object.fromEntries(
  [50, 100, 200, 300, 400, 500, 600, 700, 800, 900].map((n) => [n, `rgb(var(--accent-${n}) / <alpha-value>)`])
);

module.exports = {
  content: ['./index.html'],
  future: { hoverOnlyWhenSupported: true }, // on an iPhone a tapped button keeps its hover look until the next tap
  theme: { extend: { colors: { emerald: accent, teal: accent } } }
};
