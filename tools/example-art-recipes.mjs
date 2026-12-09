// The key art of each top-level example, for tools/make-example-art.mjs.
//
// Every recipe draws from the cart's own frames (build/art-src/, taken by
// tools/capture-example-art.mjs) and the project's own logo or font:
//
//   background  one frame, or a region of it, scaled to 3840 x 2160, with
//               anything that is text painted out in the frame's own colour
//   cover       1200 x 1800: the name on a band of the frame's backdrop at
//               the top, a region of a frame filling the rest
//   icon        512 x 512: a square region round the hero, no text
//   logo        the game's own logo (art/logo.png, kept), or the name in the
//               project's font (shared/font/DejaVuSansMono-Bold.ttf)
//
// and then copies the chosen frames in as the screenshots and writes
// art/art.json. Pixel art is scaled by whole pixels, nearest neighbour.

import fs from 'node:fs';

const MONO = '../shared/font/DejaVuSansMono-Bold.ttf'; // relative to the example

/**
 * One example's pictures.
 * @param {object} k  the kit from make-example-art.mjs
 * @param {object} o
 *   bg       the frame's backdrop colour
 *   key      {frame, crop?: [x,y,w,h], filter?, clean?: [[x,y,w,h], ...]}
 *   cover    {frame, crop: [x,y,w,h], filter?, clean?}
 *   icon     {frame, crop: [x,y,w,h], filter?}
 *   name     {logo: true} (keep art/logo.png) or {text, size?, fill, outline?}
 *   band     the height of the cover's name band (default 560)
 *   shots    [[file in build/art-src or art/, label], ...]
 *   title    the title picture's frame in build/art-src (default: art/title.png as captured)
 */
function standard(k, o) {
  const frame = (spec) => {
    const f = spec.frame.startsWith('art/') ? k.asset(spec.frame) : k.src(spec.frame);
    const clean = (spec.clean || []).flatMap(([x, y, w, h]) => ['-fill', o.bg, '-draw', `rectangle ${x},${y} ${x + w - 1},${y + h - 1}`]);
    return [f, ...clean];
  };
  const region = (spec, width) => {
    const [x, y, w, h] = spec.crop;
    return ['(', ...frame(spec), '-crop', `${w}x${h}+${x}+${y}`, '+repage', '-filter', spec.filter || 'point', '-resize', `${width}x`, ')'];
  };

  // background: the frame, or a 16:9 region of it, at 3840 x 2160
  {
    const crop = o.key.crop ? ['-crop', `${o.key.crop[2]}x${o.key.crop[3]}+${o.key.crop[0]}+${o.key.crop[1]}`, '+repage'] : [];
    k.magick(...frame(o.key), ...crop, '-filter', o.key.filter || 'point', '-resize', '3840x2160!', k.vignette(3840, 2160, 0.35), k.out('background.png'));
  }

  // logo
  // The logo is the name on one line; the cover may set it on two.
  let logo = k.out('logo.png');
  if (!o.name.logo) {
    const set = (string, file, out) => k.logo(k.text(k.tmp(file), k.asset(MONO), o.name.size || 260, o.name.fill, string, ['-interline-spacing', '-40']),
      1, { r: 14, filter: 'Lanczos', shape: 'Disk', outline: o.name.outline || '#06070c', out });
    set(o.name.text.replace(/\n/g, ' '), 'name.png', 'logo.png');
    logo = o.name.text.includes('\n') ? set(o.name.text, 'name2.png', 'cover-name.png') : logo;
  }

  // cover: the picture below, the name on its band above
  const band = o.band ?? 560;
  // A cart with little on screen (the API tests) shows its own frames
  // instead: `stack` lays two of them, framed, under the name.
  const picture = o.cover.stack
    ? o.cover.stack.flatMap((f, i) => ['(', k.asset(f), '-resize', '1040x', '-bordercolor', '#d8dce8', '-border', 6,
      '(', '+clone', '-background', 'black', '-shadow', '70x18+0+14', ')', '+swap', '-background', 'none', '-layers', 'merge', '+repage', ')',
      '-gravity', 'north', '-geometry', `+0+${band + 10 + i * 630}`, '-compose', 'over', '-composite'])
    : [region(o.cover, 1200), '-gravity', 'south', '-compose', 'over', '-composite'];
  k.magick('-size', '1200x1800', `xc:${o.bg}`,
    '(', '-size', '1200x1800', 'radial-gradient:rgba(255,255,255,0.10)-rgba(255,255,255,0)', ')', '-compose', 'over', '-composite',
    ...(o.cover.stack ? [] : picture),
    k.fade(1200, 1800, 'top', band + 220, 230),
    '(', logo, '-resize', `${o.name.coverWidth || 1040}x${band - 120}`, ')', '-gravity', 'north', '-geometry', `+0+${o.name.coverTop ?? 70}`, '-composite',
    ...(o.cover.stack ? picture : []),
    k.out('cover.png'));
  if (logo !== k.out('logo.png')) fs.rmSync(logo);

  // icon
  if (o.icon.draw) k.magick('-size', '512x512', `xc:${o.bg}`, ...o.icon.draw, k.vignette(512, 512, 0.4), k.out('icon.png'));
  else k.magick(region(o.icon, 512), k.vignette(512, 512, 0.4), k.out('icon.png'));

  k.finish({ title: o.title, shots: o.shots });
}

