# PRD-009: On your wrist, and together

| Field     | Value                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Status    | Written on the owner's pick of all five parts, with iPad added (22 Dec 2026). Release 1 is built, the recipes' pictures with it. Release 2 is built: the voice, the iPad, and the watch's logic, link, workout session, screens and face, each with its tests. No build has any of Release 2 and nobody has tried it on a device (23 Dec 2026). Section 13 has the choices the pick leaves open; the recommendation stands unless the owner says otherwise |
| Extends   | PRD-001 to PRD-008. Their decisions and rules stand. Where this page changes one, section 11 says so                                                                                                                                                                                                                                                                                                                                                       |
| Standards | The app standard, and two pages added to it with this one: the watch standard and the iPad standard (Automatos Go, `docs/watch-standard.md` and `docs/ipad-standard.md`)                                                                                                                                                                                                                                                                                   |
| Delivery  | Two releases. **Release 1**, over the air: pictures, train together, a group's dinners. **Release 2**, one native build: the voice, iPad and Apple Watch. Section 12 says why                                                                                                                                                                                                                                                                              |

## 1. What this adds

| #   | Part                                           | Stories          | Release | Built, 23 December 2026                                                                                                  |
| --- | ---------------------------------------------- | ---------------- | ------- | ------------------------------------------------------------------------------------------------------------------------ |
| A   | Pictures on recipes and workouts               | US-901, US-902   | 1       | Yes, and each of the 46 recipes has its picture                                                                          |
| B   | Train together                                 | US-903           | 1       | Yes                                                                                                                      |
| C   | A group's dinners and one shared shopping list | US-904           | 1       | Yes                                                                                                                      |
| D   | A voice in the workout player                  | US-905           | 2       | Yes, in the app                                                                                                          |
| E   | iPad                                           | US-906           | 2       | Yes, the screens; the store's iPad screenshots are owed                                                                  |
| F   | Apple Watch                                    | US-907 to US-910 | 2       | Yes: the logic, the link, the workout session, the screens and the face                                                  |
| G   | The website shows the app as it is now         | US-911           | After 1 | On a branch of its own, not merged                                                                                       |

Nothing of D, E or F is in a build, and none has been tried on a device. Where what is built differs from
the pages below:

- **US-905.** On Android the music is not made quieter: the speech module asks the system for no audio
  focus.
- **US-906.** Return does a form's main button, and makes a new line in a message box, as the iPad
  standard says. Command-Return is not built (React Native 0.81 gives JavaScript no modifier keys), and
  whether Escape closes a sheet on an iPad is not known.
- **US-907.** "Dry today?" and "Thinking about a drink?" are two keys, one turn of the Crown below the
  week's figures; tapping the figures opens the first while it is unanswered. A Yes lights its lamp at once,
  before the iPhone has it.
- **US-908.** The watch does not speak. An app is not told that another app has a workout running, so the
  watch cannot wait for a yes to end it: it says "Apple Watch runs one workout at a time" where it asks
  about Apple Health, and says so after it has happened. Asked while the iPhone has the workout and is
  away, any key carries it on here first. Finish is asked once more.
- **With the wrist down** the group's name, the dry question and the pint button's page are not shown: the
  week is, or the move and its count.

## 2. Rules that hold for all of it

The rules of PRD-002 section 3, PRD-003 section 2, PRD-004 section 2 and PRD-008 section 2 hold. And:

- **Kilos stay on the device they were typed on.** They are not sent to the server, the watch or another device.
- **No heart rate leaves the watch and Apple Health.** Not to the group, a coach or the server.
- **No calories in training**, on any device. A recipe's figure is the only one, as now.
- **Nothing waits for a date**, and nothing here is off until one.
- **A coach's words are never edited**, and anything a model made says so where it is seen.
- **Every new table is covered by leaving a group and by Delete all my data** in the change that adds it.

## 3. Part A: pictures

### US-901: A picture on every library recipe

Each recipe in the library has one picture: small on its row, full width at the top of its page.

