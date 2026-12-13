# Design files

What the build takes from the design handoff of 13 December 2026. The full canvas (every screen, the
component sheets, the contrast sheet) is kept outside this repository.

| File                            | What it is                                                                                                                                                          |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fourteen-tokens.json`          | The token file as the designer wrote it: colour roles in light and dark, radii, spacing, shadows, the type list. The app's palette in `src/styles/` is made from it |
| `vectors/app-icon-1024.svg`     | The app icon: the crown on the dot board                                                                                                                            |
| `vectors/crown-dot-board-*.svg` | The crown as lit dots, for light, for dark, and in one colour                                                                                                       |
| `vectors/crown-small-*.svg`     | The plain crown drawn beside a name, at 16 to 24 points                                                                                                             |

## How the designer's step names map to the template's

The designer's file names its radius, spacing and shadow steps generically. The app uses the template's names.

| Kind    | In the file                         | In the app                                                                                               |
| ------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Radius  | 4, 8, 12, 16, 20, 24, 32, 9999      | `tag` 4, `chip` 8, `segment` 12, `control` 16, `panel` 20, `card` 24, `sheet` 32, `pill` and `full` 9999 |
| Spacing | 0, 4, 8, 12, 16, 20, 24, 32, 40, 56 | `space1` to `space10`: 4, 8, 12, 16, 20, 24, 32, 40, 48, 56 (48 is added; the app has no zero step)      |
| Shadow  | xs, sm, md, lg, xl                  | `hairline`, `card`, `active`, `toast`, `dialog`                                                          |

## Rules that come with the tokens

- The accent is for graphics: lit dots, ticks, the crown. It is never the colour of words. Words in the accent's
  family use `success`.
- The dot numerals are a drawing, used at 48 points and up: the week score, the crown, the wordmark, the icon.
  Every smaller number is set in the heading face.
- A state is never colour alone. It carries a word or a glyph.
- Icons are Lucide, at stroke width 2.
