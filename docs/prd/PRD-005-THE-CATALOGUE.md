# PRD-005: The catalogue

| Field    | Value                                                                                                                                                                                                                                                                    |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Status   | Written on the owner's picks (18 Dec 2026): Fourteen's own copy of wger's exercises, pictures, videos and food data, the coaches reading it over MCP, and calories per dish. Built on `feat/catalogue`                                                                   |
| Extends  | [PRD-001](PRD-001-FOURTEEN.md) to [PRD-004](PRD-004-THE-WEEK-AHEAD.md). Their decisions and rules stand. Where this page changes one, section 8 says so                                                                                                                  |
| Contract | The new route is below. The build moves it into [docs/api.md](../api.md)                                                                                                                                                                                                 |
| Delivery | One branch, one pull request, one merge. The server deploys on the merge; the app's part reaches phones **over the air**. No native change. Two new services in the same Railway project, set up from this repository (`catalogue/`) and from wger's published MCP image |
| Needs    | No change in Automatos. One connector and one credential in the owner's workspace (section 7)                                                                                                                                                                            |

## 1. What this adds

| #   | Story                               | Part | Ships                         |
| --- | ----------------------------------- | ---- | ----------------------------- |
| 1   | Fourteen's own copy of wger         | A    | A new service                 |
| 2   | The coaches read the catalogue      | B    | A new service and a connector |
| 3   | Calories per dish                   | C    | Server, and over the air      |
| 4   | The move pictures from our own copy | D    | One server setting            |