- **How it looks.** One set, one style: the finished dish seen from above at a slight angle, on a plain ground, soft light from above, the dish in the middle so a square cut of it works. No people, hands, words, brands or alcohol, and nothing on the plate that is not in the recipe.
- **Who makes it.** An Automatos agent, with the platform's own image tool (`platform_generate_cover_image`, 16:9). Never the app, the server or a script calling a model.
- **Who checks it.** Four samples go to the owner first, and the rest wait for a yes. Then every picture is looked at beside its recipe before it goes in. A wrong one is made again, never retouched.
- **It says so.** "Picture made with AI" under the picture on the page, and one line under the list.
- **Your own recipes.** One saved from the library keeps its picture while its content is the same: the server already matches a saved item to the library that way. A recipe the person or Chef wrote has a drawn plate in the look's colours, so a list never has a hole in it.

**Where they live.** Files in `server/assets/recipes/`, two for each: 1200 x 675 (at most 150 KB) and 240 x 240 (at most 15 KB), JPEG, with a list of the item's id, the words VoiceOver reads and the model that made it. A picture's address holds a hash of its bytes, so a changed one is a new address.

**Contract**

- `GET /v1/book/library`: a recipe's row gains `"picture": { "id", "small", "alt" } | null`. `GET /v1/book/library/{id}` gains the same, with `width` and `height`.
- `GET /v1/book` and `GET /v1/book/{id}`: a recipe gains `picture`, by the same content match.
- `GET /v1/book/library/pictures/{id}` answers the JPEG, private to signed-in people as a move's picture is, `Cache-Control: private, max-age=31536000, immutable`; `404 not_found`.

**Done when**

- [ ] Every recipe in the library has a picture, and a test fails on one without, on one over its size and on one with no VoiceOver words
- [ ] The list scrolls without a jump: each picture's room is there before it loads, and one that fails leaves the drawn plate
- [ ] A picture is held in memory on the phone, never in the encrypted store, and the list asks only for those near the screen

### US-902: Workout pictures without a tap

- **Beside every move** of a workout that has a picture, a small one (56 pt), always there. A tap opens the large one with its steps and credit, as the arrow does now. A move with none has its number in the same space.
- **On each workout's row**, one picture: the first move of the main part that has one.
- **Shown whole.** wger's pictures are other people's work under licences that ask for credit. So they are fitted inside the space on the light ground, never cropped, tinted or drawn over. The full credit is one tap away on the move, and one line under each list says where the pictures are from.
- **Never on a row:** exercises 1230, 1231 and 984, whose pictures carry another owner's mark.

**Contract.** A workout's row in `GET /v1/book/library`, and a workout in `GET /v1/book`, gain `"picture": { "id", "width", "height", "move" } | null`, worked out by the server from what `POST /v1/moves/lookup` reads.

- [ ] A workout with no usable picture shows its kit's icon, and its row is the same height
- [ ] No new request for each row: the list's own answer carries what it needs, and the pictures come through the existing `GET /v1/moves/pictures/{id}`

## 4. Part B: train together

### US-903: Same workout, same start

One person opens a workout and taps **Train together**. The group is told. Whoever joins waits in the same room, then all of them start at the same moment and see each other get through it.

**The flow**

1. On a workout's page, under Start: **Train together**, with the group's name on it (the one on screen; a tap changes it).
2. The room: the workout, who is in, and **Start for everyone** for the person who opened it. Others get "Tom is about to start Full body 20. Join in?" and see the same on Today.
3. Start counts everyone down from five to one moment, set by the server.
4. The player is the one there is now, with one line added: each person's initial and how far they are ("6 of 14"). When someone finishes, their circle fills.
5. At the end: who did it, each with their minutes. Each person's check-in is their own, offered as now.

**The rules**

- **One start, your own pace.** A move in reps waits for the person doing it, so clocks part company; nobody is held up for anybody. A workout made only of timed moves stays in step by itself.
- **Joining late** is allowed for ten minutes after the start. The late one starts from the first move, at once.
- **Joining is the consent to be seen in it.** Before joining, one line: "The others see which move you're on and when you finish." Nothing else of the workout goes: no kilos, no heart rate, no skipped moves.
- **A person who keeps check-ins private** can join, and the same line tells them. The chat's line afterwards leaves them out.
- **Blocks hold.** A person never sees one they blocked, or who blocked them, in the room or the list, and is not told of a room that person opened.
- **Only from what the server holds:** a library workout, one in the person's own book or the group's, or a session of their programme. The server reads it itself, so nobody can send the group a workout nothing has checked. It can be reported from the room (FR-14).
- **The signal drops:** the player carries on, as it is on the phone. The others' marks go grey until it is back.
- **One push for one start.** Opening a room pushes `together` in place of "training now". Mute, quiet hours and the 12 a day hold.
- One line in the chat at the end when two or more finished: "Tom, Bob and Ann trained together: Full body 20."

