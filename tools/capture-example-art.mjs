#!/usr/bin/env node
// capture-example-art.mjs [<example> ...]
// capture-example-art.mjs --probe <example> --steps "60,10:start,300:b+right" --shots 100,300 [--size WxH] [--out DIR]
//
// Takes the pictures of the top-level examples that come from the running
// cart: art/title.png and art/screenshot-N.png at the cart's own resolution,
// and the larger frames tools/make-example-art.mjs draws the cover, the
// background and the icon from (<example>/build/art-src/, not committed).
// Each example's pad script is in tools/example-art-plans.mjs.
//
// The carts run on a romdev server (https://github.com/monteslu/romdev), which
// steps a cart a frame range at a time with a pad schedule and takes
// screenshots inside the range: ROMDEV_URL, default http://127.0.0.1:7331.
// Build the carts first (./build-cart.sh <example>).
//
// A step is "frames" or "frames:buttons", buttons joined by "+", named as the
// wasmcart pad names them (a, b, x, y, l, r, start, select, up, down, left,
// right). romdev names the face buttons as libretro does, crossed against
// wasmcart's, so a and b, and x and y, are swapped on the way out.
//
// --probe runs one script and writes its shots to --out (default
// <example>/build/art-probe/), for working a plan out.
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PLANS } from './example-art-plans.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const URL_BASE = (process.env.ROMDEV_URL || 'http://127.0.0.1:7331').replace(/\/$/, '');
const CROSS = { a: 'b', b: 'a', x: 'y', y: 'x' };

function fail(msg) { throw new Error(msg); }
process.on('uncaughtException', e => { console.error(`capture-example-art: ${e.message}`); process.exit(1); });