export const RECIPES = {
  exolon: (k) => standard(k, {
    bg: '#16171a',
    key: { frame: 'play-00605.png', crop: [0, 60, 768, 432] },
    cover: { frame: 'play-00605.png', crop: [180, 0, 400, 528] },
    icon: { frame: 'play-00605.png', crop: [253, 240, 128, 128] },
    name: { logo: true },
    band: 420,
    shots: [
      ['play-01025.png', 'A bomb bursts against the rocket launchers in zone 2'],
      ['play-00605.png', 'Zone 1: the trooper under the gateway, the mothership overhead'],
      ['play-02525.png', 'Zone 3: jumping the gun turret between two pylons'],
      ['play-01145.png', 'Shrapnel flies as the trooper drops into the trench'],
    ],
  }),
  mansion: (k) => standard(k, {
    bg: '#161216',
    key: { frame: 'play-01640.png', crop: [192, 110, 640, 360] },
    cover: { frame: 'play-01640.png', crop: [330, 45, 400, 480] },
    icon: { frame: 'play-01640.png', crop: [470, 280, 128, 128] },
    name: { logo: true },
    band: 400,
    shots: [
      ['play-01640.png', 'The Writing Room: desks, lamps and a cabinet to search'],
      ['play-00720.png', 'The way out of the Drawing Room is locked'],
      ['play-01280.png', 'Looking at a pot plant in the Drawing Room'],
      ['play-02160.png', 'A wooden crate in the Writing Room, nailed shut'],
    ],
  }),
  planetoid: (k) => standard(k, {
    bg: '#16171a',
    key: { frame: 'play-01385.png', crop: [96, 208, 768, 432] },
    cover: { frame: 'play-01385.png', crop: [180, 160, 400, 480] },
    icon: { frame: 'play-01385.png', crop: [190, 405, 128, 128] },
    name: { logo: true },
    band: 400,
    shots: [
      ['play-01385.png', 'Laser fire streaking toward a pair of landers'],
      ['play-00785.png', 'Two landers drifting over the mountains as the ship fires'],
      ['play-02185.png', 'A lander bursting apart in a shower of debris'],
      ['play-01085.png', 'A long laser beam across the planet surface'],
    ],
  }),
  unit4: (k) => standard(k, {
    bg: '#0c0d12',
    key: { frame: 'play-00724.png', crop: [48, 40, 480, 270] },
    cover: { frame: 'play-00724.png', crop: [90, 0, 400, 576] },
    icon: { frame: 'play-00724.png', crop: [226, 92, 128, 128] },
    name: { logo: true, coverWidth: 900 },
    band: 520,
    shots: [
      ['play-00724.png', 'Area 1: blasting the antibodies that swarm the maze'],
      ['play-01228.png', 'Area 2: a close fight in a narrow passage'],
      ['play-00760.png', 'An antibody blocks the way between two walls'],
      ['play-01048.png', 'Entering area 2, health 8 of 9'],
    ],
  }),
  pathfinder: (k) => standard(k, {
    bg: '#22223a',
    key: { frame: 'normal-00885.png', crop: [128, 72, 768, 432] },
    cover: { frame: 'normal-00885.png', crop: [450, 0, 400, 576] },
    icon: { frame: 'normal-00885.png', crop: [560, 340, 128, 128] },
    name: { logo: true },
    band: 420,
    shots: [
      ['normal-00885.png', 'The normal world: orbs on their pedestals and a target to reach'],
      ['easy-00850.png', 'Level 1: launching the orb from its pedestal'],
      ['hard-00920.png', 'The hard world: crates, pipes and two orbs'],
      ['easy-01255.png', 'Level clear, three stars'],
    ],
  }),
  breakout: (k) => standard(k, {
    bg: '#11131f',
    key: { frame: 'big-00100.png', clean: [[0, 0, 3840, 140]], filter: 'Lanczos' },
    cover: { frame: 'big-00100.png', crop: [1300, 200, 1440, 1800], filter: 'Lanczos', clean: [[0, 0, 3840, 140]] },
    icon: { frame: 'big-00100.png', crop: [2050, 760, 900, 900], filter: 'Lanczos' },
    name: { text: 'BREAKOUT', fill: '#ffd24a', size: 300 },
    band: 380,
    shots: [
      ['play-00750.png', 'Firing the paddle lasers up at the wall of bricks'],
      ['play-00450.png', 'A power-up capsule drops from a broken brick'],
      ['play-06750.png', 'Two balls in play over the last few bricks'],
      ['play-02100.png', 'Half the wall cleared, the ball heading back up'],
    ],
  }),
  apitest: (k) => standard(k, {
    bg: '#0c0f19',
    key: { frame: 'big-00600.png', clean: [[0, 0, 3840, 700], [0, 2040, 1200, 120]], filter: 'Lanczos' },
    cover: { stack: ['art/screenshot-1.png', 'art/screenshot-2.png'] },
    icon: { frame: 'big-00600.png', crop: [1250, 560, 1600, 1600], filter: 'Lanczos', clean: [[0, 0, 3840, 700]] },
    name: { text: 'API\nTEST', fill: '#f3d27a', size: 300 },
    band: 520,
    shots: [
      ['art/screenshot-1.png', 'Every engine API passes: 14 PASS, 0 FAIL, and the boxes come to rest in the funnel'],
      ['art/screenshot-2.png', 'Physics boxes dropping toward the funnel while the tests run'],
      ['art/screenshot-3.png', 'The boxes falling past the label component check'],
    ],
  }),
  particles: (k) => standard(k, {
    bg: '#1e2133',
    key: { frame: 'big-00360.png', clean: [[0, 1680, 1500, 220]], filter: 'Lanczos' },
    cover: { frame: 'big-00360.png', crop: [600, 0, 1440, 2160], filter: 'Lanczos', clean: [[0, 1680, 1500, 220]] },
    icon: { frame: 'big-00360.png', crop: [1100, 700, 1000, 1000], filter: 'Lanczos' },
    name: { text: 'PARTICLES', fill: '#ffffff', size: 260 },
    band: 420,
    shots: [
      ['art/screenshot-1.png', 'A particle effect sweeping round in a ring'],
      ['art/screenshot-2.png', 'The emitter turning, particles streaming out behind it'],
      ['art/screenshot-3.png', 'The ring of particles on its far side'],
    ],
  }),
  inputtest: (k) => standard(k, {
    bg: '#0b0e13',
    key: { frame: 'big-00300.png', clean: [[0, 1600, 3840, 560]], filter: 'Lanczos' },
    cover: { stack: ['art/screenshot-1.png', 'art/screenshot-3.png'] },
    icon: { frame: 'big-00300.png', crop: [1350, 1150, 900, 900], filter: 'Lanczos', clean: [[0, 1600, 3840, 560]] },
    name: { text: 'INPUT\nTEST', fill: '#ffffff', size: 300 },
    band: 520,
    shots: [
      ['art/screenshot-1.png', 'Every pad button pressed in turn: 37 distinct actions, 12 releases'],
      ['art/screenshot-2.png', 'The face buttons: each press and release logged, a square for each'],
      ['art/screenshot-3.png', 'The d-pad: two rows of squares for the actions seen'],
    ],
  }),
  buffertest: (k) => standard(k, {
    bg: '#22253a',
    key: { frame: 'big-00060.png', clean: [[0, 1500, 3840, 660]], filter: 'Lanczos' },
    cover: { stack: ['art/screenshot-1.png', 'art/screenshot-2.png'] },
    icon: { frame: 'big-00060.png', crop: [1848, 492, 128, 128] },
    name: { text: 'BUFFER\nTEST', fill: '#ffffff', size: 300 },
    band: 520,
    shots: [
      ['art/screenshot-1.png', 'The buffer and resource checks: 7 PASS, 0 FAIL, and the texture they made'],
      ['art/screenshot-2.png', 'The first frame, before the checks report'],
      ['art/screenshot-3.png', 'Still passing after ten seconds'],
    ],
  }),
  hello_defold: (k) => standard(k, {
    bg: '#3366cc',
    key: { frame: 'big-00060.png', filter: 'Lanczos' },
    cover: { frame: 'big-00060.png', crop: [1200, 0, 1440, 2160], filter: 'Lanczos' },
    icon: { frame: 'big-00060.png', crop: [1600, 800, 512, 512], filter: 'Lanczos' },
    name: { text: 'HELLO\nDEFOLD', fill: '#ffffff', size: 300, outline: '#0d1a33' },
    band: 1000,
    shots: [
      ['art/screenshot-1.png', 'The whole cart: Defold clearing the screen to blue every frame'],
      ['art/screenshot-2.png', 'The first frame the engine draws'],
      ['art/screenshot-3.png', 'Ten seconds in, still blue'],
    ],
  }),
  proxytest: (k) => standard(k, {
    bg: '#0e0e18',
    key: { frame: 'big-00060.png', clean: [[0, 1500, 3840, 660]], filter: 'Lanczos' },
    cover: { stack: ['art/screenshot-1.png', 'art/screenshot-3.png'] },
    // a collection inside a collection, in the green the cart prints PASS in
    icon: { draw: ['-fill', 'none', '-stroke', '#7ee08a', '-strokewidth', 22, '-draw', 'roundrectangle 86,86 426,426 28,28',
      '-fill', '#7ee08a', '-stroke', 'none', '-draw', 'roundrectangle 176,176 336,336 16,16'] },
    name: { text: 'PROXY\nTEST', fill: '#7ee08a', size: 300 },
    band: 520,
    shots: [
      ['art/screenshot-1.png', 'A collection loaded through a collection proxy'],
      ['art/screenshot-2.png', 'The first frame of the proxied collection'],
      ['art/screenshot-3.png', 'The proxy test passing: loaded on frame 0'],
    ],
  }),
};
