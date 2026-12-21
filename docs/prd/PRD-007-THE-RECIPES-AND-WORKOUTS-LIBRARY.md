# PRD-007: The recipes and workouts library

| Field    | Value                                                                                                                                                                                                                                                                                                                          |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Status   | Written on the owner's pick (20 Dec 2026): recipes and workouts to scroll without asking a coach, written once by Chef and Trainer and kept as data on Fourteen's server. Built on `feat/recipes-workouts-library`                                                                                                             |
| Extends  | [PRD-002](PRD-002-EVERY-DAY.md) (US-204 and US-205: workouts, recipes and the book), [PRD-005](PRD-005-THE-CATALOGUE.md) (an ingredient's food, and the figure) and [PRD-006](PRD-006-THE-MOVES-LIBRARY.md) (a workout's move opens its page). Their decisions and rules stand. Where this page changes one, section 6 says so |
| Contract | The routes are below and in [docs/api.md](../api.md), "The recipes and workouts library"                                                                                                                                                                                                                                       |
| Delivery | One branch, one pull request, one merge. The server deploys on the merge; the app's part reaches phones **over the air**. No native change, no new dependency: the fingerprint stays the same                                                                                                                                  |
| Needs    | No change in Automatos and no new setting. The figures read the copy at `CATALOGUE_URL`, which PRD-005 set; without it the library is there with no figures                                                                                                                                                                    |

## 1. What this adds

| #   | Story                                             | Ships                    |
| --- | ------------------------------------------------- | ------------------------ |
| 1   | The library on Workouts and Recipes               | Server, and over the air |
| 2   | One of them, to start, save or report             | Server, and over the air |
| 3   | Calories and protein on every recipe's row        | Server, and over the air |
| 4   | The library is data, and grows with no app update | Server only              |
| 5   | More of a workout's moves open their page         | Server only              |

Until now a person who had saved nothing saw fourteen starters, eight workouts and six recipes written into the app's code, and anything else meant asking a coach. wger, whose copy gives Fourteen its moves and foods, has no recipes or workouts to share: its routines and nutrition plans are each person's own. So Chef and Trainer wrote them once, for everyone: **40 recipes and 20 workouts**, kept on Fourteen's server beside the fourteen. A person scrolls them without a chat, a wait or a turn from their day's limit.

## 2. Rules that hold for all of it

The rules of PRD-002, PRD-005 section 2 and PRD-006 section 2 hold. And:

- **It says who wrote it.** The list carries the coach's AI caption ("Written by AI · Chef"), and so does each item's page; one that came with the app says "Comes with the app" on its row and its page. Anything a coach wrote can be reported from its page (FR-14).
- **Nobody edits a coach's words.** An item is the coach's own answer, asked for through Automatos. One that needs changing is asked for again, and the new answer takes the old one's place. The fourteen are word for word as they were in the app.
- **An item is held to a draft's rules.** It fits the book's schema (`server/src/book/content.ts`): no calories, no body measure and no weight to lift in its words. The phone puts each title, and each item when it is opened, through its safety gate before it is shown or kept (`src/book/screen-content.ts`). A test holds every item in the server's migrations to all of it, and to no alcohol, no kilos and a food for every ingredient with an amount (`src/book/library/__tests__/content.test.ts`).
- **The server works out every number.** No item holds a figure. A recipe's calories and protein a portion come from its foods' values (PRD-005 US-506): never a target, and never a count of what anyone ate.
- **Nothing about a person.** The library is the same for everyone. Reading it sends nothing of the person's, and which item they opened is neither kept nor logged (the request log has a route's pattern, never its address).
- **Behind sign-in and consent**, as the book is. No group is needed.

## 3. The stories

### US-701: The library on Workouts and Recipes

**Coaches → Workouts** ends with **Workout library** and **Coaches → Recipes** with **Recipe library**, under the person's own and the group's book. Recipes are in a card for each meal (Breakfast, Lunch, Dinner, Snacks, Drinks) and workouts in one for each kit (No kit, A band, Dumbbells, A gym), each card with how many it holds. Pills narrow the list: **Meal** for recipes, **Focus** and **Kit** for workouts, each offering only what the library has. A row says "15 min · Serves 2 · 540 kcal · 24 g protein", or "20 min · Legs".

- The library and the book are read apart: while one loads or fails, the other is there to use. After a failed refresh, one line over the lists says the phone is showing what it holds.
- The list, and each item opened, are kept in the phone's encrypted cache for a day (`src/api/query-keys.ts`, `bookLibrary`), so a workout opened at home can be followed at a gym with no signal. Leaving a group leaves them: they are about no group. The fourteen used to be in the app itself and opened with no signal at any time; now a phone that has not read them in the last day needs one, as it does for the book.
- The fourteen are no longer in the app's code: `src/book/starters/` is gone.

- [ ] Nothing here is a coach turn: scrolling, opening, starting and saving ask no coach
- [ ] A row the phone cannot read, or whose title its safety gate holds back, is left out and the rest are shown

