#!/usr/bin/env node
// capture-art.mjs <id> [<run> ...]
//
// Captures the frames the games' launcher art is made from, by playing the
// packed cart games/<id>/<id>.wasc on a romdev server (its HTTP tool
// endpoint, ROMDEV_URL, default http://127.0.0.1:7331) with a fixed input
// schedule. Each game has a list of runs in games/<id>/capture.json:
//
//   { "runs": [ { "name": "play", "width": 1280, "height": 800,
//       "frames": 600,
//       "input": [ { "from": 30, "to": 40, "keys": ["d"] },
//                  { "from": 60, "to": 66, "pointer": { "x": 0.5, "y": 0.5, "left": true } },
//                  { "from": 0, "to": 600, "pad": { "right": true } } ],
//       "shots": { "play-1": 200, "play-2": 420 } } ] }
//
// "seed" makes a run repeat exactly (the host's deterministic clock and RNG).
// A run loads the cart at width x height (the engine draws at the size the
// host prefers, so key art is captured large and screenshots at the cart's
// own resolution), holds each input entry over its frame range [from, to),
// and writes frame N as <out>/<shot>.png. Pointer positions are fractions of
// the frame; "moveTo": {x, y} beside "pointer" moves it there in a straight
// line over the range (mouse look, a drag). A pointer first appears at the
// corner, so an entry that only places it comes before a click or a look. The frames go to ART_CAPTURE_DIR (default
// games/<id>/build/art-capture, which git ignores); games/make-art.mjs turns
// them into the pictures.
//
// A development tool, run by hand; CI needs none of it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const URL_BASE = process.env.ROMDEV_URL || 'http://127.0.0.1:7331';
const [id, ...only] = process.argv.slice(2);
if (!id) { console.error('usage: capture-art.mjs <id> [<run> ...]'); process.exit(1); }
const dir = path.join(HERE, id);
const cart = path.join(dir, `${id}.wasc`);
if (!fs.existsSync(cart)) { console.error(`${cart}: build it first (./build-cart.sh games/${id})`); process.exit(1); }
const spec = JSON.parse(fs.readFileSync(path.join(dir, 'capture.json'), 'utf8'));
const out = path.resolve(process.env.ART_CAPTURE_DIR || path.join(dir, 'build/art-capture'));
fs.mkdirSync(out, { recursive: true });

const session = `capture-art-${id}-${process.pid}`;
async function call(tool, args) {
  const r = await fetch(`${URL_BASE}/tool/${tool}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-romdev-session': session }, body: JSON.stringify(args) });
  const text = await r.text();
  let j; try { j = JSON.parse(text); } catch { j = { text }; }
  if (!r.ok || j.error || j.isError) throw new Error(`${tool}: ${text.slice(0, 600)}`);
  return j;
}

// The policy script: at each look, the inputs whose range holds the frame.
const policy = (input, w, h) => `(() => { const T = ${JSON.stringify(input)}; const W = ${w}, H = ${h};
  return (f, hist, t) => { const pad = {}; let keys = []; let pointer;
    for (const s of T) { if (t.frame < s.from || t.frame >= s.to) continue;
      if (s.pad) Object.assign(pad, s.pad);
      if (s.keys) keys = keys.concat(s.keys);
      if (s.pointer) { const k = s.moveTo ? (t.frame - s.from) / Math.max(1, s.to - s.from - 1) : 0; const e = s.moveTo || s.pointer;
        pointer = { x: Math.round((s.pointer.x + (e.x - s.pointer.x) * k) * W), y: Math.round((s.pointer.y + (e.y - s.pointer.y) * k) * H), left: !!s.pointer.left, right: !!s.pointer.right }; } }
    return pointer ? { ports: [pad], keys, pointer } : { ports: [pad], keys }; }; })()`;

for (const run of spec.runs) {
  if (only.length && !only.includes(run.name)) continue;
  const t0 = Date.now();
  const loaded = await call('loadMedia', { platform: 'wasmcart', path: cart, preferredSize: { width: run.width, height: run.height }, ...(run.gl ? { wgpu: false } : {}), ...(run.seed !== undefined ? { deterministicSeed: run.seed } : {}) });
  try {
    // "wheel": {"after": F, "notches": N, "times": T}: run F frames, then turn
    // the mouse wheel N notches on each of T frames, before the schedule starts.
    if (run.wheel) {
      if (run.wheel.after) await call('frame', { op: 'step', frames: run.wheel.after });
      for (let i = 0; i < run.wheel.times; i++) {
        await call('input', { op: 'wheel', notches: run.wheel.notches });
        await call('frame', { op: 'step', frames: 2 });
      }
    }
    const at = Object.entries(run.shots).sort((a, b) => a[1] - b[1]);
    const tmp = path.join(out, `.${run.name}`);
    fs.rmSync(tmp, { recursive: true, force: true });
    const r = await call('input', { op: 'policy', maxFrames: run.frames, every: run.every || 1, seed: 1, script: policy(run.input || [], run.width, run.height), shots: { dir: tmp, at: [...new Set(at.map(e => e[1]))] } });
    const files = (r.shots || []).map(s => (typeof s === 'string' ? { path: s } : s));
    for (const [name, frame] of at) {
      const hit = files.find(s => s.frame === frame) || files.find(s => new RegExp(`(^|\\D)0*${frame}\\.png$`).test(s.path));
      if (!hit) throw new Error(`${run.name}: no shot for frame ${frame} in ${JSON.stringify(r.shots).slice(0, 400)}`);
      fs.copyFileSync(hit.path, path.join(out, `${name}.png`));
    }
    fs.rmSync(tmp, { recursive: true, force: true });
    console.log(`${id} ${run.name}: ${at.length} frames at ${run.width}x${run.height} on ${loaded.gpu || 'gl'}, ${r.framesRun} frames run in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  } finally {
    await call('host', { op: 'shutdown' }).catch(() => {});
  }
}
