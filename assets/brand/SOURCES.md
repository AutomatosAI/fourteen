# Brand asset sources

The app icon (`icon.png`, `icon-dark.png`), the Android adaptive icon (`adaptive-icon.png`) and the
splash image (`splash.png`). `src/config/__tests__/brand-assets.test.ts` reads each PNG's header and
checks the files against `app.json`.

## Source

The vectors in `docs/design/vectors/`:

- `app-icon-1024.svg`: the app icon, the crown drawn in lit dots on a board of unlit dots, on
  Fourteen's near-black ground `#0A0A0B`. Both icons and the adaptive-icon foreground come from it.
- `crown-dot-board-dark.svg`: the crown on its own board, with no ground, for the splash.

The light and the dark icon are the same art on the same ground: Fourteen uses `#0A0A0B` in both
modes (`app.json`: the adaptive icon's `backgroundColor`, the splash's `backgroundColor` and
`dark.backgroundColor`; `src/release/__tests__/settings/identity.ts`, `brand`).

## What the tests require

- `icon.png`, `icon-dark.png`: 1024x1024, 8-bit RGB (colour type 2), no alpha channel and no
  `tRNS` chunk (ITMS-90717), first pixel `#0A0A0B`.
- `adaptive-icon.png`: 1024x1024, 8-bit, with alpha (colour type 4 or 6), first pixel transparent.
- `splash.png`: with alpha (colour type 4 or 6); drawn 220 points wide (`imageWidth`).
- `adaptive-monochrome.png` (1024x1024) and `notification-icon.png` (96x96): 8-bit RGBA, white
  wherever a pixel is not fully transparent, first pixel transparent, and byte for byte what
  `scripts/draw-android-icons.mjs` draws.
- No other PNG in this folder.

## How the files were produced

Each PNG is a screenshot of its vector in headless Chromium (the `chrome-headless-shell` build
1200 that Playwright installs), with no editing afterwards. The vector is placed in a small HTML
page by an `<img>` tag at the size below, and the page is captured at the size of the file.

| File                                         | Vector                                  | Page                                     |
| -------------------------------------------- | --------------------------------------- | ---------------------------------------- |
| `icon.png`, `icon-dark.png` (the same bytes) | `app-icon-1024.svg` at 1024x1024        | 1024x1024, the vector fills it           |
| `adaptive-icon.png`                          | `app-icon-1024.svg` at 740x740, centred | 1024x1024, transparent around the vector |
| `splash.png`                                 | `crown-dot-board-dark.svg` at 660x660   | 660x660, transparent                     |

The adaptive icon's art is 740 pixels of 1024 so that the crown sits inside Android's safe zone
(the middle two thirds); the launcher's mask cuts into the board of unlit dots, never the crown.
Its transparent surround shows `app.json`'s `backgroundColor`, the same `#0A0A0B` as the board.

```sh
SHELL_FLAGS="--no-sandbox --disable-gpu --hide-scrollbars --virtual-time-budget=5000"
chrome-headless-shell $SHELL_FLAGS --window-size=1024,1024 --screenshot=icon.png file://$PWD/icon.html
chrome-headless-shell $SHELL_FLAGS --default-background-color=00000000 --window-size=1024,1024 \
  --screenshot=adaptive-icon.png file://$PWD/adaptive-icon.html
chrome-headless-shell $SHELL_FLAGS --default-background-color=00000000 --window-size=660,660 \
  --screenshot=splash.png file://$PWD/splash.html
cp icon.png icon-dark.png
```

sha256, as committed:

- `icon.png`, `icon-dark.png`: `2624167922913e202ca2be9b562ea360051fc7d1fbe10dff685c65dd8e38f86a`
- `adaptive-icon.png`: `b074b5b80fbef0bb458e3b1623b6933219c95ffb0c0c7b2d7e9dbdcd0af36ab0`
- `splash.png`: `f64969a1942c93e9a315138db8b28ce5dc1fdcd6561609f2c8d7b1fcf8e29d5d`

Another machine's Chromium may draw the dots' edges a shade differently, so a re-run can give
other bytes; the tests check the sizes, the colour types and the first pixel, not a hash.

## The Android silhouettes

`adaptive-monochrome.png` is the adaptive icon's monochrome layer (Android 13 themed icons:
`android.adaptiveIcon.monochromeImage`). `notification-icon.png` is the small icon Android draws in
the status bar for the daily question and the pushes (`expo-notifications`' plugin `icon`, tinted
`#FF5F1F` by its `color`). Android draws both from their alpha alone, so each is the crown's lit
dots in white on transparent, with no board.

They are not screenshots. `scripts/draw-android-icons.mjs` reads the lit dots (the circles filled
with the accent) of `docs/design/vectors/crown-dot-board-dark.svg` and draws them, 4x4
supersampled, with Node's built-ins only:

| File                      | Size      | Art                                      |
| ------------------------- | --------- | ---------------------------------------- |
| `adaptive-monochrome.png` | 1024x1024 | 740 pixels, centred (the same safe zone) |
| `notification-icon.png`   | 96x96     | 88 pixels, centred                       |

```sh
node scripts/draw-android-icons.mjs
```
