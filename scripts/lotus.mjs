// Swaps the spinning torus knot in hero.svg for a swaying ASCII lotus with a crown in its heart.
// Needs no packages: it rewrites the art frames inside the existing hero.svg and leaves the rest alone.
//
//   node lotus.mjs            write assets/profile/hero.svg
//   node lotus.mjs --preview  print a few frames to the terminal
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HERO = path.join(HERE, '..', 'assets', 'profile', 'hero.svg');

// Same clock and art box as the knot; a finer grid of smaller characters, so the petals read.
const ART = { cols: 60, rows: 27, size: 6.4, frames: 60, loop: 5 };
const RAMP = '.,-~:;=!*#$@';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const norm = (v) => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const rad = (deg) => (deg * Math.PI) / 180;

// The lotus from the picture, laid out face on: petals fan out from one point at the bottom, the
// back ones tall and upright, the front ones low and wide. Each petal is a cupped leaf with its own
// depth, so when the flower sways the layers slide past each other. y is up, z points away.
// [angle from vertical in degrees, length, half width, depth]
const PETALS = [
  [-6, 4.85, 0.62, 0.9], [8, 4.8, 0.62, 0.9],
  [-25, 4.5, 0.7, 0.6], [27, 4.45, 0.7, 0.6],
  [-41, 4.4, 0.72, 0.3], [41, 4.4, 0.72, 0.3],
  [-50, 3.6, 0.75, 0.0], [50, 3.6, 0.75, 0.0],
  [-70, 2.95, 0.72, -0.25], [70, 3.0, 0.72, -0.25],
  [-16, 3.5, 1.05, -0.45], [16, 3.5, 1.05, -0.45],
  [0, 3.75, 1.25, -0.7],
];

function petalPoint([deg, len, w, depth], u, v) {
  const a = rad(deg);
  const dir = [Math.sin(a), Math.cos(a)], side = [Math.cos(a), -Math.sin(a)];
  // Widest a third of the way up, pointed at the tip, pinched at the base.
  const half = w * Math.sin(Math.PI * Math.min(u, 0.999) ** 0.75) ** 0.85;
  const across = v * half;
  const x = dir[0] * u * len + side[0] * across;
  const y = 0.35 + dir[1] * u * len + side[1] * across;
  // Cupped across, bowed along, with the tip leaning back a little.
  const z = depth - 0.45 * half * (1 - v * v) - 0.5 * Math.sin(Math.PI * u) + 0.25 * u * u;
  return [x, y, z];
}

function sample() {
  const pts = []; // [x, y, z, nx, ny, nz, edge]
  const U = 150, V = 44, h = 1e-3;
  for (const petal of PETALS) {
    for (let i = 1; i <= U; i++) {
      const u = i / U;
      for (let j = 0; j <= V; j++) {
        const v = (j / V) * 2 - 1;
        const p = petalPoint(petal, u, v);
        const du = sub(petalPoint(petal, Math.min(1, u + h), v), petalPoint(petal, u - h, v));
        const dv = sub(petalPoint(petal, u, Math.min(1, v + h)), petalPoint(petal, u, Math.max(-1, v - h)));
        pts.push([...p, ...norm(cross(dv, du)), Math.max(Math.abs(v) ** 8, u ** 14)]);
      }
    }
  }
  return pts;
}

// The crown, cut out of the flower in black like the picture: five points with beads on top.
// It is a stencil rather than geometry, so it stays crisp at this size; it rides on a point in
// front of the heart, so it still slides with the sway.
const CROWN = [
  '      #      ',
  '  #   #   #  ',
  '# ##  #  ## #',
  '# ## ### ## #',
  '#############',
  ' ########### ',
];
const CROWN_AT = [0, 2.75, -1.4];

