#!/usr/bin/env node
// make-example-art.mjs [<example> ...]
//
// Draws the key art of the top-level examples: art/icon.png (512 x 512, no
// text), art/cover.png (1200 x 1800, the name on it), art/background.png
// (3840 x 2160, no text) and art/logo.png (the name, transparent), then
// copies the chosen frames in as the screenshots and writes art/art.json. Every
// picture is made from the cart's own frames and the project's own sprites and
// fonts: the frames are <example>/build/art-src/*.png, taken from the running
// cart by tools/capture-example-art.mjs, which also takes art/title.png and
// the screenshots. Pixel art is scaled by whole pixels, nearest neighbour.
//
// A development tool, run by hand when a game's pictures change; the results
// are committed, so CI needs nothing it uses. Requires ImageMagick 7 (magick).
// tools/make-art.mjs is the simpler tool for a new game: one cover from one
// screenshot.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RECIPES } from './example-art-recipes.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const magick = (...a) => execFileSync('magick', a.flat(Infinity).map(String), { stdio: ['ignore', 'inherit', 'inherit'] });
const size = f => execFileSync('magick', ['identify', '-format', '%w %h', f], { encoding: 'utf8' }).split(' ').map(Number);

/** The tools a recipe draws with, for one example. */
function kit(example) {
  const dir = path.join(ROOT, example);
  const art = path.join(dir, 'art');
  const tmp = path.join(dir, 'build/art-tmp');
  fs.mkdirSync(tmp, { recursive: true });
  const k = {
    magick, size,
    /** a frame the capture tool took: build/art-src/<name> */
    src: name => {
      const f = path.join(dir, 'build/art-src', name);
      if (!fs.existsSync(f)) throw new Error(`${example}: no build/art-src/${name}; run tools/capture-example-art.mjs ${example}`);
      return f;
    },
    /** a file of the project (a sprite, a font) */
    asset: rel => path.join(dir, rel),
    out: name => path.join(art, name),
    tmp: name => path.join(tmp, name),
    /** a region of a picture scaled `by` times: magick arguments for one layer */
    piece: (file, [x, y, w, h], by, filter = 'point') => ['(', file, '-crop', `${w}x${h}+${x}+${y}`, '+repage', '-filter', filter, '-resize', `${by * 100}%`, ')'],
    /** a black fade over the top or the bottom of a WxH picture, `alpha` (0-255) at the edge, over `span` pixels */
    fade: (W, H, edge, span, alpha) => ['(', '-size', `${W}x${span}`,
      `gradient:${edge === 'top' ? `rgba(4,5,12,${alpha / 255})-rgba(4,5,12,0)` : `rgba(4,5,12,0)-rgba(4,5,12,${alpha / 255})`}`, ')',
      '-gravity', edge === 'top' ? 'north' : 'south', '-compose', 'over', '-composite'],
    /** darkened corners */
    vignette: (W, H, alpha = 0.45) => ['(', '-size', `${W}x${H}`, `radial-gradient:rgba(0,0,0,0)-rgba(0,0,0,${alpha})`, ')',
      '-gravity', 'center', '-compose', 'over', '-composite'],
    /**
     * The name as a logo: `file` (transparent) scaled `by` times, with a dark
     * outline `r` pixels wide and a soft shadow, so it reads over any picture.
     */
    logo: (file, by, { r = 8, filter = 'point', shape = 'Square', out = 'logo.png', outline = '#0b0b14' } = {}) => {
      const big = k.tmp('logo-big.png'), edge = k.tmp('logo-edge.png');
      const pad = r * 2 + 28;
      magick(file, '-filter', filter, '-resize', `${by * 100}%`, '-bordercolor', 'none', '-border', pad, big);
      magick(big, '-alpha', 'extract', '-threshold', '25%', '-morphology', 'Dilate', `${shape}:${r}`, '-background', outline, '-alpha', 'shape', edge);
      magick('(', edge, '-background', 'black', '-shadow', `70x${r}+0+${r}`, ')', edge, big,
        '-background', 'none', '-layers', 'merge', '+repage', '-trim', '+repage', '-bordercolor', 'none', '-border', 8, k.out(out));
      return k.out(out);
    },
    /** text in one of the project's fonts, as a transparent picture */
    text: (file, font, pt, fill, string, extra = []) => {
      magick('-background', 'none', '-fill', fill, '-font', font, '-pointsize', pt, ...extra, `label:${string}`, '-trim', '+repage', file);
      return file;
    },
    /**
     * The screenshots and art.json: each [file, label] is a frame in
     * build/art-src/ or a picture already in art/ (art/...), copied in as
     * art/screenshot-N.png in that order; `title` (a frame in
     * build/art-src/) replaces art/title.png when given.
     */
    finish: ({ title, shots }) => {
      const read = (f) => fs.readFileSync(f.startsWith('art/') ? path.join(dir, f) : k.src(f));
      const bytes = shots.map(([f]) => read(f));
      for (const f of fs.readdirSync(art)) if (/^(screenshot|play)[-.]/.test(f)) fs.rmSync(path.join(art, f));
      if (title) fs.writeFileSync(k.out('title.png'), read(title));
      const screenshots = shots.map(([, label], i) => {
        fs.writeFileSync(k.out(`screenshot-${i + 1}.png`), bytes[i]);
        return { path: `screenshot-${i + 1}.png`, label };
      });
      const spec = { icon: 'icon.png', cover: 'cover.png', background: 'background.png', logo: 'logo.png', title: 'title.png', screenshots };
      fs.writeFileSync(path.join(art, 'art.json'), JSON.stringify(spec, null, 2) + '\n');
    },
  };
  return k;
}

const want = process.argv.slice(2);
for (const example of want.length ? want : Object.keys(RECIPES)) {
  const recipe = RECIPES[example];
  if (!recipe) { console.error(`make-example-art: no recipe for ${example} in tools/example-art-recipes.mjs`); process.exit(1); }
  const k = kit(example);
  recipe(k);
  fs.rmSync(path.join(ROOT, example, 'build/art-tmp'), { recursive: true, force: true });
  for (const [name, w, h] of [['icon.png', 512, 512], ['cover.png', 1200, 1800], ['background.png', 3840, 2160]]) {
    const [gw, gh] = size(k.out(name));
    if (gw !== w || gh !== h) { console.error(`make-example-art: ${example}/art/${name} is ${gw}x${gh}, not ${w}x${h}`); process.exit(1); }
  }
  console.log(`${example}: art/icon.png, cover.png, background.png, logo.png`);
}
