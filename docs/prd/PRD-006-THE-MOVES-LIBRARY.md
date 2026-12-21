# PRD-006: The moves library

| Field    | Value                                                                                                                                                                                                    |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Status   | Written on the owner's pick (20 Dec 2026): browse Fourteen's own copy of wger in the app, with its pictures, without a coach. Built on `feat/moves-library`                                              |
| Extends  | [PRD-004](PRD-004-THE-WEEK-AHEAD.md) (US-414, pictures of the moves) and [PRD-005](PRD-005-THE-CATALOGUE.md) (the copy). Their decisions and rules stand. Where this page changes one, section 6 says so |
| Contract | The routes are below and in [docs/api.md](../api.md), "The moves library"                                                                                                                                |
| Delivery | One branch, one pull request, one merge. The server deploys on the merge; the app's part reaches phones **over the air**. No native change, no new dependency: the fingerprint stays the same            |
| Needs    | No change in Automatos. No new setting: the library reads the copy at `CATALOGUE_URL`, which PRD-005 set                                                                                                 |

## 1. What this adds

| #   | Story                                   | Ships                    |
| --- | --------------------------------------- | ------------------------ |
| 1   | The moves library, to browse and search | Server, and over the air |
| 2   | The server keeps the library            | Server only              |
| 3   | One move, with its picture              | Server, and over the air |
| 4   | Where the pictures come from            | Server only              |
| 5   | A workout's move opens its page         | Server, and over the air |

Until now a person saw a move's picture and steps only for the ten moves of the checked list (`server/src/moves/wger-moves.json`, PRD-004 US-414), and only inside a workout. Fourteen's own copy of wger (PRD-005) holds 988 moves with English names, 383 pictures and 178 videos. The library puts every one of those moves in the app, to scroll and search without asking Trainer: no AI is involved anywhere in it.

## 2. Rules that hold for all of it

PRD-004 section 2 and PRD-005 section 2 hold. And:

- **The app never calls wger or the copy.** It calls Fourteen's server, which reads the copy at `CATALOGUE_URL` through the one bounded GET (`server/src/moves/transport.ts`: https only, public addresses only, a time limit, a size cap, no redirect), held to the copy's own origin. With `CATALOGUE_URL` not set, the library is empty and nothing is read.
- **Everything from the copy is untrusted.** Each answer is read with zod, each exercise on its own, so one that cannot be read takes no other with it. Names, muscles, kit and steps are made plain text (`server/src/moves/words.ts`); the steps are used whole or not at all, by the book's word rules; a name the book refuses leaves the move out. On the phone, each name, muscle, kit and step goes through the safety screen before it is shown (`src/book/screen-content.ts`), as a workout's steps do.
- **Licences only from the fixed list** (`server/src/moves/licences.ts`: CC-BY-SA 3, CC-BY-SA 4, CC-BY 4, CC0, ODbL). A move's English words (its name and steps) under any other licence leave the move out of the library; a picture under any other licence is not used.
- **No picture wger marks as made by a model.** A picture's address is used only on the copy's own origin (`server/src/moves/wger.ts`, `pictureUrl`); one on another host or port is refused when it is read and again when it is asked for.
- **Credit wherever wger's work is shown.** Under a picture: "Picture: {author}, {licence}"; under the steps: "Steps: {author}, {licence}"; a move with no steps: "Words: {author}, {licence}" under its name. A tap opens the sheet that already exists (`src/moves/MoveCredit.tsx`). Under the list, one line says the moves are from wger.de, each under its own licence.
- **Nobody's data goes to the copy.** The server sends it a page's offset and a picture's address, nothing else. A search is the person's own words: it goes to Fourteen's server in a body, not in an address, and is neither kept nor logged.
- **Behind sign-in and consent**, as `/v1/moves/*` are now.

## 3. The stories

### US-601: The moves library, to browse and search

**Coaches → Workouts** gains **Browse the moves**, under Ask Trainer. It opens **Moves**: a search field, then two rows of pills, **Muscle** and **Kit** (Any first), then the moves by name, 40 at a time, each with its muscles, its kit and "Picture" when it has one, and **Show more** under them.

- The search finds the words anywhere in a name, whatever their capitals and spaces; the typing settles for a moment before it is asked. A muscle matches a move that works it mainly or besides.
- A list with nothing in it says "No moves match" when the person narrowed it, and "The moves library isn't ready yet" when they did not.
- While the first page loads the screen says so; when it fails, the error with Try again. A next page that fails keeps what is shown, with Try again under it.
- Nothing of the library is kept on the phone past the session's memory: it is a thousand moves to browse, read again when it is opened (`src/api/query-keys.ts`, `library`).

- [ ] Search, the muscle and the kit narrow the list together; a `%` or `_` in the search is a character, never a pattern
- [ ] No coach, no AI caption, nothing opened from wger's words (`src/library/__tests__/wiring.test.ts`)

### US-602: The server keeps the library

A job with the minute's jobs reads the copy one page of 50 exercises a run (`GET /api/v2/exerciseinfo/?limit=50&offset=…&ordering=id`, and the licence names), so a round of about a thousand moves takes some twenty minutes, and starts again about once a week. Each exercise is kept in `library_moves` as it may be shown (section 2). At a round's end, a move the copy no longer gives, or now gives under words or a licence that may not be shown, is deleted, with any picture no move uses.