### US-702: One of them, to start, save or report

A row opens the page the book's items have: the title, who wrote it, **Start the workout** for a workout, what it holds, then **Save to my book** and, for one a coach wrote, **Report this**.

- **A saved one still says who wrote it.** Saving is `POST /v1/book`, as for a draft. The server keeps the writer when the library holds that very content as theirs; a changed one is kept with no writer.
- **The check-in.** Each workout in the library has the kind of check-in its finish offers first: a run for the walk-run, yoga for mobility. A copy saved from it is told by its title.
- **A report** keeps the item's words and names the coach. It needs no group, and there is no author to block.
- One the library no longer has says so, with the way back, though the phone may still hold it from before.

### US-703: Calories and protein on every recipe's row

With **Show calories on recipes** on (Settings, PRD-005 US-507), each recipe's row has its figure and one line under the list credits the food data. The list has every figure at once, so the values are read ahead of it: a job asks Fourteen's copy of wger for the library's foods every ten minutes, only the ones never read or not read for 30 days (`server/src/catalogue/library-foods.ts`). The list works out each figure from the values kept, however old, and never waits on the copy. A recipe with a food that has no value has no figure, never a part of one. The page asks for its figure as every recipe's does.

### US-704: The library is data, and grows with no app update

One table, `book_library`, made and filled by a migration: an id that never changes and starts with who wrote it, who that is, what it is for (a recipe's meal; a workout's kit, focus and check-in) and the content. More are added by another migration, so a pull request holds every word before a person reads it (`server/README.md`, "Adding to the recipes and workouts library", has the steps). A coach's new version of an item is a new item with an id of its own, and the old one is taken out: a report is kept by the item's id, once a person, so an id never comes to name other words. A phone shows them the next time it reads the list.

- [ ] The server's tests read every row with the book's reader, and the phone's tests with the phone's, so an item neither can show fails before it ships

### US-705: More of a workout's moves open their page

PRD-006 US-605 opens a move's page from a workout when the checked list or the same name says which move it is. Trainer writes "Squats" or "Lying knee hug"; wger's names are "Slow Squat" and "Knee to Chest Stretch". A second list read by eye, `server/src/library/other-names.json`, gives 69 such names to 49 of the library's moves. Each row was checked against the move's own page: the same move, with steps or a picture that show how, and no other owner's mark on the picture. A name with no such move has no row and stays plain text: no link is better than a wrong one. Of the 127 different move names in the library's workouts, 95 open a page (29 without this list), read against the copy on 21 Dec 2026.

## 4. Contract

- `GET /v1/book/library` → `{ "recipes": [{ "id", "title", "by", "minutes", "serves", "course", "figure": { "kcal", "protein" } | null }], "workouts": [{ "id", "title", "by", "minutes", "kit", "focus", "checkIn" }] }`.
- `GET /v1/book/library/{id}` → `{ "item": { "id", "by", "content", "checkIn" } }`; `404 item_not_found` for one it does not have.
- `POST /v1/book`: `by` is kept as claimed, `"app"` included, when the library holds that content as theirs.
- `POST /v1/reports` takes `{ "target": { "type": "library", "id" }, "reason", "note"? }`.
- `POST /v1/moves/lookup`: a move's `library` also reads the list of other names (US-705). Its shape is unchanged.

An app from before this page keeps its fourteen and calls none of the new routes.

## 5. Licences and privacy

- The recipes' and workouts' words are Chef's and Trainer's, not taken from wger. The foods' values are wger's, most of them from Open Food Facts (ODbL), credited under the list and on each recipe as they were (PRD-005).
- Nothing new about a person is collected, sent or kept. A report of an item is kept as every report is, for the same time. The privacy policy and the store forms do not change.
- `book_library` holds nothing about a person: leaving a group and delete all have nothing to remove (`server/src/__tests__/erase.test.ts` lists it so).

## 6. What this changes in the pages before it

- **PRD-002** US-204 and US-205: the eight workouts and six recipes that came with the app are now in the library, on the server, with the coaches' beside them.
- **PRD-005** US-507: the starters' file and its test are gone. Their foods and grams went with them into the library, and `src/book/library/__tests__/content.test.ts` holds every item to the same rule.
- **PRD-006** US-605: a name that is not on the checked list is looked for on the list of other names, then among the library's own names. Section 7's "Chef still writes recipes" stands.

## 7. Not on this page

- A search by words in the recipes or the workouts: the meal, focus and kit pills narrow them.
- Pictures of the recipes.
- Changing an item before it is saved, and sharing one with a group before it is in the person's book.
- The coaches knowing what is in the library, or offering one from it in a chat.
- Adding an item without a pull request.

## 8. Not checked

- On a phone: how the lists scroll and read in each look and at the largest text size, and the pills' sideways scroll. A device check.
- The figures on the live server: the job has not run there yet. The 157 foods the recipes name were each read from the copy on 21 Dec 2026 with both values, so all 46 recipes have a figure once it has, within about ten minutes of the deploy.
