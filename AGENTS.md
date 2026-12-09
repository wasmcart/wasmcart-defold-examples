# Making a Defold cart: notes for agents

For an agent building a Defold 1.14.0 game as a wasmcart cart (`.wasc`) from
this repo. A game is an ordinary Defold project (Lua, no wasmcart-specific
API); `build-cart.sh` builds its content with bob and packs it with the
prebuilt engine. If you move a project out of this repo, copy this file with
it. Adapted from the language-neutral guide,
[wasmcart docs/AGENTS-cart.md](https://github.com/wasmcart/wasmcart/blob/main/docs/AGENTS-cart.md).

## The loop

Setup once (the README's Quick start: `npm install --no-save wasmcart`, and
the two engines from the release `engine.lock` names into `engine/`). Needs
Node, Java 25, git, curl, rsync and zip. Then:

```bash
cp -r breakout my-game && rm -r my-game/art   # a starter; its pictures are Breakout's
# edit my-game/main/, my-game/game.project (title, display width/height) and
# my-game/game.json (what a launcher shows, below)

# 1+2. build the content and pack: -> my-game/my-game.wasc
ENGINE_DIR=$PWD/engine ./build-cart.sh my-game

# 3. check: what the cart still lacks (exit 0; --strict exits 1 for CI)
npx wasmcart check my-game/my-game.wasc

# 4. play it, and look at frames
npx wasmcart my-game/my-game.wasc                             # window, audio, gamepad
npx wasmcart my-game/my-game.wasc --frames 300 --shot out.png # headless: 300 frames, then a PNG
node tools/run-cart.mjs my-game/my-game.wasc --frames 300 --gpu each   # the cart's log, on GL and WebGPU
```

`build-cart.sh` prints the packer's warnings and, after the pack, its
checklist of what the cart lacks (wasmcart 0.47.0 or later). Read both.
A script error in the game shows in the cart's log, not at build time.

## What a launcher shows: `game.json` and `art/`

`<project>/game.json`, beside `game.project`:

```json
{ "manifest": {
    "title": "My Game",
    "description": "One or two sentences a player reads before starting it.",
    "author": "Your Name",
    "controls": ["dpad", "left_stick", "a", "b", "start"] } }
```

`controls` names exactly the pad parts the game reads (tokens: `dpad`, `a`,
`b`, `x`, `y`, `l`, `r`, `start`, `select`, `left_stick`, `right_stick`,
`left_trigger`, `right_trigger`, `l3`, `r3`); a host drawing on-screen
controls draws those. `[]` is a game played by touch or mouse alone. The
cart's width and height come from `game.project`.

`<project>/art/` is packed as the cart's pictures. Launchers,
play.wasmcart.org, ES-DE and RetroArch show them with no scraping; a cart
without them is a blank tile. Full guide:
[wasmcart docs/art.md](https://github.com/wasmcart/wasmcart/blob/main/docs/art.md).

| file in `art/` | shape | size |
|---|---|---|
| `icon.png` | square, no text, subject in the centre 80% circle | 512 x 512 (min 256) |
| `cover.png` / `.jpg` | portrait 2:3, the game's name on it, large | 600 x 900 or more |
| `screenshot-1.png` ... | real play, 3 to 6 of them | the cart's resolution |
| `background.jpg` | 16:9 key art, no text, a calm area for the logo | 1920 x 1080 |
| `logo.png` | the name, transparent, wider than tall | 1280 wide |
| `title.png` | the title screen as the game shows it | the cart's resolution |

- Screenshots and the title come from the running cart, never mock-ups:
  `npx wasmcart my-game/my-game.wasc --frames 600 --shot my-game/art/screenshot-1.png`.
  To get past a title screen, `tools/screenshot.mjs` takes a pad script:
  `node tools/screenshot.mjs my-game/my-game.wasc my-game/art/screenshot-2.png --frames 900 --input 60:start,300:a`.
  Then build again so the cart carries them.
- Label the screenshots in `art/art.json`:
  `{"cover":"cover.png","screenshots":[{"path":"screenshot-1.png","label":"The first serve"}]}`.
  With an art.json, name every file there: it replaces the by-name lookup.
- Icon, cover, background and logo are drawn or rendered art, made from the
  game's own assets and look. `node tools/make-art.mjs my-game` (ImageMagick 7)
  draws a `cover.png` from `art/play.png` with the game's name on it.
- The examples' art.json files name a `screenshot.png` that is
  `docs/screenshots/<name>.png`, copied in at pack time. A copied example's
  `art/` is that example's: delete it and make the game's own. Never commit
  placeholder images: whatever is in `art/` ships.

## A cart is not done until

- [ ] it carries its art: `icon`, `cover`, 3 to 6 labelled `screenshots`
      (and ideally `background`, `logo`, `title`)
- [ ] `game.json` has `title`, `description`, `author` and `controls`
- [ ] `npx wasmcart check my-game/my-game.wasc` shows no `[ ]` or `[!]` lines
- [ ] you have LOOKED at frames from the packed `.wasc`, on GL and on WebGPU
- [ ] every screen, menus included, plays on a gamepad alone

## Defold specifics

- **Gamepad first.** Bind actions in the input binding's gamepad triggers:
  wasmcart A is `gamepad_rpad_down`, B `gamepad_rpad_right`, X
  `gamepad_rpad_left`, Y `gamepad_rpad_up`, START `gamepad_start`, the d-pad
  `gamepad_lpad_*`, the sticks `gamepad_lstick_*` / `gamepad_rstick_*` (README,
  "Gamepad"). Keyboard and mouse are extras. The host draws any on-screen
  pad: never draw one.
- **Time.** `dt` is exactly 1/60 s per host frame.
- **Saves.** `sys.save` / `sys.load` go to the cart's save block, which the
  host persists. There is no other file access.
- **Shaders** must compile to WGSL as well as GLSL ES for a dual GL and
  WebGPU cart; one that does not builds as a GL cart, and the build says so.
- **Native extensions** (C++) need the wasmcart-defold SDK
  (`WASMCART_DEFOLD_SDK`); browser-only extension code has no cart path.
- Use Defold 1.14.0 (editor or bob), the release the engine is.

## References

- [README](README.md): quick start, building, testing on both hosts, gamepad map
- [wasmcart-defold](https://github.com/wasmcart/wasmcart-defold): the engine and its SDK
- [wasmcart SPEC.md](https://github.com/wasmcart/wasmcart/blob/main/SPEC.md),
  [docs/art.md](https://github.com/wasmcart/wasmcart/blob/main/docs/art.md),
  [docs/input.md](https://github.com/wasmcart/wasmcart/blob/main/docs/input.md)