[wger](https://github.com/wger-project/wger) is an open-source (AGPL-3.0) workout and food manager. Its public site, wger.de, holds a catalogue anyone may copy: 988 exercises with English names, about 400 pictures, about 180 videos, 15 muscles, 12 kinds of kit and about three million foods with their nutrition values per 100 g (most from Open Food Facts). wger ships the commands that copy it into another wger and keep it in step (`sync-exercises`, `download-exercise-images`, `download-exercise-videos`, `sync-ingredients-bulk`). Each entry carries its own licence (CC-BY-SA 3 or 4, CC-BY 4, CC0; the food data ODbL), all of which allow copying, keeping and reuse, commercial use included, with the credit kept.

## 2. Rules that hold for all of it

PRD-002 section 3, PRD-003 section 2 and PRD-004 section 2 hold. And:

- **Nobody's data goes to wger.** The copy is filled from wger.de; nothing Fourteen holds about a person goes to it, to wger.de or to the MCP server. The coaches ask the catalogue about exercises and foods, never about a person.
- **Read-only.** The copy takes no sign-ups and no guests. The coaches reach it only through tools that read (section 4's list). Nothing the coaches do writes to it.
- **wger's text and pictures stay wger's.** A coach uses the catalogue for facts (a move's name, its muscles, its kit; a food's values) and writes its own words. A picture reaches a person only from the checked list (PRD-004 US-414) or from the moves library ([PRD-006](PRD-006-THE-MOVES-LIBRARY.md)), always with its credit, never from a coach. No video reaches a person.
- **The server writes every number; a model writes words** (R6). The calories of a dish are worked out by Fourteen's server from the catalogue's values, never written by a model.
- **Licences.** The copy runs wger unchanged, built from wger's own image. If wger's code is ever changed, the change is published (AGPL-3.0). The food data's credit (wger and Open Food Facts, ODbL) is shown wherever a figure from it is.

## 3. Part A: Fourteen's own copy of wger

### US-501: The copy runs, and keeps itself in step

A new service, **catalogue**, in the same Railway project as Fourteen's server, with its own Postgres. It is built from `catalogue/` in this repository: wger's published image (`wger/server`, pinned by version), and a small web server in the same container that serves the pictures and videos (wger serves them itself only in debug mode).

- **First start:** wger's own start-up (migrations, static files), then the exercises, their pictures and their videos from wger.de, then the food data from wger's published dump (one file, `ingredients.jsonl.gz`, not one request per food).
- **Every week:** the exercises, pictures and videos again; **every month:** the food data. A run that fails is logged and tried at the next one; the copy keeps serving what it has.
- **Settings:** no sign-up (`ALLOW_REGISTRATION=False`), no guests, the admin account wger's bootstrap makes is given an unusable password at every start, one account for the coaches' tool (a token, no password), `DJANGO_DEBUG=False`.
- **Public address:** `https`, Railway's. The catalogue is public data and the API's read routes are public on wger.de too.
- **Health:** wger's `/api/v2/version/` answers.

### US-502: Who checks it

`catalogue/README.md` says what the service is, its settings by name (never a value), how to run a sync by hand and how to tell it is in step (the exercise count against wger.de's). CI builds the image on a change to `catalogue/`.

## 4. Part B: the coaches read the catalogue

### US-503: The MCP server

A second new service, **catalogue-mcp**, runs wger's own MCP server (`ghcr.io/wger-project/mcp-server`, pinned by version) over Streamable HTTP:

- `MCP_AUTH=static_token`: every request carries a bearer token; the server calls the copy as the coaches' account.
- `MCP_TOOLS=exercises,equipment,nutrition`: the catalogue groups only.
- Its address to the copy is Railway's private network; its own address is `https`, Railway's.

### US-504: Trainer and Chef have the catalogue

In the owner's Automatos workspace, an MCP connector to catalogue-mcp, its credential holding the bearer token, given to **Trainer** and **Chef** only. The connector's allowed tools are the reading ones, and only them:

`search_exercises`, `search_exercises_batch`, `search_exercises_by_filter`, `get_exercise`, `list_categories`, `list_muscles`, `list_gym_equipment`, `get_gym_equipment`, `search_ingredients`, `search_ingredient_by_barcode`, `get_ingredient`, `list_ingredient_units`.

Every writing tool the server offers (nutrition plans, meals, diary, the profile) is left off the list, so no coach can call one. The server marks none of its tools read-only, so this list, not a hint, is what holds the coaches to reading; the writing tools could only ever reach the coaches' own empty account in the copy. Automatos fences what a tool answers as outside text, and the app's safety gate reads every coach's words before they are shown, as now.

- **Trainer** uses it to pick moves a person can do with their kit and for the muscles they name. A workout has no place for a catalogue number yet; that waits for its own change.
- **Chef** uses it to look up the foods in a recipe (section 5).

`docs/persona/README.md` says Trainer and Chef have this one tool; the other coaches have none. Both personas gain the lines in section 5 and section 8.

## 5. Part C: calories per dish

### US-505: A recipe carries its foods

An ingredient may carry the catalogue's number for its food and its weight in grams: `{ item, amount, food: { id, grams } | null }`. `food` is optional and `null` by default, so every recipe kept today stays valid, and a phone on an older update keeps working.

Chef's drafts (the book's recipe drafts, the week's dinners, a recipe from a fridge photo) look each ingredient up with `search_ingredients` and give its number and its grams. The server's draft words ask for it in fixed words. An ingredient with no amount ("salt and pepper to taste") needs none.

### US-506: The server works out the figure

`POST /v1/recipe-figures` (signed in, behind consent):

```json
{
  "serves": 2,
  "foods": [
    { "id": 12345, "grams": 200 },
    { "id": 678, "grams": 150 }
  ]
}
```

answers `{ "figure": { "kcal": 520, "protein": 38 } }` (a portion: the sum of each food's values per 100 g times its grams, divided by `serves`; kcal rounded to the nearest 10, protein to the nearest gram), or `{ "figure": null }` when any food cannot be found or has no values. At most 25 foods, grams 1 to 5000; anything else is 400 `invalid_request`.

- The server reads a food's values from the copy (`CATALOGUE_URL`) once and keeps them in its own table (`catalogue_foods`: id, energy and protein per 100 g, when read), read again after 30 days. Unset `CATALOGUE_URL` means every answer is `null` and nothing is called.
- The route never sees the recipe's words, the person's name or anything about them: only numbers.

### US-507: The app shows it

A recipe (in the book, a draft, the week's dinners, one that comes with the app) whose every ingredient with an amount carries a `food` shows one line under its title: **"About 520 kcal · 38 g protein a portion"**, and under it, small, **"Food data: wger, Open Food Facts (ODbL)"**. A recipe with any amount lacking a `food`, or a `null` figure, shows no line and nothing says why. The figure is asked once per recipe and kept with the query cache.

**Settings → Show calories on recipes**, on by default, kept on the phone only: off hides every line. Nothing is sent.

The six recipes that come with the app carry their foods, looked up by hand in Fourteen's own copy after its foods were in: a food's number in the copy is not its number on wger.de (the sync matches by uuid). Every ingredient of theirs with an amount has its food and its grams, in ordinary UK sizes. Since [PRD-007](PRD-007-THE-RECIPES-AND-WORKOUTS-LIBRARY.md) they are in the library on the server, where a test holds every recipe to the same rule (`src/book/library/__tests__/content.test.ts`).

## 6. Part D: the move pictures from our own copy

### US-508: Fourteen's server reads the copy

`WGER_BASE_URL` on Fourteen's server points at the copy instead of wger.de, once the copy serves pictures. The checked list and its pinned pictures (`server/src/moves/wger-moves.json`) are unchanged. wger's sync matches rows by uuid, not by number, so a number on wger.de is not promised to be the same in the copy. Checked on 18 Dec 2026: all ten listed numbers name the same move in the copy, and each pinned picture is among that move's pictures. A new move added to the list is checked in the copy the same way. Once this is set, wger.de is no longer called by Fourteen's server at all.

## 7. What Automatos needs

**No change.** Automatos's MCP connectors exist (an `https` endpoint, a workspace credential sent as a bearer, an admin's list of allowed tools, tools that write held for a person's yes). The owner, in his workspace:

1. Adds a credential holding catalogue-mcp's token (copied from Railway's variables for that service).
2. Adds the MCP connector: catalogue-mcp's `https` address plus `/mcp`, that credential, the allowed tools in US-504, agents Trainer and Chef.

## 8. What changes in the rules, the personas and the words

- **PRD-002 R9, "No calories … anywhere"**, becomes: no calories in any coach's words, no calorie target, no count of what a person ate, and no body measure anywhere. The app shows a dish's calories a portion, worked out by the server, and a person can hide them. `docs/safety.md` says the same.
- **Chef's persona** gains: "When you write a recipe, look each food up in the food catalogue and give its number and its grams. Never write a calorie figure yourself: the app shows it." Chef's existing lines (no calorie count for a person, no target, no number from a picture) stay. The shared rules are unchanged.
- **Trainer's persona** gains: "You can look moves up in the exercise catalogue. Use it for facts, write the steps in your own words."
- **`docs/persona/README.md`**: "Give the agent no tools" becomes "no tools, but Trainer and Chef have the catalogue (PRD-005)".
- **The privacy policy** (`server/src/legal/words.ts`) gains one line: recipes may show calories worked out from wger's food data; Fourteen sends wger nothing about anyone. The store forms do not change: nothing new is collected.
- **About → Licences** credits wger's catalogue and Open Food Facts.

## 9. Data, in one place

| Where                        | What                                                     | Kept                               |
| ---------------------------- | -------------------------------------------------------- | ---------------------------------- |
| The copy's Postgres          | wger's catalogue: exercises, foods, licences, credits    | In step with wger.de               |
| The copy's volume            | The pictures and videos                                  | In step with wger.de               |
| Fourteen's `catalogue_foods` | A food's number, energy and protein per 100 g, when read | Read again after 30 days           |
| The phone                    | Show calories on recipes; the figures in the query cache | Until the person changes or leaves |

## 10. The order of work

1. `catalogue/` and its CI; the copy on Railway from the branch, filled and checked against wger.de's counts.
2. catalogue-mcp on Railway, checked by listing its tools with the token.
3. The route, the table, the schema's `food`, the app's line and the switch, the personas, the words; tests.
4. The owner's connector (section 7). Then a recipe draft and a week's dinners on the real Chef, and a programme on the real Trainer, inside the draft time limit.
5. After the merge: `WGER_BASE_URL` to the copy, and the move pictures checked again.

## 11. What this page decides for itself

Each is my call until the owner says otherwise.

1. The copy and its MCP server are Fourteen's, in Fourteen's Railway project, not a part of Automatos.
2. One shared account for the coaches' tool (`static_token`), not a sign-in per person: the catalogue holds nothing personal.
3. Protein rides with calories, as the pick's wording had it; nothing else (no fat, no carbohydrate, no sugar).
4. A recipe missing one food shows no figure rather than a part figure.
5. Show calories on recipes is on by default, and hides everything when off.
6. Fourteen's server never matches a food by its name itself: the number comes from Chef, who looked it up.
7. wger's ingredient pictures are not copied.

## 12. Not on this page

- A person's own food diary, a calorie target or a count of what they ate: never (R9 as changed in section 8).
- Videos shown from the catalogue. (Pictures beyond the checked list are the moves library's, [PRD-006](PRD-006-THE-MOVES-LIBRARY.md).)
- Other coaches with the catalogue.
- Barcode scanning in the app.

## 13. Not checked

- How often Chef finds the right food among three million, most of them branded products, and how long seven dinners take with the lookups, inside the draft time limit. Tried on the real Chef before the owner's group sees it.
- The copy's size on Railway with the whole food set, and its monthly cost.
