#!/usr/bin/env node
// make-art.mjs [<id> ...]
//
// Makes the launcher pictures of the games/<id> carts (wasmcart manifest
// "art") from frames of the running cart: art/icon.png, cover.png,
// background.jpg, logo.png, title.png and screenshot-N.png, and the art.json
// that names and labels them. tools/build-cart.mjs packs the folder.
//
// The frames come from games/capture-art.mjs (games/<id>/capture.json
// says how each is reached), in games/<id>/build/art-capture or
// ART_CAPTURE_DIR/<id>. The title and screenshots are those frames as the
// cart drew them, at its own resolution. The key art (icon, cover,
// background) is cut from larger captures of the same scenes, and the logo
// is the game's name set in the game's own typeface where its project has
// one (Merge Getaway's Montserrat), else in a system face named below
// (override any with ART_FONT_<ID>).
//
// A development tool, run by hand when a game's pictures change; the results
// are committed, so CI needs nothing it uses. Requires ImageMagick 7.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
// Every picture is written 8 bits a channel.
const magick = (...a) => execFileSync('magick', [...a.flat(Infinity).map(String).slice(0, -1), '-depth', '8', String(a.flat(Infinity).at(-1))], { stdio: ['ignore', 'inherit', 'inherit'] });
const identify = f => execFileSync('magick', ['identify', '-format', '%w %h', f], { encoding: 'utf8' }).split(' ').map(Number);

/**
 * The game's name as a transparent picture: `lines` set in `font`, filled
 * with a top-to-bottom gradient, with an outline and a soft shadow so it
 * reads over any picture. Returns the file.
 */
