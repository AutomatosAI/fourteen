# PRD-008: Depth

| Field    | Value                                                                                                                                                                                                               |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Status   | Written from the owner's pick of the depth design (Dec 2026). Built on `feat/depth`                                                                                                                                 |
| Extends  | [PRD-001](PRD-001-FOURTEEN.md) (the look and its rules). A drawing change: every behaviour, every word and every "Who sees this" line stays                                                                         |
| Delivery | One branch, one pull request, one merge; the app's part reaches phones **over the air**. No native change, no new dependency: the fingerprint stays the same, and so do the icon, the launch screen and the widgets |

## 1. What this changes

Fourteen's screens were flat. Now light falls from straight above: what you press stands up, what holds something is sunk, and what counts is lit.

| #   | Part                                                      | What it does                                                                                                                                         |
| --- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Keys (buttons, icon buttons, pills)                       | Stand off the page; held down they sink 2 pt. One that is off lies flat with a dashed line                                                           |
| 2   | Wells (fields, switches, segmented controls, the tab bar) | Sunk into the page; the chosen part is a key that slides along the well                                                                              |
| 3   | The bar at the foot                                       | One bar for the tabs and what sits above them (Today's drink key, a chat's message box). A place not chosen is its icon; the chosen one has its name |
| 4   | Lamps (dot numerals, the week, bars, rings)               | A dot not counted is a hole; one that is counted is lit and glows a little                                                                           |
| 5   | The workout player                                        | A raised dial with the time left as an arc in a groove; the count in dots. The keys sit on the bar at the foot                                       |
| 6   | The race and the league                                   | Each line ends in a circle with an initial, so no line is told by colour alone                                                                       |
| 7   | A Yes to "Dry today?"                                     | The day lights, then the score changes, then the card                                                                                                |

## 2. Rules

- **Tokens only.** The depth values live in `src/styles/tokens/depth-source.ts` (the design's numbers) and `depth.ts`, one set for each look, light and dark: surface fills, the lit pairs and three shadows. No component writes a colour or a shadow.
- **Contrast is measured, not judged.** Words are at least 4.5 to 1 and marks 3 to 1 on the page, a card and a well, in all eight pairs of look and scheme (`src/styles/__tests__/contrast.test.ts`, `src/styles/tokens/__tests__/depth.test.ts`). A switch's thumb on its "off" well is the one pair under 3: it is told by its side, by the line round the well and by the state VoiceOver reads.
- **Never told by depth alone.** A chosen pill has a tick, a control that is off a dashed line, a person's own line its filled circle.
- **Reduce Motion.** Nothing slides, sinks, fills or fades: each is drawn at its end at once. Numbers for all of it are in `src/ui/key-motion.ts`.
- **A bar or a ring fills once**, the first time it is seen while the app is open (`src/charts/first-seen.ts`).
- **Every touch is 44 pt or more**, and the words grow with the phone's text size as they did.

## 3. Where the app differs from the design

- The light page and card are the design's; the ink for a light "success" is Fourteen's own darker orange, as the design's page made the old one too faint for words.
- The title of a pushed screen is 20 pt.
- The message box keeps the height it had.
- On a phone narrower than 360 pt the chosen tab's name is one size smaller.
- A race of more people is drawn taller so every circle fits; past about eleven lines (fewer at large text) none has one, and the legend shows the plain marks.
- The league's chart has the same circles as the race; a person's own line has no fill under it on either.

## 4. Files

`src/ui/KeyPress.tsx` is the one pressable that sinks; `SlidingKey.tsx` the chosen part of a well; `Foot.tsx` the bar at the foot, and `foot-shelf.ts` who holds the shelf above the tabs. `src/charts/Lamps.tsx` draws holes, lamps and troughs from `lamps-model.ts`. `src/workouts/Dial.tsx` draws the dial from `dial-model.ts`.
