// The pad scripts tools/capture-example-art.mjs plays to take each top-level
// example's pictures, and which of the frames it takes become the screenshots.
//
// A run is {size?, steps, shots}: `steps` is "frames[:buttons]" joined by
// commas (wasmcart pad names), `shots` maps a file (relative to the example)
// to the frame it is taken at. Frames named build/art-src/... are the ones
// tools/make-example-art.mjs draws from, and the candidates a screenshot is
// picked from; `pick` copies the chosen ones into art/.
//
// Exolon is the same every run. Planetoid and Unit 4 seed their enemies and
// maps from the clock, and breakout its power-ups, so after capturing those
// again look at build/art-src/ and choose the `pick` frames afresh.

const rep = (n, s) => Array(n).fill(s).join(',');
const every = (from, step, n, name = 'play') => Object.fromEntries(
  Array.from({ length: n }, (_, i) => [`build/art-src/${name}-${String(from + i * step).padStart(5, '0')}.png`, from + i * step]));
const BIG = [3840, 2160];

// Pathfinder: START, a world (easy, normal, hard), level 1, then the same
// run-and-jump script in each.
const pathfinder = (downs, name, title) => ({
  steps: ['300', '5:a', '120', rep(downs, '5:down,30'), '5:a', '120', '5:a', '200',
    rep(2, '40:right,10:right+a,30:right,5:x,20,10:a,30:left,5:x,40:right+a,40:right,5:x,30')].filter(Boolean).join(','),
  shots: { ...(title ? { 'art/title.png': 240 } : {}), ...every(760 + downs * 35, 45, 12, name) },
});

export const PLANS = {
  apitest: {
    runs: [
      { steps: '600', shots: { 'art/title.png': 20, 'art/screenshot-1.png': 600, 'art/screenshot-2.png': 45, 'art/screenshot-3.png': 110 } },
      { size: BIG, steps: '600', shots: { 'build/art-src/big-00045.png': 45, 'build/art-src/big-00075.png': 75, 'build/art-src/big-00110.png': 110, 'build/art-src/big-00600.png': 600 } },
    ],
  },
  breakout: {
    runs: [
      { steps: '60', shots: { 'art/title.png': 30 } },
      { bot: 'breakout', frames: 9000, every: 6, keep: 30 },
      // the key art: the full wall just after the serve, drawn at 4K
      { size: BIG, steps: '60,5:a,25,5:right,40', shots: { 'build/art-src/big-00070.png': 70, 'build/art-src/big-00100.png': 100, 'build/art-src/big-00130.png': 130 } },
    ],
    pick: {},
  },
  buffertest: {
    runs: [
      { steps: '600', shots: { 'art/title.png': 10, 'art/screenshot-1.png': 60, 'art/screenshot-2.png': 10, 'art/screenshot-3.png': 600 } },
      { size: BIG, steps: '60', shots: { 'build/art-src/big-00010.png': 10, 'build/art-src/big-00060.png': 60 } },
    ],
  },
  exolon: {
    runs: [{
      steps: `300,5:start,120,${rep(40, '24:right+x,6:right,20:right+a+x,10:right')}`,
      shots: { 'art/title.png': 240, 'build/art-src/title.png': 240, ...every(485, 60, 39) },
    }],
    pick: {},
  },
  hello_defold: {
    runs: [
      { steps: '600', shots: { 'art/title.png': 3, 'art/screenshot-1.png': 60, 'art/screenshot-2.png': 3, 'art/screenshot-3.png': 600 } },
      { size: BIG, steps: '60', shots: { 'build/art-src/big-00060.png': 60 } },
    ],
  },
  inputtest: {
    runs: [
      {
        steps: '60,8:a,8,8:b,8,8:x,8,8:y,8,8:up,8,8:right,8,8:down,8,8:left,8,8:l,8,8:r,8,8:start,8,8:select,60',
        shots: { 'art/title.png': 45, 'art/screenshot-2.png': 100, 'art/screenshot-3.png': 190, 'art/screenshot-1.png': 300 },
      },
      {
        size: BIG,
        steps: '60,8:a,8,8:b,8,8:x,8,8:y,8,8:up,8,8:right,8,8:down,8,8:left,8,8:l,8,8:r,8,8:start,8,8:select,60',
        shots: { 'build/art-src/big-00300.png': 300 },
      },
    ],
  },
  mansion: {
    runs: [{
      steps: '300,5:start,120,5:a,120,200:up,60,5:b,30,170:down,200:right,5:a,100,5:b,30,60:up,300:right,100:up,300:right,5:a,100,5:b,30,100:down,300:right,5:a,100,5:b,60',
      shots: { 'art/title.png': 240, 'build/art-src/title.png': 240, ...every(560, 40, 45) },
    }],
    pick: {},
  },
  particles: {
    runs: [
      { steps: '600', shots: { 'art/title.png': 30, 'art/screenshot-1.png': 330, 'art/screenshot-2.png': 90, 'art/screenshot-3.png': 600 } },
      { size: BIG, steps: '720', shots: every(120, 40, 16, 'big') },
    ],
  },
  pathfinder: {
    runs: [pathfinder(0, 'easy', true), pathfinder(1, 'normal'), pathfinder(2, 'hard')],
    pick: {},
  },
  planetoid: {
    runs: [{
      steps: `300,5:start,120,${rep(30, '6:right+a,6:right,6:right+up+a,6:right,6:right+a,6:right+down,6:right+down+a,6:right,6:a,6:up,6:right+a,6:right,6:left+a,6:left,6:right+a,6:right')}`,
      shots: { 'art/title.png': 240, 'build/art-src/title.png': 240, ...every(485, 50, 56) },
    }],
    pick: {},
  },
  proxytest: {
    runs: [
      { steps: '600', shots: { 'art/title.png': 2, 'art/screenshot-1.png': 60, 'art/screenshot-2.png': 2, 'art/screenshot-3.png': 600 } },
      { size: BIG, steps: '60', shots: { 'build/art-src/big-00060.png': 60 } },
    ],
  },
  unit4: {
    runs: [{
      steps: `300,5:start,120,5:a,120,${[rep(5, '4:up,14'), rep(14, '4:right,14'), rep(6, '4:up,14'), rep(10, '4:right,14'), rep(10, '4:down,14'), rep(10, '4:right,14'), rep(10, '4:up,14'), rep(10, '4:right,14')].join(',')}`,
      shots: { 'art/title.png': 420, 'build/art-src/title.png': 420, 'build/art-src/intro.png': 240, ...every(580, 36, 37) },
    }],
    pick: {},
  },
};
