# The link between the iPhone and the watch

What crosses between Fourteen on the iPhone and Fourteen on the Apple Watch, and nothing else does (PRD-009 US-907 to US-910; the watch standard's W7 and W8). The two sides are built apart and meet here.

- **On the iPhone:** `src/watch/messages.ts` (the envelope, reading and writing), `messages-bodies.ts` (each message's fields), `messages-workout.ts` (a workout and the player) and `messages-rules.ts` (what is done with a message).
- **On the watch:** the same, in `targets/watch/Core/Sources/FourteenCore/Messages*.swift`.
- **What holds them together:** `src/watch/contract/*.json`, read by the tests of both. `messages.json` has an example of every message, `refused.json` what must be dropped and why, `rules.json` the figures and the decisions. A change to one side alone fails the other's tests (`.github/workflows/watch.yml`).

The watch has no sign-in and calls no server. Everything it wants done it asks of the iPhone, which does it as the person signed in, through its one API client.

## Every message at a glance

| Message    | Type   | From → to       | Carried by                         | When the other is away                                |
| ---------- | ------ | --------------- | ---------------------------------- | ----------------------------------------------------- |
| `note`     | Note   | iPhone → watch  | the context                        | Waits; only the newest arrives                        |
| `clear`    | Note   | iPhone → watch  | the context, alone                 | Waits; done before anything is shown                  |
| `workout`  | Thing  | iPhone → watch  | a file each, up to eleven          | Waits                                                 |
| `state`    | Note   | either → either | a message, and the context as well | The context waits; the screen says it is out of reach |
| `room`     | Note   | iPhone → watch  | a message, and the context as well | The same; the others' marks go grey                   |
| `held`     | Note   | watch → iPhone  | the context                        | Waits; only the newest arrives                        |
| `act`      | Ask    | either → either | a message with a reply             | Refused at once, and the screen says so. Never kept   |
| `pint`     | Ask    | watch → iPhone  | a message with a reply             | Refused at once: "Nothing was sent." Never kept       |
| `dry`      | Fact   | watch → iPhone  | user info                          | Kept by the watch, in order, until it is handled      |
| `finished` | Fact   | watch → iPhone  | user info                          | Kept by the watch, in order, until it is handled      |
| `answer`   | Answer | either → either | the reply to an Ask                | There is none, and the one who asked says so          |

In WatchConnectivity's words: the context is `updateApplicationContext`, a message `sendMessage`, user info `transferUserInfo` and a file `transferFile`.

## The envelope

```json
{
  "v": 1,
  "kind": "dry",
  "id": "5b0f2c1e-0000-4000-8000-000000000301",
  "mark": "3f0c7a52-0000-4000-8000-00000000000a",
  "at": 1801519500000,
  "body": { "day": "2027-02-01", "answer": "dry" }
}
```

| Field  | What it is                                                                                                                                                        |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `v`    | The version of these messages: `1`. One number for all of them                                                                                                    |
| `kind` | One of the eleven above                                                                                                                                           |
| `id`   | Random, new for every message made: 16 to 40 letters, digits, `_` and `-` (a UUID). A fact sent again keeps its id                                                |
| `mark` | The person signed in ([Marks](#marks-and-every-way-of-clearing)): random, the same characters as an id. `null` only in a `clear` or an `answer` with nobody there |
| `at`   | When it was made, by the clock of the device that made it: milliseconds since 1970                                                                                |
| `body` | The message's own fields, below                                                                                                                                   |

**Every moment is milliseconds since 1970, a whole number.** In Swift it is `Moment` (`Int64`), never `Int`: `Int` has 32 bits on a watch before Series 9, and the simulator's has 64, so a mistake shows only on a wrist. The two devices' clocks are taken to agree, as a watch takes its time from its iPhone.

**Every field is always there.** One with nothing to say is `null`, never left out, and a field not named here is a reason to refuse the whole message.

### How it is carried

**A message is one JSON text.** Every dictionary handed to WatchConnectivity is `{ "fourteen": ["<text>", …] }`, one to three texts, and nothing beside it (`pack` and `unpack`; in Swift `Link.pack` and `Link.unpack`). There are two reasons, both from the library and Apple's class: a dictionary there takes no `null`, and `react-native-watch-connectivity` writes an `id` of its own over ours in a message with a reply. A file holds one text and has no metadata; it is named `<id>.json`, so no two have one name.

- **The iPhone's context** is `[note]`, `[note, state]`, `[note, state, room]`, `[note, room]` or `[clear]`. Read in that order: the note says who is signed in, and the rest is judged by it. `[note, room]` is a room while the watch has the workout: the iPhone knows the room and has no `state` to say.
- **The watch's context** is `[held]` or `[held, state]`.
- **A context is the whole of how things are.** No `state` in it means that device has no workout under way. So the iPhone makes a new note, with a new `id` and `at`, whenever a `state` leaves its context, though the note says what the last one did: the watch ends a workout it was following only for a note made after that state, because a context can be on its way when a workout begins.
- **A message or user info** holds one text. **A reply** holds the `answer`, and after an `act` the `state` as it now is: `[answer, state]`.
- **The library always asks for a reply.** The watch gives an empty pack (`{ "fourteen": [] }`) at once to a `state` or a `room` that asks for one, or the iPhone reads a failure. The watch sends those two with no reply handler.

### Sizes

Counted in UTF-16 units, which both languages do in one step (`text.length`, `text.utf16.count`). A unit is at most three bytes however it is held.

| Kind                                    | At most               | Why it is enough                                                                                                  |
| --------------------------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `state`, `workout`, `finished`          | 20,000 (60,000 bytes) | The longest workout there can be, with every move skipped, fits (a test makes it). An ordinary one is about 1,500 |
| `note`                                  | 8,000                 | Twenty in the table, eleven workouts and 64 handled facts are under 6,000                                         |
| `room`                                  | 3,000                 | Nineteen others                                                                                                   |
| `held`                                  | 1,000                 |                                                                                                                   |
| `clear`, `act`, `pint`, `dry`, `answer` | 600                   |                                                                                                                   |

Apple gives no figure. Developers have measured 65,536 bytes for a message and for user info, and 262,144 for the context; the fullest context here is 93,000. `writeMessage` (`text(from:)`) answers nothing for a text over its size: it is not sent, and only its kind is logged.

## Reading one

`readMessage(text, from)` (`LinkMessage.read(_:from:)`) is the only way in, and answers a message or what was dropped. The checks run in this order on both sides: longer than any message, not JSON, **a clear** (below), another version, an unknown kind, from the wrong side, too large for its kind, a field that does not fit. A dropped one gives its kind, why, and its mark if it could be read. **Only the kind is ever logged:** never the mark, and never a word of what came.

Then `admit(message, holding)` (`admission(_:)`) says what to do with one that was read:

| Answer       | Means                                                                                        |
| ------------ | -------------------------------------------------------------------------------------------- |
| `take`       | Act on it                                                                                    |
| `new_mark`   | A note or a clear with another mark: everything of the old mark goes first, then it is taken |
| `other_mark` | Anything else with another mark: nothing is done with it. An Ask is answered `signed_out`    |
| `seen`       | A fact handled before: nothing changes, and it stays named in `handled`                      |

## iPhone to watch

### `note`: how things are

| Field          | Limits                                  | What it is                                                                                                                                                                                                                   |
| -------------- | --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `day`          | `YYYY-MM-DD`                            | The iPhone's own date when it read the figures, as in the widgets' note (`src/widgets/note.ts`). On a later day the watch shows none of them                                                                                 |
| `look`         | small letters and `-`, up to 40         | The look picked on the iPhone. **One the watch does not know is drawn as the default:** a look can reach the iPhone over the air, and a new watch app cannot                                                                 |
| `group`        | `id` up to 64, `name` 1 to 40           | The group on screen, or last on screen. The id goes back in `pint`, so the group told is always the one the button named                                                                                                     |
| `week`         | `score` and `outOf`, 0 to 14, or `null` | The person's own week. `null` before the season, or with no days in it                                                                                                                                                       |
| `sessions`     | `done` and `target`, 0 to 99, or `null` | The person's own sessions this week                                                                                                                                                                                          |
| `trainedToday` | 0 to 20                                 | How many in the group have trained today, the person too: the widgets' count (`trainedCount`). Never who                                                                                                                     |
| `askDry`       | `YYYY-MM-DD` or `null`                  | The day "Dry today?" asks about: Today's `date`, while the person is doing dry days, the season is running and that day has no answer (one waiting in the iPhone's outbox is an answer). Else `null`, which does not say why |
| `voice`        | `true` or `false`                       | Whether the person has the voice turned on in the iPhone's player (`src/watch/voice.ts`). Only carried for now: nothing on the watch speaks                                                                                  |
| `table[]`      | up to 20                                | The members on the week's score board, in its order: `place` 1 to 20, `initial`, `score` 0 to 14, `you`, `crown` (`holdsCrown`)                                                                                              |
| `workouts[]`   | up to 11, each `id` once                | The workouts to keep, in the order to show them. `as`: `next` (the programme's next session) or `last` (the last one done), only ever the first; `book` for the rest                                                         |
| `handled[]`    | up to 64 ids, newest last               | The facts the iPhone has handled: the watch forgets each                                                                                                                                                                     |

- **The lamps are `week`:** `outOf` of them with `score` lit, and one more once the person has said Yes to "Dry today?" on the watch, until a note says that the iPhone has it. They do not say which day each is for. A row of days would be the answers given on other days, and those never cross.
- **The initial** is one letter with its marks, made by `initialToSend(displayName)`; `?` for a name with none. A longer text is refused, so a short name cannot pass for one.
- **A member who does not share** is not on the board, so is not in the table. Nobody is added to say so.
- **It is sent** when any of it changes, when a fact is handled, and when the app comes to the front with the last one over twelve hours old. A context the same as the last is not delivered, and `at` makes it another.
- **The iPhone sends no note** before it has read Today for the person signed in: what the watch had stays. A person in no group is a `clear`.
- **The watch**, on a note for the person it shows: keeps it in place of the last, forgets the facts named in `handled`, deletes each workout not in `workouts`, sends `held` if that changed, and leaves the face what it needs. The dry question goes as soon as the person answers it, before the next note.
- **On a later day** by the watch's own clock, the figures, the table and the question are not shown: "Open Fourteen on your iPhone." The workouts stay, because starting one on the watch needs no iPhone.

### `clear`: take it away

`body` is `{}`. The mark says which of the two it is:

- **`null`: everything goes**, facts not yet handled included. Signing out, leaving the last group, and Delete all my data.
- **The person's mark: the figures go**, the workouts with them, and facts not yet handled are kept, unseen. The session ended by itself.

It is the only text in the context, so it takes the place of any note. A clear is obeyed **whatever its version and whatever else is in it**, and one whose mark cannot be read is `null`: if there is any doubt, everything goes.

### `workout`: one to have ready

A file each. Its `id` is the one `note.workouts` names.

| Field       | Limits                                                 | What it is                                                                                                                                          |
| ----------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `itemId`    | 1 to 200, or `null`                                    | The player's `itemId`                                                                                                                               |
| `type`      | a check-in type                                        | The player's `type`                                                                                                                                 |
| `writer`    | `trainer`, `chef`, `app`, or `null`                    | Whose words it is, as a room has it (docs/api.md): a coach's carry "Written by AI" on the watch as they do on the iPhone. `null` for a person's own |
| `programme` | `id`, `session` 0 to 999, `weeks` 1 to 99, or `null`   | The player's `programme`                                                                                                                            |
| `workout`   | the book's workout, its limits as docs/api.md has them | Whole, as this person would do it now, after the safety gate has let it through (`checkBeforeShow`). One it holds back is not sent                  |

- **With `now`, these are what the player starts with** (`StartInput`): the watch needs nothing else to start.
- **A workout that changes is a new one**, with a new id. One that only moves from `book` to `last` keeps its id and is not sent again.
- **The iPhone sends** each one named in its note that the watch's last `held` does not have, unless it is still on its way. One the watch did not keep goes again ten minutes after the last time at the soonest (`SENT_AGAIN_MS`), so one that is refused each time does not go to and fro all day. The note goes first. A file with an id the note does not name is deleted when it is read.
- **One whose words it is nobody can tell is not sent**, so none is labelled wrongly. A workout done last with no id in a book is Trainer's draft, noted as it begins; in a room it may be anybody's, and it is not offered on the watch again. The iPhone has one way to tell (`src/workouts/voice/writer.ts`), for this, for a `state` and for its own voice.
- **The watch lists only what it has.** A row of `note.workouts` with no file yet is not shown.

### `room`: how the others are doing

| Field      | Limits                                                                                                           | What it is                                                                                |
| ---------- | ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `run`      | an id                                                                                                            | The workout under way it goes with; for any other, it is dropped                          |
| `live`     | `true` or `false`                                                                                                | `false` while the iPhone has no signal: the marks go grey                                 |
| `people[]` | up to 19: `initial`, `state` (`in`, `going`, `paused`, `done`, `stopped`), `step` 0 to `steps`, `steps` 1 to 360 | The others in the room, as the server gave them to this person. Never the person themself |

Only the iPhone knows the room, so it sends this whichever device has the workout, and tells the server how far the person is from the `state` it has or is sent, its finish included. It goes when anything in it changes, and leaves the context when the room is over or the workout is. Of two for one run the later `at` stands. Out of reach of the iPhone, the marks go grey too.

## Watch to iPhone

### `held`: the workouts it has

`workouts`: up to 11 ids. It is in the watch's context, renewed when a file arrives or is deleted, so the iPhone knows what to send after a file was lost or the watch app was put on again. A message the PRD does not name: without it, eleven workouts that "wait" could wait for ever.

### `pint`: tell the group

`group`: the id in the note the button was drawn from. The iPhone does what its own sheet does with `tell: "group"` for that group (`src/pint/`), and answers `done` only when the server has kept the press.

### `dry`: Yes or No

`day` is the note's `askDry`, and `answer` is `dry` or `drink`. `at` is when it was tapped.

**The iPhone** puts it in the outbox there is (`src/today/outbox.ts`, `givenAt` from `at`) and says it is handled once it is kept there. If an answer for that day was given later than `at`, on the iPhone or on record with the server, that one stands and the fact is handled all the same.

### `finished`: a workout the watch had

| Field    | Limits                                      | What it is                                                                    |
| -------- | ------------------------------------------- | ----------------------------------------------------------------------------- |
| `run`    | an id                                       | The workout                                                                   |
| `turn`   | 1 to 1,000,000                              | The turn it finished on                                                       |
| `saved`  | `true` or `false`                           | Whether the watch put it in Apple Health                                      |
| `player` | the player's state, `finishedAt` not `null` | All the finish needs: the minutes, the moves skipped, the programme's session |

- **Only the device that had it sends one**, so the watch does not for a workout the iPhone had. **Under a minute it sends none:** it was thrown away. Under 20 minutes it does.
- **The iPhone** keeps it as the finished workout and says it is handled once it is kept. It does what a finish does there (the programme's session, the moves done), and offers the check-in by hand only when Apple Health will not bring it: `saved` is `false`, or reading Apple Health is turned off in Settings. If the iPhone has another workout under way, this one waits for that to be put away.
- **A lower `turn` than the iPhone has for that run** changes nothing: the iPhone had carried it on. It is handled all the same.

### Facts, sent and handled

1. The watch keeps each fact in its own store before it hands it to `transferUserInfo`, at most 40; past that the oldest goes, which by then is for a day no longer taken.
2. The iPhone acts on one once. It keeps the ids it handled, 64 of them, beside the mark, and names them in `note.handled`.
3. The watch forgets a fact when a note names it. A note made after the fact was sent that does not name it means it was lost or not understood: the watch sends it again, with the same id, unless it is still in `outstandingUserInfoTransfers`.
4. Facts are handled in the order they were made, each under its own mark. One with another mark is never handled and never named.

## Either way: the workout under way

### `state`

| Field    | Limits         | What it is                                                                                     |
| -------- | -------------- | ---------------------------------------------------------------------------------------------- |
| `run`    | an id          | This workout, from its start to its end, on both devices. Made by the device it was started on |
| `turn`   | 1 to 1,000,000 | Goes up by one each time the other device takes it over; 1 at the start                        |
| `rev`    | 0 to 1,000,000 | Goes up by one with each change; back to 0 when `turn` goes up                                 |
| `writer` | as `workout`   | Whose words it is ([below](#whose-words-it-is)); `null` for nobody named, or not known         |
| `player` | as below       | The player's state (`src/workouts/player.ts`), whole, the workout with it                      |

`player`: `itemId`, `type`, `workout`, `startedAt`, `touchedAt`, `index`, `clock`, `pausedAt`, `pausedMs`, `finishedAt`, `skipped`, `programme`. Each means what it does there; `index` and each of `skipped` are 0 to 720. **`run`, `turn`, `rev` and `writer` are beside the player and never in it**, so the reducer never sees them and the player the iPhone keeps is the one it always kept.

#### Whose words it is

With it, a device that only follows a workout says "Written by AI" as the other does: for `trainer` and `chef`, and never for `app` or `null`.

- **The device it began on says it.** The watch has it from the workout it kept. The iPhone works it out: a programme's session is Trainer's; a library workout's id begins with who wrote it; a room names its workout's writer; an item is as the book says; and one with no id is Trainer's draft only when it was noted as one as it began, so a room's workout never passes for Trainer's, though the room is left halfway.
- **`null` when that cannot be told yet.** A room read, or a book read, only after the start: the iPhone sends the state again with the writer in it, `rev` up by one. It does this while it has the workout, and once.
- **It stays the same from then on:** through every change, when the other device carries the workout on, and in the finished state. The owner never changes a writer that is named, and the one that follows never changes it at all. A `finished` fact has none: what it was is in the state.

**Who owns it.** The one that sends it. Only the owner applies an action, and only the owner sends a `state`; the other shows it and sends an `act`. The owner sends on each change a person makes, at each finish and when it learns the writer, never for a clock that ran out: both work that out from the same moments (`tick`).

**Which of two stands** (`standing(held, got)`, `Claim.standing`):

| The two are                              | Stands                                                                                                                |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Of one `run`                             | The higher `turn`, then the higher `rev`                                                                              |
| Of two runs, one of them finished        | The one still going, whichever began later: a workout that is over never ends one that is not                         |
| Of two runs, both going or both finished | The one with the later `startedAt`: each was started while the devices were apart. (The greater `run` for one moment) |

- **An owner that is sent one that stands over its own gives way:** it takes the other's state whole, stops being the owner, takes its own `state` out of its context, and, when the other is another workout, says so on its screen. Of the same workout, carried on on the other device, there is nothing to say. Nothing merges, so what was tapped on it since they parted is gone.
- **An owner that is sent one that does not stand** sends its own back, once for each it is sent.
- **Two of one device's own have not met.** While a device shows the other's workout and is sent another of the other's, the later `startedAt` is the one to show, going or finished: it was begun there in place of the first.
- **A finish the watch has not told yet**, because Apple Health is still saving it, is told as `saved: false` when another workout takes its place, so it is never lost. Its fact has the `run` for an `id`. Where Apple Health has the workout after all, the iPhone uses that one.
- **Carry on here** is offered only when the other is out of reach. It makes the state's owner this device: `turn` up by one, `rev` 0, the player and the writer as they were; then it is sent, and is in this device's context.
- **The finish.** The last `state` has `finishedAt`. The owner sends it and leaves it in its context until another workout is started or the day is over, so a device that was away ends at the right moment. The iPhone, showing the watch's, keeps the last step on screen until the watch says it is over, and tells a room the same. The one that follows never offers a check-in from a `state`: the iPhone does that for its own workout and for a `finished` fact.
- **Left alone too long** is worked out by each from the state (`isStale`); nothing is sent for it.

### `act`

| Field    | Limits                                       | What it is                                                                                    |
| -------- | -------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `run`    | an id                                        | The workout on the screen that was tapped                                                     |
| `action` | `done`, `skip`, `pause`, `resume`, `finish`  | The player's action                                                                           |
| `step`   | 0 to 720 with `done` and `skip`, else `null` | The step it was drawn for, so a second tap that comes after the step has gone changes nothing |

The owner applies it at its own `now`, never at `at`, and replies `done` with the state after it, also when nothing changed. `tick` is never sent.

### `answer`

`result` is one of:

| `result`     | Means                                                                | After the pint button                                |
| ------------ | -------------------------------------------------------------------- | ---------------------------------------------------- |
| `done`       | It was done; for `pint`, the server has kept it                      | It was sent                                          |
| `late`       | It was over ten seconds old when it was read, so it was not acted on | Nothing was sent                                     |
| `not_here`   | This device has no such workout, or does not own it                  | -                                                    |
| `signed_out` | Nobody is signed in, or somebody else is                             | Nothing was sent; open Fourteen on your iPhone       |
| `no_signal`  | The iPhone could not reach the server                                | Nothing was sent                                     |
| `busy`       | Auto is still answering                                              | Nothing was sent; try in a moment                    |
| `refused`    | The server said no                                                   | Nothing was sent                                     |
| `unread`     | The Ask was of another version or did not fit                        | Nothing was sent; the two apps are of different ages |

**An Ask is never kept for later** (W7.4), so its age is checked as well: a message can wait while iOS starts the app, and one that is over `ASK_LATE_MS` (10 seconds) old when JavaScript reads it is answered `late` and not acted on. The one who asked waits `ASK_WAIT_MS` (20 seconds) for the reply, says after five that it is still trying, and then says that it has had no answer and to look on the iPhone. It does not say that nothing was sent, because it does not know. It never asks again by itself. An error from `sendMessage` before that, with the other side not reachable, is the plain "Your iPhone isn't near. Nothing was sent." A reply that cannot be read is `unread`.

## Marks, and every way of clearing

**The mark** is a random UUID the iPhone makes for the person signed in, the first time it has something to send for them. It is not made from anything of theirs, is never sent to the server and is never logged. The watch keeps the mark it was last sent, and every message it makes carries that.

| What happened                                                           | The iPhone                                                                                                                                                                 | The watch                                                                                                            |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| **Signed out, left the last group, deleted everything**                 | Sends `clear` with `null`, and forgets the mark and the handled ids. The next note has a new mark. Before it, the person is told that what the watch has not sent goes too | Everything goes: the note, the workouts, the state, the facts, the mark, the face. "Open Fourteen on your iPhone."   |
| **The session ended by itself** (`endSession`)                          | Sends `clear` with the mark. Keeps the mark, the handled ids, and a one-way print of the person's id made with the mark                                                    | The note, the workouts, the state and the face go. The mark and the facts stay, and no screen shows them             |
| **The same person signs in after that**                                 | The print matches: the same mark, and a note                                                                                                                               | The facts are for the person here again, and are sent                                                                |
| **Somebody else signs in**                                              | The print does not match: a new mark                                                                                                                                       | The note has another mark: everything of the old one goes before anything is drawn                                   |
| **A note the watch cannot read, with another mark** (`saysSomeoneElse`) | -                                                                                                                                                                          | The same, and then nothing is shown                                                                                  |
| **14 days with no word from the iPhone**                                | -                                                                                                                                                                          | As for a session that ended by itself. A word is any message or context that could be read, by the watch's own clock |
| **Signed out on the iPhone with the watch away**                        | The context waits                                                                                                                                                          | It is read before the first screen is drawn, and the facts go unsent: one with a mark that is gone is never handled  |

- **The watch reads the context it has been given before it draws**, at every start (`receivedApplicationContext`), and again each time it comes to the front.
- **A clear needs no order against facts on their way.** A fact is handled only under the mark the iPhone has now.
- **Files on their way** when a clear is sent are stopped by the iPhone (`outstandingFileTransfers`) where it can. One that arrives all the same has a mark that is not the current one, so it is deleted unread.
- **What the iPhone keeps after a session that ended by itself** is behind one switch, `KEEP_AFTER_ENDED` in `src/watch/keep-after-ended.ts`. With it off nothing is kept, the `clear` has no mark as at a sign-out, and what the watch had not sent goes.
- **A workout under way on the watch when a clear comes** ends there and then. Nothing of it is sent. Fourteen days is not counted while a workout runs.
- **On a new install of the iPhone app**, nobody is signed in, and the first thing it sends is a `clear` with `null`.

## Older and newer

The watch app comes inside the iPhone app but can be installed days after it.

| It is sent                             | Of another version, older or newer                                                         |
| -------------------------------------- | ------------------------------------------------------------------------------------------ |
| a `clear`                              | Obeyed                                                                                     |
| a `note`                               | Dropped, its mark looked at first. The last note stays, and stops being shown the next day |
| a `state`, `room`, `held` or `workout` | Dropped                                                                                    |
| an `act` or a `pint`                   | Not acted on; answered `unread`                                                            |
| a `dry` or a `finished`                | Dropped and **not** named as handled, so the watch keeps it                                |
| an `answer`                            | Read as `unread`                                                                           |

- **The version goes up** when a field is added, taken away, or means something else, and only with a native build. **An update over the air never raises it:** it reaches the iPhone and not the watch inside the same app, and nothing would cross until the next build.
- **Whoever raises it** makes the watch read the facts it was keeping in the old shape and write them in the new, with the same ids: then nothing the person said is lost in an update.
- **No version changes** the six fields of the envelope, what `clear` and `note` are called, or what a mark is.

## What may never cross

`src/watch/__tests__/messages-fields.test.ts` lists every field there is, found in the schemas themselves, and fails on a new one until somebody has looked at it.

Never, in either direction: kilos, drinks and money, the group's messages or a coach's, memories, sleep, heart rate, steps, calories, a photo, a dry answer given on another day or on the iPhone, a streak, anybody's name or email, a member's id, a token, or the server's address. Of another member: a place, an initial, a score and the crown in the table; an initial, a state, a step and how many steps in a room. Nothing else.

The heart rate a workout shows stays on the watch and in Apple Health. The kilos of a move are not in the player on either side (`src/lifted/`).