function lettering(out, { lines, font, fill, stroke = '#101010', strokeWidth = 14, size = 300, kerning = 0, shadow = '#000000', lineGap = -30, width = 1600, slant = 0, glow = null }) {
  const tmp = `${out}.tmp`;
  fs.mkdirSync(tmp, { recursive: true });
  const t = n => path.join(tmp, n);
  try {
    const sizes = Array.isArray(size) ? size : lines.map(() => size);
    magick('-background', 'none', '-fill', 'white', '-font', font, '-kerning', kerning,
      lines.map((l, i) => ['(', '-pointsize', sizes[i], `label:${l}`, '-trim', '+repage', '-bordercolor', 'none', '-border', `0x${Math.max(0, 40 + lineGap)}`, ')']),
      '-gravity', 'center', '-append',
      slant ? ['-background', 'none', '-shear', `${slant}x0`] : [],
      '-trim', '+repage', '-bordercolor', 'none', '-border', strokeWidth * 2 + 70, t('text.png'));
    const [w, h] = identify(t('text.png'));
    magick(t('text.png'), '-alpha', 'extract', t('mask.png'));
    magick(t('mask.png'), '-morphology', 'Dilate', `Disk:${strokeWidth}`, t('outline.png'));
    magick('-size', `${w}x${h}`, `gradient:${fill[0]}-${fill[1]}`, t('mask.png'), '-alpha', 'off', '-compose', 'CopyOpacity', '-composite', t('fill.png'));
    // A highlight along the top of each letter, from the mask and itself moved down.
    magick(t('mask.png'), '(', '+clone', '-roll', `+0+${Math.max(3, Math.round(size0(sizes) / 40))}`, '-negate', ')', '-compose', 'Multiply', '-composite', '-blur', '0x1', t('hi.png'));
    magick('-size', `${w}x${h}`, 'xc:white', t('hi.png'), '-alpha', 'off', '-compose', 'CopyOpacity', '-composite', '-channel', 'A', '-evaluate', 'multiply', '0.35', '+channel', t('hil.png'));
    magick('-size', `${w}x${h}`, `xc:${stroke}`, t('outline.png'), '-alpha', 'off', '-compose', 'CopyOpacity', '-composite', t('stroke.png'));
    magick('-size', `${w}x${h}`, 'xc:none',
      glow ? ['(', t('stroke.png'), '-background', glow, '-shadow', '100x26+0+0', ')', '-gravity', 'center', '-compose', 'over', '-composite'] : [],
      '(', t('stroke.png'), '-background', shadow, '-shadow', '75x10+0+16', ')', '-gravity', 'center', '-compose', 'over', '-composite',
      t('stroke.png'), '-composite', t('fill.png'), '-composite', t('hil.png'), '-composite',
      '-trim', '+repage', '-resize', `${width}x`, out);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  return out;
}
const size0 = s => Math.max(...s);

/** A vertical shade over the top or bottom of a picture, for the name to sit on. */
const shade = (w, h, from, colour = '#000000', strength = 0.7) => ['(', '-size', `${w}x${h}`, `gradient:${colour}-none`, from === 'south' ? '-flip' : [], '-channel', 'A', '-evaluate', 'multiply', strength, '+channel', ')', '-gravity', from, '-compose', 'over', '-composite'];

/** Darkened corners, for an icon that a launcher may cut to a circle. */
const vignette = (n, strength = 0.5) => ['(', '-size', `${n}x${n}`, 'radial-gradient:none-#000000', '-channel', 'A', '-evaluate', 'multiply', strength, '+channel', ')', '-gravity', 'center', '-compose', 'over', '-composite'];

/**
 * A 3D scene's pictures from 4K captures of it: the background is a key
 * frame (HUD painted out), the cover a 2:3 slice of a key frame with the name
 * over a shade at the top (or the bottom), the icon a square of a key frame.
 * `name` is lettering()'s options; its `lines` go on one line in the logo.
 * `keyCrop` [x,y,w,h] cuts the background from part of the key frame, and
 * cover {x, y, w} names the slice (w wide, 1.5 w tall; default 1440 from the top).
 */
function scene(g, o) {
  const clean = (f) => [g.cap(f), ...(o.clean || []).flatMap(([x, y, w, h]) => ['-fill', o.cleanFill || '#000000', '-draw', `rectangle ${x},${y} ${x + w - 1},${y + h - 1}`])];
  lettering(g.art('logo.png'), { ...o.name, lines: [o.name.lines.join(' ')], size: o.name.size || 300, width: 1600 });
  const coverName = lettering(path.join(path.dirname(g.art('logo.png')), '.cover-name.png'), { ...o.name, width: o.name.coverWidth || 1040 });
  const keyCrop = o.keyCrop ? ['-crop', `${o.keyCrop[2]}x${o.keyCrop[3]}+${o.keyCrop[0]}+${o.keyCrop[1]}`, '+repage'] : [];
  magick(clean(o.key), ...keyCrop, '-resize', '3840x2160!', '-quality', '92', g.art('background.jpg'));
  const at = o.cover.at || 'north';
  const cw = o.cover.w || 1440;
  magick(clean(o.cover.frame), '-crop', `${cw}x${cw * 1.5}+${o.cover.x}+${o.cover.y || 0}`, '+repage', '-resize', '1200x1800!',
    shade(1200, o.cover.shade || 760, at, '#000000', o.cover.strength ?? 0.75),
    coverName, '-gravity', at, '-geometry', `+0+${o.cover.margin ?? 90}`, '-compose', 'over', '-composite', g.art('cover.png'));
  fs.rmSync(coverName);
  const [x, y, n] = o.icon.crop;
  magick(clean(o.icon.frame), '-crop', `${n}x${n}+${x}+${y}`, '+repage', '-resize', '512x512', vignette(512, 0.45), g.art('icon.png'));
  g.finish({ title: o.title, screenshots: o.screenshots, jpeg: o.jpeg });
}

const GAMES = {
  // A gravestone in a dead wood at night. The HUD sits on the black vignette,
  // so it is painted out in black.
  horror3d: (g) => scene(g, {
    key: 'key-0060',
    clean: [[40, 30, 180, 110], [1860, 30, 120, 110], [3620, 30, 200, 110], [0, 1860, 520, 300], [3340, 1950, 500, 150], [1850, 2000, 120, 130]],
    cover: { frame: 'key-0060', x: 1200, shade: 640, strength: 0.6 },
    icon: { frame: 'key-0360', crop: [1600, 620, 620] },
    name: { lines: ['Horror 3D'], font: g.font('Noto-Serif-Bold'), fill: ['#efe6dc', '#b0303f'], stroke: '#0a0204', size: 300, coverWidth: 980 },
    title: 'play-0060',
    screenshots: [
      ['play-0060', 'A lone gravestone among dead trees, lit by the flashlight'],
      ['play-0240', 'Walking up to the gravestone in the dark'],
      ['play-0480', 'A drawing pinned to the stone: a figure among the trees'],
    ],
  }),
  // The water and its pillar under a summer sky, lettered in foam white.
  stylizedwater: (g) => scene(g, {
    key: 'key-0120',
    cover: { frame: 'key-0300', x: 1180, shade: 520, strength: 0.35, at: 'south', margin: 80 },
    icon: { frame: 'key-0120', crop: [1440, 240, 1000] },
    name: { lines: ['Stylized', 'Water'], font: g.font('Lato-Black'), fill: ['#ffffff', '#c8f2ff'], stroke: '#0b3550', size: [280, 280], lineGap: -40 },
    title: 'play-0060',
    screenshots: [
      ['play-0120', 'Waves rolling round a dark pillar, catching the light'],
      ['play-0540', 'Looking down on the pillar from high above the swell'],
      ['play-0600', 'From below the surface: the pillar against the sky and clouds'],
      ['play-0420', 'The water seen from underneath, the pillar breaking through'],
    ],
  }),
  // The getaway car and the squad car on its tail, the name in the game's own Montserrat.
  mergegetaway: (g) => scene(g, {
    key: 'key-1060',
    keyCrop: [320, 380, 2560, 1440],
    cover: { frame: 'key-1060', x: 1100, shade: 700, strength: 0.35 },
    icon: { frame: 'key-1060', crop: [1300, 900, 900] },
    name: { lines: ['MERGE', 'GETAWAY'], font: g.font(g.src('ld50/assets/fonts/Montserrat-ExtraBoldItalic.ttf')), fill: ['#ffffff', '#fff1d0'], stroke: '#3a2a12', size: [300, 260], lineGap: -50, slant: -8 },
    title: 'play-0100',
    screenshots: [
      ['play-0300', 'Swerving away from the police at 58 km/h'],
      ['play-1060', 'Flooring it to 67 km/h with a squad car on the tail'],
      ['play-0500', 'One merge made, and the police pull alongside'],
      ['play-0820', 'Busted: the squad car rams the getaway car'],
    ],
  }),
  // A toy coaster on a play mat, lettered in the red of its track.
  littlecoaster: (g) => scene(g, {
    key: 'key-0080',
    keyCrop: [320, 200, 3200, 1800],
    cover: { frame: 'key-0080', x: 700, y: 200, w: 1300, at: 'south', shade: 520, strength: 0.45, margin: 70 },
    icon: { frame: 'key-0080', crop: [760, 220, 900] },
    name: { lines: ['Little', 'Coaster'], font: g.font('Lato-Black'), fill: ['#ffffff', '#ffd9d0'], stroke: '#b3121b', size: [280, 280], lineGap: -40 },
    title: 'play-0030',
    screenshots: [
      ['play-0080', 'The coaster on its play mat: a ferris wheel, a loop and track over the toy blocks'],
      ['play-0200', 'Orbiting the camera round the xylophone and the building blocks'],
      ['play-0300', 'Close in under the ferris wheel among the wooden blocks'],
      ['play-0030', 'The whole set from across the room'],
    ],
  }),
  // A day and night cycle over one plaza: day for the background, sunset on the cover.
  illumination: (g) => scene(g, {
    key: 'key-0900',
    keyCrop: [320, 0, 3200, 1800],
    cover: { frame: 'key-1320', x: 1250, y: 120, w: 1200, shade: 700 },
    icon: { frame: 'key-0900', crop: [1450, 700, 800] },
    name: { lines: ['Illumination'], font: g.font('URW-Gothic-Demi'), fill: ['#fff6d6', '#f0b24a'], stroke: '#2a1a08', size: 260, coverWidth: 1060 },
    title: 'play-0060',
    screenshots: [
      ['play-0900', 'Midday over the plaza: the paved path, the block tower and the checkerboard'],
      ['play-1320', 'Sunset turns the paving and the stone pillars to copper'],
      ['play-0360', 'Dawn: the first light on the path'],
      ['play-2040', 'Night: the checkerboard lit by coloured point lights'],
      ['play-1860', 'After dark, the tower glowing beside the lit floor'],
    ],
  }),
  // A dim hallway: the name at the top in a period serif, in the warm plaster of its walls.
  brdfdeferred: (g) => scene(g, {
    key: 'key-0300',
    cover: { frame: 'key-0180', x: 1300, shade: 820 },
    icon: { frame: 'key-1020', crop: [2050, 520, 1500] },
    name: { lines: ['BRDF Deferred', 'Rendering'], font: g.font('URW-Bookman-Demi'), fill: ['#fff4e2', '#d9b58c'], stroke: '#24170d', size: [230, 230], lineGap: -10 },
    title: 'play-0180',
    screenshots: [
      ['play-0300', 'The hallway under its ceiling light, deferred lighting on plaster and wood'],
      ['play-1020', 'Through a doorway into a colder, brighter room'],
      ['play-0780', 'A shadow falling across the cracked wall'],
      ['play-0900', 'The end of the hall and a door left ajar'],
    ],
    jpeg: true,
  }),
  // A flat-coloured backdrop: the scene is placed on a canvas of that colour.
  treasure3d(g) {
    const bg = '#0d2e30';
    // The turn button in the corner is not part of the key art.
    const clean = f => [g.cap(f), '-gravity', 'NorthWest', '-fill', bg, '-draw', 'rectangle 0,0 330,300'];
    const glow = (w, h, at) => ['(', '-size', `${w}x${h}`, 'radial-gradient:#2f7f6a-none', '-channel', 'A', '-evaluate', 'multiply', '0.55', '+channel', ')', '-gravity', 'center', '-geometry', at, '-compose', 'over', '-composite'];
    const logo = lettering(g.art('logo.png'), { lines: ['Treasure', 'Scene'], font: g.font('URW-Bookman-Demi'), fill: ['#fff3a8', '#f2a21c'], stroke: '#3b2208', strokeWidth: 16, size: [300, 300], lineGap: -10, width: 1500 });
    // cover: the open chest, the island filling the lower two thirds
    magick('-size', '1200x1800', `xc:${bg}`, glow(1500, 1300, '+0+250'),
      '(', clean('key-b'), '-crop', '2300x2400+850+0', '+repage', '-fuzz', '3%', '-transparent', bg, '-resize', '1380x', ')', '-gravity', 'south', '-geometry', '+0+60', '-compose', 'over', '-composite',
      '(', logo, '-resize', '940x', ')', '-gravity', 'north', '-geometry', '+0+90', '-composite', g.art('cover.png'));
    // background: the island to the right, open water of flat colour to the left
    magick('-size', '2560x1440', `xc:${bg}`, glow(2200, 1700, '+420+60'),
      '(', clean('key-h'), '-fuzz', '3%', '-transparent', bg, '-resize', '2100x', ')', '-gravity', 'southeast', '-geometry', '-60+0', '-compose', 'over', '-composite',
      '-quality', '92', g.art('background.jpg'));
    // icon: the open chest
    magick(clean('key-b'), '-crop', '1500x1500+1290+390', '+repage', '-resize', '512x512', vignette(512, 0.45), g.art('icon.png'));
    g.finish({
      title: 'play-a',
      screenshots: [
        ['play-b', 'The chest open, full of gold coins'],
        ['play-d', 'The turntable swinging round past the crates'],
        ['play-e', 'Behind the stacked crates'],
        ['play-h', 'Coming back round to the open chest'],
      ],
    });
  },
};

const want = process.argv.slice(2);
for (const id of want.length ? want : Object.keys(GAMES)) {
  if (!GAMES[id]) { console.error(`make-art: no recipe for ${id}`); process.exit(1); }
  const dir = path.join(HERE, id);
  const capDir = process.env.ART_CAPTURE_DIR ? path.join(process.env.ART_CAPTURE_DIR, id) : path.join(dir, 'build/art-capture');
  const g = {
    id,
    art: f => path.join(dir, 'art', f),
    src: f => path.join(dir, 'src', f),
    font: f => process.env[`ART_FONT_${id.toUpperCase()}`] || f,
    cap(f) {
      const p = path.join(capDir, `${f}.png`);
      if (!fs.existsSync(p)) { console.error(`make-art: ${p} is missing; run node games/capture-art.mjs ${id}`); process.exit(1); }
      return p;
    },
    /** Copy the title and screenshots from their frames and write art.json. */
    finish({ title, screenshots, jpeg = false }) {
      for (const f of fs.readdirSync(g.art(''))) if (/^(screenshot|play|title)[-.]/.test(f)) fs.rmSync(g.art(f));
      fs.copyFileSync(g.cap(title), g.art('title.png'));
      const shots = screenshots.map(([frame, label], i) => {
        const name = `screenshot-${i + 1}.${jpeg ? 'jpg' : 'png'}`;
        if (jpeg) magick(g.cap(frame), '-quality', '93', g.art(name));
        else fs.copyFileSync(g.cap(frame), g.art(name));
        return { path: name, label };
      });
      const spec = { icon: 'icon.png', cover: 'cover.png', background: 'background.jpg', logo: 'logo.png', title: 'title.png', screenshots: shots };
      fs.writeFileSync(g.art('art.json'), JSON.stringify(spec, null, 2) + '\n');
    },
  };
  GAMES[id](g);
  console.log(`${id}: art/ icon, cover, background, logo, title and screenshots`);
}
