// Colour mapping. Colours keep their hue; only lightness is remapped, in OKLab, along a curve.
(() => {
  const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const gam = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

  function toLab(r, g, b) {
    r = lin(r / 255); g = lin(g / 255); b = lin(b / 255);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
  }
  function toRgb(L, a, b) {
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ];
  }

  // [original lightness, dark-mode lightness]
  const CURVES = {
    // Backgrounds: light goes dark, dark stays dark.
    bg: [[0, 0], [0.2, 0.2], [0.5, 0.45], [0.7, 0.42], [0.85, 0.35], [0.95, 0.27], [1, 0.215]],
    bgBlack: [[0, 0], [0.2, 0.2], [0.5, 0.43], [0.7, 0.38], [0.85, 0.29], [0.95, 0.19], [1, 0]],
    // Text: dark goes light, light stays light. Never dimmer than readable.
    text: [[0, 0.9], [0.3, 0.88], [0.5, 0.78], [0.65, 0.73], [0.8, 0.8], [1, 0.96]],
    line: [[0, 0.72], [0.5, 0.55], [0.75, 0.42], [0.9, 0.34], [1, 0.3]],
    // Drawings (inline SVG): a full flip, so white shapes on a chart go dark too.
    flip: [[0, 0.92], [0.3, 0.82], [0.5, 0.68], [0.7, 0.62], [0.85, 0.48], [0.95, 0.3], [1, 0.215]],
  };

  function curve(pts, x) {
    for (let i = 1; i < pts.length; i++) {
      if (x <= pts[i][0]) {
        const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
        return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
      }
    }
    return pts[pts.length - 1][1];
  }

  function mapRgb([r, g, b], name) {
    const [L, A, B] = toLab(r, g, b);
    const out = curve(CURVES[name], Math.min(1, Math.max(0, L)));
    let rgb;
    for (let k = 1; k >= 0; k -= 0.05) { // lower the saturation until the colour is displayable
      rgb = toRgb(out, A * k, B * k);
      if (rgb.every((v) => v >= -0.0005 && v <= 1.0005)) break;
    }
    return rgb.map((v) => Math.round(255 * gam(Math.min(1, Math.max(0, v)))));
  }

  // Computed colours are almost always rgb(); anything newer (oklch, display-p3) goes through a canvas.
  let ctx;
  function viaCanvas(str) {
    if (!CSS.supports('color', str)) return null;
    ctx ??= new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = str;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  }
  const parsed = new Map();
  // Returns { rgb, a, L, chroma } or null.
  function parse(str) {
    let hit = parsed.get(str);
    if (hit !== undefined) return hit;
    const m = /^rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)$/.exec(str);
    const c = m ? [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]] : viaCanvas(str);
    const lab = c && toLab(c[0], c[1], c[2]);
    hit = c && { rgb: c.slice(0, 3), a: c[3], L: lab[0], chroma: Math.hypot(lab[1], lab[2]) };
    if (parsed.size > 5000) parsed.clear();
    parsed.set(str, hit);
    return hit;
  }

  const mapped = new Map();
  function map(str, name) {
    const key = name + str;
    let out = mapped.get(key);
    if (out !== undefined) return out;
    const c = parse(str);
    if (!c || c.a === 0) out = str;
    else {
      const [r, g, b] = mapRgb(c.rgb, name);
      out = c.a >= 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${+c.a.toFixed(3)})`;
    }
    if (mapped.size > 5000) mapped.clear();
    mapped.set(key, out);
    return out;
  }

  // Each colour inside a longer value (gradients, shadows). url(...) is left alone.
  const TOKEN = /url\([^)]*\)|(?:rgba?|hsla?|oklch|oklab|lch|lab|color)\([^()]*\)/g;
  const mapAll = (value, fn) => value.replace(TOKEN, (t) => (t.startsWith('url') ? t : fn(t)));

  globalThis.__articleDark = { parse, map, mapAll };
})();