function lotusFrames() {
  const { cols, rows, frames } = ART;
  const aspect = 0.6;
  const K2 = 10, K1 = 50, LIFT = 2.55; // LIFT centres the flower's height in the grid
  const light = norm([-0.3, 0.5, -1]);
  const pts = sample();
  const out = [];
  let seed = 11;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let f = 0; f < frames; f++) {
    const A = (f / frames) * Math.PI * 2;
    const spin = rad(18 * Math.sin(A)), tilt = rad(6 * Math.sin(A + 1.1)), roll = rad(2 * Math.sin(A + 2.2));
    const [cs, ss, ct, st, cr, sr] = [Math.cos(spin), Math.sin(spin), Math.cos(tilt), Math.sin(tilt), Math.cos(roll), Math.sin(roll)];
    const rot = (x, y, z) => {
      const x1 = x * cs + z * ss, z1 = -x * ss + z * cs; // turn about the stem
      const y2 = y * ct + z1 * st, z2 = -y * st + z1 * ct; // tip toward the viewer
      return [x1 * cr - y2 * sr, x1 * sr + y2 * cr, z2];
    };
    const zbuf = new Float32Array(cols * rows);
    const chars = new Array(cols * rows).fill(' ');
    for (const [x, y, z, nx, ny, nz, edge] of pts) {
      const [X, Y, Z] = rot(x, y - LIFT, z);
      const ooz = 1 / (Z + K2);
      const col = Math.round(cols / 2 + (K1 * X * ooz) / aspect);
      const row = Math.round(rows / 2 - K1 * Y * ooz);
      if (col < 0 || col >= cols || row < 0 || row >= rows) continue;
      const k = row * cols + col;
      if (ooz <= zbuf[k]) continue;
      zbuf[k] = ooz;
      let [NX, NY, NZ] = rot(nx, ny, nz);
      if (NZ > 0) [NX, NY, NZ] = [-NX, -NY, -NZ]; // petals are two-sided
      const lum = Math.max(0, NX * light[0] + NY * light[1] + NZ * light[2]) * (1 - 0.45 * edge); // edges darken, so petals read apart
      chars[k] = RAMP[Math.min(RAMP.length - 1, 4 + Math.floor(lum ** 0.7 * (RAMP.length - 4)))];
    }
    {
      const [X, Y, Z] = rot(CROWN_AT[0], CROWN_AT[1] - LIFT, CROWN_AT[2]);
      const ooz = 1 / (Z + K2);
      const c0 = Math.round(cols / 2 + (K1 * X * ooz) / aspect) - (CROWN[0].length >> 1);
      const r0 = Math.round(rows / 2 - K1 * Y * ooz) - (CROWN.length >> 1);
      CROWN.forEach((line, r) => [...line].forEach((ch, c) => {
        if (ch === '#' && rows > r0 + r && cols > c0 + c) chars[(r0 + r) * cols + c0 + c] = ' ';
      }));
    }
    // Scan lines: now and then a row tears, the way the print in the picture does.
    for (let r = 0; r < rows; r++) {
      if (rand() > 0.1) continue;
      for (let c = 0; c < cols; c++) {
        const k = r * cols + c;
        if (chars[k] !== ' ' && rand() < 0.45) chars[k] = rand() < 0.5 ? '-' : '~';
      }
    }
    const lines = [];
    for (let r = 0; r < rows; r++) lines.push(chars.slice(r * cols, (r + 1) * cols).join(''));
    out.push(lines);
  }
  return out;
}

// From make_profile.mjs, unchanged.
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const tone = (ch) => ('.,-~'.includes(ch) ? 'd' : ':;=!'.includes(ch) ? 'm' : 'h');
function frameText(lines, cls, style) {
  const { size } = ART;
  const adv = size * 0.6;
  let body = '';
  lines.forEach((line, r) => {
    const lead = line.length - line.trimStart().length;
    const s = line.trim();
    if (!s) return;
    let runs = '', cur = null, buf = '';
    for (const ch of s) {
      const t = ch === ' ' ? cur : tone(ch);
      if (t !== cur && buf) { runs += `<tspan class="${cur}">${esc(buf)}</tspan>`; buf = ''; }
      cur = t; buf += ch;
    }
    if (buf) runs += `<tspan class="${cur}">${esc(buf)}</tspan>`;
    body += `<tspan x="${(lead * adv).toFixed(1)}" y="${((r + 1) * size - 2).toFixed(1)}">${runs}</tspan>`;
  });
  return `<text class="${cls}"${style ? ` style="${style}"` : ''}>${body}</text>`;
}

const frames = lotusFrames();
if (process.argv.includes('--preview')) {
  for (const f of [0, 15, 30]) console.log(frames[f].map((l) => `|${l}|`).join('\n') + '\n');
} else {
  const dt = ART.loop / ART.frames;
  const art = frames.map((lines, i) => frameText(lines, i ? 'f' : 'f f0', `animation-delay:${(-(ART.loop - i * dt)).toFixed(3)}s`)).join('');
  let svg = fs.readFileSync(HERO, 'utf8');
  const start = svg.indexOf('<text class="f f0"');
  const end = svg.indexOf('</g>', svg.lastIndexOf('<text class="f"'));
  if (start < 0 || end < 0) throw new Error('art frames not found in hero.svg');
  svg = svg.slice(0, start) + art + svg.slice(end);
  svg = svg.replace(/.f{font-size:[0-9.]+px/, `.f{font-size:${ART.size}px`);
  svg = svg.replaceAll('spinning ASCII torus knot', 'turning ASCII lotus with a crown at its heart');
  fs.writeFileSync(HERO, svg);
  console.log(`hero.svg: ${(svg.length / 1024).toFixed(0)} KB`);
}