- One server reads at a time: a claim in `library_reads` (one row), as the pictures' job claims in `move_fetches`. A server that stalled past its claim changes nothing when it writes late: each write names the page and round it claimed.
- A page that fails leaves what is kept and is read again ten minutes later; after a day when the copy turned the call away (401, 403, 429, a 5xx). Logged by its kind and offset only (`library.read_failed`). A first page with no exercises at all is a failure too, never an empty copy.
- A round that kept no move, or fewer than half the moves held, deletes nothing: a copy that answers but gives far less than before (a short licence list, a change of shape) has gone wrong, and the library stays as it was. Logged with the number kept (`library.read_short`); a full round logs it too (`library.read`).
- The search, the filters and one move answer from what is kept: no route waits on the copy, but opening a move whose picture is not kept yet (US-604).

### US-603: One move

Opening a move shows its name, **Works**, **Also works**, **Kit** ("None listed" when wger lists none), then its picture with its credit and its numbered steps with theirs, drawn by the same view a workout's move uses (`src/moves/MoveHelpView.tsx`), whole, on a light ground in every look. A move the library no longer has says so.

### US-604: Where the pictures come from

The checked list's pictures are copied ahead by their job (PRD-004 US-414) because a workout's moves must have theirs at a gym with no signal. The library's 383 are different: a person opens a few, never all. So **the server reads a library picture from the copy the first time anyone opens its move**, checks it (a whole JPEG or PNG of the type its header says, at most 1 MiB and 800 pixels a side: `server/src/moves/picture.ts`), keeps it in `library_pictures` by wger's uuid for it, and serves it from there for everyone after, through the route the checked list's pictures use (`GET /v1/moves/pictures/{id}`, behind sign-in and consent). This was chosen over copying every picture ahead because the copy is Fourteen's own service, so a first read is quick and costs wger.de nothing; and it keeps the job to one call a minute. A picture the copy cannot give leaves the move without one, logged (`library.picture_failed`), and it is asked for again next time.

Which picture: the exercise's main one, else the first, that wger does not mark as made by a model and whose licence is on the list. **Nobody looked at these by eye**, unlike the checked list's: the owner chose to show the copy's pictures (20 Dec 2026). A picture a person reports as wrong is a server change: a later round drops what wger drops.

- [ ] Every picture and every steps text shown has its credit, and a test fails on a credit with no licence
- [ ] A picture made by a model, under another licence, or on another host is never read or shown

### US-605: A workout's move opens its page

`POST /v1/moves/lookup` (PRD-004 US-414) gains `library` on each move: the library's number for the move the name means, or `null`. A name on the checked list means the exercise the list gives it; any other means a library move of the same name, compared as the list compares names (trimmed, one space, lower case), never one that is only near ([PRD-007](PRD-007-THE-RECIPES-AND-WORKOUTS-LIBRARY.md) US-705 puts a second list between the two: the moves' other names); of two of one name, the one with a picture, then the lower number. A name with a library move and nothing kept from the checked list is now in the answer, with `picture` and `steps` `null`.

On a workout's page (the book, a programme's session), a move the library has shows its name as a link, which opens its page. An older phone reads the new field as nothing; an older server sends none, and the names are plain as before.

## 4. Contract

- `POST /v1/moves/library/search` `{ "search": "squat" | null, "muscle": "Quads" | null, "kit": "Barbell" | null, "from": 0 }` (each optional; `search` up to 60 characters, `muscle` and `kit` 1 to 60, `from` 0 to 5,000) → `{ "moves": [{ "id", "name", "muscles", "kit", "picture": true }], "next": 40 | null }`.
- `GET /v1/moves/library/filters` → `{ "muscles": ["Abs", …], "kit": ["Barbell", …] }`, each once, in order.
- `GET /v1/moves/library/{id}` → `{ "move": { "id", "name", "muscles", "also", "kit", "picture": { "id", "width", "height" } | null, "steps": [...] | null, "credit": { "picture": { "author", "licence", "licenceUrl" } | null, "words": { … }, "source" } } }`; `404 not_found` for a move it does not have.
- `GET /v1/moves/pictures/{id}` serves a library picture as it serves the checked list's.
- `POST /v1/moves/lookup`: each move gains `library` (US-605).

## 5. Licences and privacy

- wger's exercise data is under each entry's own licence (PRD-004 US-414); the copy runs wger unchanged (PRD-005). The pictures are kept and served unchanged, with their credit, as their licences allow. About → Licences already credits wger and the five licences.
- Nothing new is collected, sent or kept about a person. A search's words reach Fourteen's server only, are not kept, and the server's request log never holds a body (`server/src/http/request-line.ts`). The privacy policy and the store forms do not change.
- The three new tables hold nothing about a person: leaving a group and delete all have nothing to remove (`server/src/__tests__/erase.test.ts` lists them so).

## 6. What this changes in PRD-004 and PRD-005

- PRD-005 section 2, "A picture or a video reaches a person only from the checked list", becomes: a picture reaches a person from the checked list (in a workout) or from the moves library (this page), always with its credit, never from a coach. Section 12's "Pictures or videos shown from the catalogue beyond the checked list" is now pictures only: **videos** stay out.
- PRD-004 US-414 is unchanged for workouts: the checked list still names the one picture of a move a workout shows. The library is the wider surface, and its pictures were not looked at by eye.

## 7. Not on this page

- Videos (178 in the copy): not shown.
- Adding a library move to a workout, or Trainer drawing on the library's numbers: a workout has no place for a catalogue number yet (PRD-005 US-504).
- Recipes from the copy: wger's catalogue holds foods and their values, not recipes; Chef still writes recipes (PRD-005), and PRD-007 has a library of them.
- Moves in other languages.

## 8. Not checked

- On a phone: the list's scrolling with a thousand moves a page at a time, the pills' sideways scroll, and how the first open of a move feels while its picture is read. A device check.
- How many of the copy's 383 pictures pass the checks in section 2, and how many of its moves have English words under a listed licence: read once the first round has run, from the counts.