**Contract**

- `POST /v1/together?group={id}` `{ "workout": { "type": "library" | "book" | "programme", "id", "session"? } }` → `201 { "together" }`. `409 already_open` when the person has one open.
- `GET /v1/together/current?group={id}` → `{ "together" | null }`, and `GET /v1/today` gains `"together": { "id", "by", "title", "state" } | null`.
- `together`: `{ "id", "state": "waiting" | "going" | "over", "by", "content", "startsAt" | null, "now", "people": [{ "member", "state": "in" | "going" | "paused" | "done" | "stopped", "step", "steps", "minutes" | null }] }`. `now` is the server's clock, so a phone whose clock is wrong still starts with the rest.
- `POST /v1/together/{id}/join` (`409 too_late`), `/start` (only who opened it: `403 not_yours`; sets `startsAt` five seconds on), `/progress` `{ "state", "step" }` (at most one a second a person; `429`), `/leave`. Each `204` but `join`, which answers the whole.
- `GET /v1/together/{id}/live` → `text/event-stream` with `changed` and the keep line only. The phone then reads. It uses the chat's hub (`server/src/live/`) with a channel of its own, and falls back to a read every five seconds.
- `POST /v1/reports` takes `{ "target": { "type": "together", "id" } }`.
- Refusals: `403 shared_consent_required` (section 9), `404 no_group`, `404 not_found` for a room in another group or past its end.

**Data.** `together_rooms` (group, who opened it, the workout as it was, state, times) and `together_people` (room, membership, state, step). A room not started closes after 15 minutes. One started is over when everyone has finished or stopped and the ten minutes for joining late have passed, or after 3 hours. Both rows go a day after that. Leaving the group, being removed or deleting everything takes the person out at once; a room whose opener goes carries on for the rest.

- [ ] Two servers and twelve phones: one start moment, and nobody told twice
- [ ] A person outside the group, removed from it, or blocked either way learns nothing from any of these routes
- [ ] Closing the app and opening it returns to the same move and the same room

## 5. Part C: a group's dinners

### US-904: Our dinners, one list

A family group, or a shared flat, plans the week's dinners once and shops from one list.

- **Sharing.** The person's kept week of dinners gains **Share with a group**, naming one group. It shows on that group's Group place, and on Today for the days that have one: "Tonight: chicken and chickpea tray bake".
- **One a week for each group.** Sharing a second asks to take the place of the first; only the person who shared the first, or the group's owner, may do it.
- **One list, ticked by anyone.** A tick shows on the others' phones within a second or so, with the initial of who ticked it. Anyone can add a thing to it, and take off a thing they added; the sharer and the owner can take off any.
- **What goes:** the dinners, the list and the ticks. Never what the person told Chef to avoid or already had in: those were said to Chef.
- **Afterwards** the person's own week is still theirs. Changing it does not change the group's until it is shared again, and the button says so.
- Every recipe opens, saves and can be reported as any in the group's book. "Check labels if anyone has an allergy" is on the week and on every recipe.
- **With no signal** (a supermarket): ticks are kept and sent later. The latest tick for a thing wins.

**Contract.** Every route here under `/v1/groups/current` takes `?group={id}`, as `docs/api.md` says; for sharing, that is what names the group.

