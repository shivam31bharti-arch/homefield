// Whatever is on screen lights the room: the page takes a dark colour (--room) and a bright one (--lamp) from it.
// Our own clips bring hand-picked colours. For the user's results they are read from the picture itself.
const root = document.documentElement;

export function setLight({ room, lamp }) {
  root.style.setProperty("--room", room);
  root.style.setProperty("--lamp", lamp);
}

const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
function oklch(r, g, b) {
  const R = lin(r), G = lin(g), B = lin(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const c = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(a, c), (Math.atan2(c, a) * 180 / Math.PI + 360) % 360];
}

const BINS = 24;
// The strongest colour of the picture becomes the lamp, the strongest colour of its dark parts becomes the room.
// Lightness and strength are fixed, so text on both always stays easy to read (about 10 to 1 or better).
export function paletteOf(source) {
  try {
    const c = document.createElement("canvas");
    c.width = c.height = 32;
    const g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(source, 0, 0, 32, 32);
    const d = g.getImageData(0, 0, 32, 32).data;
    const bright = new Float32Array(BINS), dark = new Float32Array(BINS);
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 128) continue;
      const [L, C, H] = oklch(d[i], d[i + 1], d[i + 2]);
      const bin = Math.floor(H / 360 * BINS) % BINS;
      bright[bin] += C ** 1.6 * (0.3 + L);
      dark[bin] += C * (1 - L);
    }
    const top = (a) => { let k = 0; a.forEach((v, i) => { if (v > a[k]) k = i; }); return [(k + 0.5) * 360 / BINS, a[k] / 1024]; };
    const [hl, power] = top(bright), [hr] = top(dark);
    const grey = power < 0.0006;
    return { room: `oklch(0.2 ${grey ? 0.012 : 0.045} ${hr.toFixed(0)})`, lamp: `oklch(0.84 ${grey ? 0.03 : 0.125} ${hl.toFixed(0)})` };
  } catch {
    return null;      // nothing to read yet, or a file the browser can't decode
  }
}