async function call(session, tool, args) {
  const res = await fetch(`${URL_BASE}/tool/${tool}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-romdev-session': session },
    body: JSON.stringify(args),
  });
  const text = await res.text();
  let body;
  try { body = JSON.parse(text); } catch { fail(`${tool}: ${text.slice(0, 400)}`); }
  if (!res.ok || body.error || body.isError) fail(`${tool}: ${text.slice(0, 600)}`);
  return body;
}

function parseSteps(text) {
  return String(text).split(',').map(s => s.trim()).filter(Boolean).map(s => {
    const [frames, buttons] = s.split(':');
    const port = {};
    for (const b of (buttons || '').split('+').filter(Boolean)) port[CROSS[b] || b] = true;
    return { input: { ports: [port] }, frames: Number(frames) };
  });
}

/** One run of a cart: load at `size`, play `steps`, take `shots` ({file: frame}). */
async function run(example, { size, steps, shots }, outDir) {
  const cart = path.join(ROOT, example, `${example}.wasc`);
  if (!fs.existsSync(cart)) fail(`no ${cart}; run ./build-cart.sh ${example}`);
  const session = `example-art-${example}-${process.pid}-${Date.now()}`;
  const load = { platform: 'wasmcart', path: cart };
  if (size) load.preferredSize = { width: size[0], height: size[1] };
  await call(session, 'loadMedia', load);
  try {
    const seq = parseSteps(steps);
    const total = seq.reduce((n, s) => n + s.frames, 0);
    const looks = Object.entries(shots).map(([file, frame]) => ({ frame, shot: path.resolve(outDir, file) })).sort((a, b) => a.frame - b.frame);
    for (const l of looks) {
      if (l.frame > total) fail(`${example}: shot at frame ${l.frame}, the script is ${total} frames`);
      fs.mkdirSync(path.dirname(l.shot), { recursive: true });
    }
    await call(session, 'input', { op: 'sequence', steps: seq, looks });
    for (const l of looks) {
      if (!fs.existsSync(l.shot)) fail(`${example}: ${l.shot} was not written`);
      console.log(`${example}: ${path.relative(ROOT, l.shot)} (frame ${l.frame}${size ? `, ${size[0]}x${size[1]}` : ''})`);
    }
  } finally {
    await call(session, 'host', { op: 'shutdown' });
  }
}

/** Decode an 8-bit RGBA or RGB, non-interlaced PNG to {w, h, bpp, px}. */
function readPng(file) {
  const buf = fs.readFileSync(file);
  let p = 8, w = 0, h = 0, type = 0;
  const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), tag = buf.toString('latin1', p + 4, p + 8);
    if (tag === 'IHDR') { w = buf.readUInt32BE(p + 8); h = buf.readUInt32BE(p + 12); type = buf[p + 17]; }
    else if (tag === 'IDAT') idat.push(buf.subarray(p + 8, p + 8 + len));
    p += 12 + len;
  }
  const bpp = type === 6 ? 4 : 3;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const px = Buffer.alloc(w * h * bpp), stride = w * bpp;
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, dst = y * stride;
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? px[dst + i - bpp] : 0, b = y ? px[dst + i - stride] : 0, c = y && i >= bpp ? px[dst + i - stride - bpp] : 0;
      let v = raw[src + i];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[dst + i] = v;
    }
  }
  return { w, h, bpp, px };
}

// breakout seeds its power-ups from the clock and exposes no state to read, so
// no fixed pad script survives a second run. This plays it by sight instead:
// every few frames it takes a frame, finds the paddle and the lowest ball by
// their colours, and holds the d-pad towards where that ball is heading. Every
// `keep` frames the frame is kept in <example>/build/art-src/ as
// play-<frame>.png; the screenshots in art/ are picked from those by hand.
async function playBreakout(example, { frames, every = 6, keep = 30 }) {
  const cart = path.join(ROOT, example, `${example}.wasc`);
  if (!fs.existsSync(cart)) fail(`no ${cart}; run ./build-cart.sh ${example}`);
  const session = `example-art-${example}-${process.pid}-${Date.now()}`;
  const out = path.join(ROOT, example, 'build/art-src');
  fs.mkdirSync(out, { recursive: true });
  const look = path.join(out, '.look.png');
  await call(session, 'loadMedia', { platform: 'wasmcart', path: cart });
  try {
    let prev = null, paddle = 480, aim = 0, kept = 0;
    for (let f = 0, n = 0; f < frames; f += every, n++) {
      let dir = null, hold = 0;
      if (prev) {
        // where the ball will be when this stretch ends
        const want = Math.max(40, Math.min(920, prev.x + prev.vx * every + aim));
        const err = want - paddle;
        if (Math.abs(err) > 6) { dir = err > 0 ? 'right' : 'left'; hold = Math.min(every, Math.max(1, Math.round(Math.abs(err) / 10.3))); }
      }
      const tap = n % 8 === 0 ? { b: true } : n % 8 === 4 ? { y: true } : {};   // wasmcart A serves, X fires (crossed names)
      const steps = [];
      if (hold) steps.push({ input: { ports: [{ [dir]: true, ...tap }] }, frames: hold });
      if (every - hold) steps.push({ input: { ports: [hold ? {} : tap] }, frames: every - hold });
      await call(session, 'input', { op: 'sequence', steps, looks: [{ frame: every, shot: look }] });
      const { w, h, bpp, px } = readPng(look);
      const at = (x, y) => { const i = (y * w + x) * bpp; return [px[i], px[i + 1], px[i + 2]]; };
      let lo = w, hi = -1;
      for (let x = 0; x < w; x++) { const [r, g, b] = at(x, 496); if (r < 130 && g > 190 && b > 220) { lo = Math.min(lo, x); hi = x; } }
      if (hi >= 0) paddle = (lo + hi) / 2;
      // the lowest pixel of a ball's highlight colour is the ball nearest the paddle
      let ball = null;
      for (let y = 480; y > 60 && !ball; y--) for (let x = 0; x < w; x++) { const [r, g, b] = at(x, y); if (r > 250 && g > 246 && Math.abs(b - 0xd6) < 8) { ball = { x: x + 3, y }; break; } }
      if (ball) {
        const same = prev && Math.abs(ball.x - prev.x) < 60 && Math.abs(ball.y - prev.y) < 60;
        ball.vx = same ? (ball.x - prev.x) / every : 0;
        if (same && ball.y < prev.y && prev.rising === false) aim = (Math.random() * 2 - 1) * 40;   // it just left the paddle: a new angle next time
        ball.rising = same ? ball.y < prev.y : null;
      }
      prev = ball;
      if (f + every >= kept + keep) { kept = f + every; fs.copyFileSync(look, path.join(out, `play-${String(kept).padStart(5, '0')}.png`)); }
    }
    console.log(`${example}: ${Math.floor(frames / keep)} frames of play in ${path.relative(ROOT, out)}/`);
  } finally {
    fs.rmSync(look, { force: true });
    await call(session, 'host', { op: 'shutdown' });
  }
}

const argv = process.argv.slice(2);
const opt = n => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
if (argv.includes('--probe')) {
  const example = opt('--probe');
  const frames = (opt('--shots') || '').split(',').filter(Boolean).map(Number);
  const size = opt('--size') ? opt('--size').split('x').map(Number) : null;
  const out = path.resolve(opt('--out') || path.join(ROOT, example, 'build/art-probe'));
  await run(example, { size, steps: opt('--steps') || '60', shots: Object.fromEntries(frames.map(f => [`f${String(f).padStart(5, '0')}.png`, f])) }, out);
} else {
  const pickOnly = argv.includes('--pick');   // copy the chosen frames again, capturing nothing
  const named = argv.filter(a => !a.startsWith('--'));
  const names = named.length ? named : Object.keys(PLANS);
  for (const example of names) {
    const plan = PLANS[example];
    if (!plan) fail(`no plan for ${example} in tools/example-art-plans.mjs`);
    for (const r of pickOnly ? [] : plan.runs) {
      if (r.bot === 'breakout') await playBreakout(example, r);
      else await run(example, r, path.join(ROOT, example));
    }
    for (const [shot, frame] of Object.entries(plan.pick || {})) {
      const from = path.join(ROOT, example, 'build/art-src', frame);
      if (!fs.existsSync(from)) fail(`${example}: pick names ${frame}, not in build/art-src/`);
      fs.copyFileSync(from, path.join(ROOT, example, 'art', shot));
    }
  }
}