- `PUT /v1/groups/current/dinners/{week}` `{ "replace": false }` shares the person's own kept week: the server reads it, and no dinners are in the body. `200`; `404 not_found` with none kept; `409 already_shared` with who shared it; `403 not_yours` for a replace that is not theirs to make.
- `GET /v1/groups/current/dinners/{week}` → `{ "by", "content", "list": [{ "id", "aisle", "item", "amount", "ticked": { "member", "at" } | null, "addedBy": member | null }] }`.
- `PUT /v1/groups/current/dinners/{week}/list/{itemId}` `{ "ticked", "at" }`; `POST …/list` `{ "aisle", "item", "amount" }` (the book's word rules, at most 40 added a week); `DELETE …/list/{itemId}`; `DELETE /v1/groups/current/dinners/{week}`.
- `GET /v1/today` gains `"dinnerTonight": { "title", "by" } | null`. A `dinners_shared` line goes in the chat, once a week a group. No push.
- Live: the group's existing chat stream sends `changed`; the list screen listens to it.
- `POST /v1/reports` takes `{ "target": { "type": "dinners", "id" } }`.

**Data.** `group_dinners` (group, week, membership, content) and `group_dinner_items`. Deleted 14 days after the week. When the person who shared it leaves or deletes everything, their week goes with them; things others added go when those people do.

- [ ] A blocked person's additions are not shown to the one who blocked them, and their tick shows with no name
- [ ] Two people ticking the same thing at once leave it ticked, once

## 6. Part D: a voice in the player

### US-905: The phone stays on the floor

The player says what is next and counts the person down.

- **What it says:** the move and how much of it ("Squats. Twelve."), "Halfway" on a timed move of 40 seconds or more, the last three seconds, "Rest. Thirty seconds. Next, press-ups", and the finish. In a room (US-903), one line when someone finishes.
- **What it never says:** a comment on the person, a body, a time compared with another's, or praise the app has no ground for.
- **The words are fixed**, in `strings.ts`, with the move's own name. No model is asked, so there is no wait and it works in a gym with no signal.
- **Turning it on:** one speaker button in the player, remembered. Off at first, because a phone that talks unasked in a gym is a nuisance.
- **Music keeps playing**, quieter while it speaks. That is the system's own ducking: `AVSpeechSynthesizer` with its own audio session.
- **An AI wrote the workout:** the first time the voice speaks in a session it says so once ("Trainer, an AI, wrote this workout. This is your phone's voice."), as rule 9.4 asks. A workout that came with the app has no such line.
- **With VoiceOver on**, the voice is off and VoiceOver announces each step as it does now. Two voices at once help nobody.
- **The screen stays on**, as the player's does now. If the phone is locked, the voice stops. It asks for no background sound.

**From Go.** Go's phone voice is the pattern, copied and cut down, never written again: `src/voice/speech/speaker.ts` and `speaker-core.ts` (the queue, stop at once, one file that imports the module), `voice-pick.ts` and `voice-choices.ts` (which voice), and the Settings section with a sample and the speed. Not taken: listening, Auto's server voice and the live call. Fourteen still has no microphone.

**How.** `expo-speech` `~14.0.8`, the version Go has on the same SDK: one new native module, no permission. What to say is a pure function of the player's state, before and now (`src/workouts/voice/cues.ts`), so every cue is tested without a phone. A cue more than 1.5 seconds late is dropped, never said late.

- [ ] Coming back after five minutes away says the step now, not the five missed
- [ ] Pause, Skip, Finish, a call and leaving the player each stop it mid-word
- [ ] On one device at a time (US-908)

## 7. Part E: iPad

### US-906: Fourteen on an iPad

The same app, laid out for the room it has. It follows the iPad standard; this is what it means here.

- **The room decides, never the device.** One function turns the window's width into `compact`, `medium` or `wide`. An iPad window narrowed to a phone's width is the phone's app.
- **The five places** move from the foot to a rail at the side from `medium` up. The names are always shown there.
- **Two columns when `wide`:** Today (the dry question and the week, beside the group), Group (the chat, beside the week and dinners), Boards (the table, beside the race), Coaches (the coaches, beside the thread), libraries (the list, beside the item). Reading text is never wider than 680 pt.
- **The player** is made to be read from across a room: the dial and the count grow, and the move's picture sits beside them.
- **All four orientations, and any window size.** Apple's page marks the setting that opts out of resizing as ended at iPadOS 26.
- **A keyboard and a trackpad work:** Return sends, Escape closes a sheet, Tab moves in order, and what can be pressed shows it under the pointer.

**What is different on a second device**

- **Apple Health is on an iPad** from iPadOS 17, Fourteen's lowest, so check-ins can be found there. The comment in `src/health/types.ts` that says otherwise goes.
- **Private things stay on the device they were typed on:** kilos, drinks and money kept, shopping ticks of the person's own list, how far a programme has stepped up, and a workout under way. An iPad starts with none, and each says "On this iPad only".
- **"This phone" becomes "this iPad"** through one function. About 65 lines say "phone" today.
- An Apple Watch pairs with an iPhone, never an iPad.
- **Once an iPad version is on the App Store it cannot be taken away** in an update: Apple refuses one that runs on fewer devices. So it goes to TestFlight first, and the store gets it only when the owner has used it.

- [ ] Every screen holds at 320, 375, 744, 834, 1024 and 1366 pt wide, and at the largest text size: a test for each layout's model, and pictures of each for the owner
- [ ] Turning or resizing in the middle of a workout, a typed message or a sheet loses nothing
- [ ] 13-inch screenshots for the store, and the sentence in `docs/release/store-listing.md` that says there are none is changed

## 8. Part F: Apple Watch

Built to the watch standard. In one line: **the watch shows one thing at a time, runs the workout by itself, and only ever talks to the person's own iPhone.** It has no sign-in and calls no server.

### US-907: The app on the wrist

Three pages, turned with the Crown, and nothing deeper than one tap below them.

| Page        | Shows                                                                                                      | Does                                                                                       |
| ----------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| **Today**   | The week as lamps and the score ("10 of 14"). "Dry today?" while it is unanswered. Who has trained         | Yes or No. The pint button, one tap below: "Tell The lads", asked once more before it goes |
| **Workout** | The next session of a programme, or the last workout done. Below it, up to ten more from the person's book | Start                                                                                      |
| **Group**   | The table: place, initial, score. The crown                                                                | Nothing. Opens on the iPhone for more                                                      |

- **The dry answer** goes to the iPhone when it can, and is kept until then. The answer is hidden when the wrist is down, and is never on a watch face.
- **The pint button needs the iPhone near.** A cry for help that arrives two hours late is worse than none, so it is never kept for later: "Your iPhone isn't near. Nothing was sent."
- **The look** follows the one picked on the iPhone, always on a black ground.
- **Signed out**, or before the iPhone has been opened: "Open Fourteen on your iPhone."

### US-908: A workout on the wrist

- **It starts from either side.** Starting on the iPhone starts the watch too, when it is worn and the app is on it. Starting on the watch needs no iPhone.
- **Three pages while it runs.** In the middle, the move, its count and the time left as an arc round the edge. To one side, Pause, Skip and Finish. To the other, how the others are doing in a room (US-903), or what is next.
- **You feel it.** A tap on the wrist at each change of step, a different one for a rest ending, and three light ones for the last three seconds. The whole workout can be followed without looking.
- **Heart rate** is shown while the workout runs, if the person allows it, with no zones, no judgement and no advice. It is not sent anywhere, the iPhone's app included.
- **The workout is saved to Apple Health.** That is how it becomes a check-in: the iPhone already reads workouts from there, and the server already lets a recorded one take a typed one's place. The iPhone does not send one today for a day that already has a session (`src/health/qualify.ts`), so that changes: `GET /v1/today`'s week says each session's `source`, and only a `health` one stops the sending. So a session with the watch no longer reads "self-reported". Under a minute, it is thrown away. Under 20 minutes it is saved and does not count for the week, and the watch says so.
- **It takes over from another app.** Apple Watch runs one workout at a time. If one is running in another app, the watch says that starting this ends it, and waits for a yes.
- **The voice** is the iPhone's while the player is on its screen. On the watch alone it speaks only when the person turns it on and wears headphones, so the watch taps and stays quiet at first.
- **Double Tap** is Done, on watches that have it. In reps, that is hands-free.

**One workout, two screens.** The player's state is moments, not ticks (`src/workouts/player.ts`), so both devices work out the same count from the same state, and only changes are sent.

- **One device owns the workout:** the one it was started on. The other shows it and sends what was tapped. The owner applies it and sends the state back.
- Each state carries `turn` (goes up when ownership moves) and `rev` (goes up with each change). The higher pair wins, always.
- **Out of reach:** the other device keeps showing the count and says so. **Carry on here** takes ownership; the first device gives way when they meet again.

- [ ] The Swift player gives the same answer as the TypeScript one for every step of a shared file of cases, written by the TypeScript tests and read by both
- [ ] The iPhone turned off mid-workout: the watch finishes it, saves it, and one check-in appears when the iPhone is back. With reading Apple Health turned off in Fourteen's Settings, the iPhone offers the check-in by hand instead, with the minutes filled in, and it reads "self-reported"
- [ ] An hour's workout on the smallest and oldest watch supported, with its battery use written down

### US-909: The link between them

| Way             | What                                                                                                                                             | Carried by                                | If the other is away          |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------- | ----------------------------- |
| iPhone to watch | The note: day, look, group, score, lamps, sessions, how many have trained today, whether to ask "Dry today?", the table, whether the voice is on | Application context (the latest replaces) | Waits, latest only            |
| iPhone to watch | Up to eleven workouts, whole                                                                                                                     | A file for each                           | Waits                         |
| Either way      | The workout under way                                                                                                                            | A message, and the context as a net       | Shown as out of reach         |
| Watch to iPhone | Done, Skip, Pause, Resume, Finish                                                                                                                | A message                                 | Refused, and it says so       |
| Watch to iPhone | A dry answer, a finished workout                                                                                                                 | User info (queued, in order)              | Waits                         |
| Watch to iPhone | The pint button                                                                                                                                  | A message with an answer                  | Refused, and it says so       |
| Watch to iPhone | Which workouts it holds                                                                                                                          | Application context                       | Waits, latest only            |
| iPhone to watch | Clear everything                                                                                                                                 | Application context                       | Done before anything is shown |

- Every message is one typed shape with a version, checked on both sides. One that does not fit is dropped and logged by its kind.
- **A test lists every field that may cross**, and fails on a new one, as the widgets' note has. Never: kilos, drinks, money, messages, memories, sleep, a dry answer already given on another day, another member's anything beyond the table and, in a room, what the room shows: initial, state, step and how many steps.
- **Signing out, leaving the last group and Delete all my data clear the watch**, answers not yet sent included. A session that ended by itself, or 14 days with no word from the iPhone, hides and removes the figures but keeps answers not yet sent for the same person (watch standard, W7.6).
- The library is `react-native-watch-connectivity` 3.0.1 (MIT). If the first package finds that it cannot receive with the app closed, a small module of our own takes its place behind the same port.

### US-910: On the watch face

- **Your week**, for the round, corner, one-line and large places on a face, and the Smart Stack: the score and the lamps.
- **Start a workout**: opens the Workout page.
- **Never on a face:** a dry answer, a streak, a name, a message or the pint button. A face is seen by whoever is across the table.
- As the phone's widgets do, it says "Open Fourteen" on a new day until it has that day's figures.

## 9. Privacy, consent and the store

**A new wording, `2027-06`**, only adds to `2027-05`. `consent.current` stays, so nobody is stopped, and `consent.shared` says it is on record. Parts B and C ask for it at the first use. The lines:

| Section of the policy | Line added                                                                                                               |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| What your group sees  | If you train together: that you joined, the move you're on and when you finish                                           |
| What your group sees  | If you share your dinners: the dinners, the shopping list, what you ticked and what you added                            |
| What stays with you   | Your heart rate in a workout: it is shown on your watch and kept in Apple Health. We never receive it                    |
| What stays with you   | A workout done with your watch is saved to Apple Health. We receive what a check-in is now: when, how long and what kind |
| How long              | A room you trained in: a day. A group's dinners: two weeks after their week                                              |

**On the devices**

- `NSHealthUpdateUsageDescription` says "Fourteen saves the workouts you do with your Apple Watch." (until this release it said the app does not write to Apple Health). The watch has its own copy of both Health sentences.
- The app asks in its own words before the system does (rule 7.3): saving workouts and reading heart rate, at the first workout on the watch, never before. Refused, the workout still runs, with no heart rate, and is not saved; the iPhone offers the check-in by hand.
- `docs/native-modules.md`, `docs/release/` (store facts, both privacy forms, usage keys, listing, iPad and watch screenshots) and the privacy manifest change in the same pull request as the code they describe. The manifest's waiting entries for PRD-004 (branch `chore/next-native-privacy-manifest`) go in with this build: it is the next native one.

**Signing, by the owner, in Apple's portal, before the build**

1. App ID `com.automatos.fourteen.watchkitapp`, with HealthKit and App Groups.
2. App ID `com.automatos.fourteen.watchkitapp.widgets`, with App Groups.
3. App Group `group.com.automatos.fourteen.watch`, given to both.

Then profiles for the new targets, with `EXPO_NO_CAPABILITY_SYNC=1` as before. No Apple ID is typed into any tool.

Done on 22 December 2026, with a store profile for each of the four targets. No build has proved them yet.

## 10. How it is tested with no phone here

- **Pure first.** The cues, the room, the link's messages, who owns a workout and every layout are pure functions with tests that run in Node.
- **The watch's own logic** is a Swift package with nothing of Apple's screens in it, so `swift test` runs it in CI against the shared cases.
- **It compiles before it is paid for:** `native-compile.yml` gains the watch and its widgets.
- **Pictures of it.** A workflow, started by hand, opens each watch screen in a simulator on GitHub's machine at the smallest and largest sizes and keeps the pictures. The iPad's are made the way the website's phone screens were.
- **Only a real watch shows:** the taps, heart rate, the battery, the wrist-down screen and how the two behave apart. [A page for the owner](../release/DEVICE-CHECKS-PRD-009.md) lists those, in the order to try them.

## 11. What this changes in the pages before it

- **PRD-002, FR-23 and the store forms:** the app now writes one thing to Apple Health, a workout done with the watch.
- **PRD-003 US-308:** a home-screen widget's rule about dry answers also holds for a watch face. The watch's app may ask the question, because it is on the person's own wrist.
- **PRD-004 US-404:** "The ticks are never sent" stands for a person's own list. A group's list is shared, ticks included.
- **PRD-004 section 10:** "no watch app" ends here.
- **PRD-004 section 15:** sharing dinners with a group "only on Gerard's word": given, 22 Dec 2026.
- **PRD-007 section 7:** pictures of the recipes are now on a page: this one.

## 12. The order of work, and who can do it at once

**Why two releases.** An update over the air reaches only a build with the same native parts. Once a native change is on `main`, nothing more can reach the build on phones today. So Release 1 merges and ships first, then Release 2.

Each package is one agent, one branch and its own folders. A package changes a file it does not own only through the integrator.

| Package | What                                                                        | Owns                                                                                          | Starts when                |
| ------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | -------------------------- |
| **C1**  | Release 1's contract: `docs/api.md`, consent `2027-06`, empty routes, keys  | Shared files of Release 1 until it lands                                                      | Now                        |
| **P1**  | Recipe pictures: made, checked, served                                      | `server/assets/recipes/`, `server/src/book/pictures*`                                         | Now (samples to the owner) |
| **P2**  | Pictures in the app, recipes and workouts                                   | `src/book/`, `src/moves/`                                                                     | C1                         |
| **T1**  | Train together, server                                                      | `server/src/together/`, `server/src/routes/together*`, `server/src/live/`                     | C1                         |
| **T2**  | Train together, app                                                         | `src/together/`, `src/workouts/`                                                              | C1                         |
| **D1**  | A group's dinners, server                                                   | `server/src/dinners/`, `server/src/routes/dinners*`                                           | C1                         |
| **D2**  | A group's dinners, app                                                      | `src/dinners/`, `src/group-dinners/`                                                          | C1                         |
| **I1**  | Integrator of Release 1: merges, review, one pull request                   | Shared files after C1                                                                         | C1                         |
| **N0**  | The native ground: modules, targets, iPad on, signing list, a first compile | `app.json`, `package.json`, `plugins/`, `targets/`, `docs/native-modules.md`, `docs/release/` | Now, on its own branch     |
| **W0**  | The watch's design, from the brief, for the owner to pick                   | The design files                                                                              | Now                        |
| **V1**  | The voice                                                                   | `src/voice/`, `src/workouts/voice/`                                                           | N0, T2 merged              |
| **L1**  | iPad: the frame, the rail, two columns                                      | `src/shell/`, `src/ui/` layout files, `src/layout/`                                           | N0                         |
| **L2**  | iPad: each place, words and screenshots                                     | Each place's screen files, `*/strings.ts` "phone" lines                                       | L1, Release 1 merged       |
| **W1**  | The watch's logic: the player in Swift, the shared cases                    | `targets/watch/Core/`, `src/watch/cases/`                                                     | N0                         |
| **W2**  | The link, both ends                                                         | `src/watch/`, `targets/watch/Link/`                                                           | N0                         |
| **W3**  | The watch's screens                                                         | `targets/watch/Screens/`, `targets/watch/Look/`                                               | W0 picked, W1              |
| **W4**  | The workout session and Health                                              | `targets/watch/Workout/`, `src/health/`                                                       | W1                         |
| **W5**  | The watch face                                                              | `targets/watch-widgets/`                                                                      | W0 picked, N0              |
| **I2**  | Integrator of Release 2: merges, review, one pull request, one build        | Shared files                                                                                  | N0                         |
| **S1**  | The website                                                                 | `server/site/`                                                                                | Release 1 merged           |

Four can start now: C1, P1's samples, N0 and W0. The longest line is N0, W1, W3, I2.

**N0 answers these before anything is built on it:** does the watch target of `@bacons/apple-targets` 4.0.7 compile and sign beside the widget on SDK 54; do the watch's version and build numbers match the app's (the plugin writes `1.0` for the watch, and the app is `1.0.0`); does the link's library receive with the app closed; how large a note and a file may be. A "no" comes back here as a change to this page, never as a workaround.

**N0's answers** (22 December 2026; [native-modules.md](../native-modules.md), "Apple Watch"):

1. **Compile: yes. Sign: not proven.** The watch target compiles beside the widget, with our own
   `plugins/with-watch-app.js`: unsigned, on GitHub's Mac, with empty screens. The whole native compile has
   not been run since the watch's link and workout session went in. No build has signed anything.
2. **Version and build numbers: they match only because every key is in each `targets/*/Info.plist`**, and
   the same plugin stops Xcode generating a plist that would win with build number 1.
3. **With the app closed** (read in the library's code and Apple's pages, not seen on a device): a word from
   the watch wakes the iPhone app; one from the iPhone does not wake the watch app. Up to 1,000 events wait
   in memory only, so what must not be lost carries an id and is sent again.
4. **Sizes: Apple gives none.** Developers have measured 65,536 bytes for a message and 262,144 for the
   context. There is no figure for a file.

## 13. Owner decisions

My recommendation is first and stands unless the owner says otherwise.

| #   | Question                             | Options                                                                                                                                                                                                               |
| --- | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Pace in a room**                   | **(a) Recommended:** one start, own pace. (b) In step: everyone waits at each move for the slowest                                                                                                                    |
| 2   | **Whose voice**                      | **(a) Recommended:** the phone's own: at once, free, works with no signal. (b) Auto's natural voice from Automatos, fetched before the workout starts: nicer, needs the server's key to allow it, a wait and a signal |
| 3   | **A workout with the watch**         | **(a) Recommended:** saved to Apple Health, and counted from there. It fills the person's rings too. (b) Not saved: nothing new to ask for, and it stays "self-reported"                                              |
| 4   | **Heart rate**                       | **(a) Recommended:** shown on the watch only. (b) Not shown at all: one permission fewer                                                                                                                              |
| 5   | **Who may change a group's dinners** | **(a) Recommended:** the one who shared them, and the owner; anyone ticks and adds. (b) Anyone changes anything                                                                                                       |
| 6   | **iPad in the store**                | **(a) Recommended:** TestFlight first, the store when the owner has used it, since it cannot be taken back. (b) With the first store release                                                                          |
| 7   | **Lowest watch**                     | **(a) Recommended:** watchOS 10, which goes with iOS 17, the app's lowest. (b) watchOS 11: a little less to test, and fewer watches                                                                                   |

## 14. Not on this page

- A watch app that works with no iPhone at all, Wear OS, Apple TV and Mac.
- Runs with a map, distance or pace: Apple's own Workout app does them, and Fourteen already counts them.
- Heart-rate zones, calories and rings of our own.
- Speaking to a coach from the watch, or any microphone.
- Video in a room, or seeing each other.
- A picture for each recipe a person or Chef writes.
- The workout on the iPhone's Lock Screen. Worth its own look after this.
- A web version of the app.

## 15. Not checked

- Nothing here has run on a watch or an iPad. The facts about both are from Apple's pages, read 22 Dec 2026.
- Whether the build service's machine for SDK 54 has what a watch target needs. It compiles on GitHub's Mac, once a watch simulator is fetched for the icon; the build service's is not known.
- Whether the speech keeps talking when the phone's silent switch is on. A device check in V1.
- How the image tool does with 40 dishes in one style. The four samples answer that.
