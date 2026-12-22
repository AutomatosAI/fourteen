# PRD-001: Fourteen (working name): get fit with your mates, Powered by Automatos AI

|                     |                                                                                                                                                                                                                                       |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Status              | Written 12 December 2026. Brought in line with the designs on 13 December (the name, the crown, weight). The build started on 13 December with Wave 0 (section 9).                                                                    |
| Working name        | **Fourteen**: a perfect week scores 14 (seven dry days, five sessions, two for meeting your target). Gerard's pick for the proof of concept, 13 Dec. Not cleared (section 17). The name sits in one constant, so a rename is one line |
| Phones              | iPhone and Android (Gerard, 12 Dec)                                                                                                                                                                                                   |
| People in Automatos | End users in rooms (Gerard, 12 Dec)                                                                                                                                                                                                   |
| First version       | A small cut for January, for Gerard's own group (Gerard, 12 Dec)                                                                                                                                                                      |
| This file           | `docs/prd/PRD-001-FOURTEEN.md` in the app's repository                                                                                                                                                                                |
| Design              | Two rounds in Claude Design, finished 13 December 2026. In this repository: the token file and the vectors, `docs/design/` (section 12). The full canvas is kept outside the repository                                               |

How to read a claim:

- **[T]** read today in the code or a merged PRD, with its place.
- **[G]** Gerard's words or pick, 12 or 13 December 2026.
- **[R]** my recommendation. It stands unless Gerard changes it.
- **[?]** not checked. Each one is listed again in section 17.

---

## 1. Introduction

A group of friends wants to get fit in January: no drink, better food, the gym. They already have a WhatsApp group. WhatsApp cannot log a gym visit by itself, keep score, or bring a coach who knows everyone's numbers. Fourteen does those three things.

- Each person signs up, connects Apple Health or Health Connect, and joins a group from an invite.
- A workout recorded on the phone or watch counts as a check-in, with no typing.
- Each evening the app asks one question: dry today?
- The group has a chat with Auto in it, boards, a shared target, a weekly winner who holds the crown, and a forfeit for last place.
- Each person has private sessions with Auto, a Trainer and a Chef. What is said there stays there.
- On Sunday evening Auto posts the week's round-up.

The AI work runs in Automatos, as agents in the product's own workspace. The app and its server sign people in, keep the score, hold the key and relay. It is the fifth app on the family's template.

## 2. Goals

For the January cut:

- **G1.** In the first week of January 2027 every person in Gerard's group can install the app (iPhone and Android), join the group and see the board.
- **G2.** A workout recorded in Apple Health or Health Connect becomes a check-in without the person typing anything.
- **G3.** One tap a day records a dry day.
- **G4.** The group chat has Auto in it. Auto answers when mentioned and posts the Sunday round-up.
- **G5.** Nothing private reaches the group. A test proves that a fact from a private session, and a number the person has not shared, never appear in a group turn or on a board.
- **G6.** In week 4, at least 70% of the group still log a dry day or a check-in on 4 days of 7, counted by the server.

After January: photos, the group's book of recipes and workouts, the weight board, several groups, the hand-off to the sibling wellbeing app, then trainers.

## 3. Who it is for

- **First:** Gerard's own group. They are the test group for January.
- **Then:** any group of friends, a team at work, a family.
- **Later:** a trainer and their clients.
- **18 and over only.** This is the family's one minimum age. No app asks the age; it reads the store's age signal where the phone offers one.
- **Not for:** anyone who depends on alcohol, anyone under 18, anyone looking for a diagnosis or treatment. The first run says so in plain words (section 6.14).

## 4. What exists today

| Piece                           | What it gives this app                                                                                                                                                                                                       | Where                                                                                                                      |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| The app template                | The app's structure, the token shape, the primitives, the release steps                                                                                                                                                      | **[T]** Automatos Go's `docs/app-standard.md` and `docs/product-apps.md`                                                   |
| The product-server pattern      | Phone → the product's own server → Automatos. The server holds the one key. Clerk on the product's own application                                                                                                           | **[T]** Automatos Go's `docs/product-apps.md`, and a sibling wellbeing app, which is built this way (a private repository) |
| The product layer in core       | A product record, a server key with scopes, end users (`endUserId`), consent (a turn with none answers 409), lean agents, app context for one turn (up to 8,000 characters, never stored), memory per person, one erase call | **[T]** core `docs/PRDS/PRD-274-AUTOMATOS-FOR-PRODUCTS.md` §5                                                              |
| Rooms                           | A chat whose members are people and agents. A mention is data. An agent answers only when mentioned. One turn runs at a time. Mute, unread marks, search. Up to 50 members, 10 of them agents                                | **[T]** core `docs/PRDS/PRD-289-TEAM-CHAT.md` §5; `orchestrator/services/rooms/`; `config.py`                              |
| Private stays private in a room | In a room turn the agent reads no memory that is private to one person                                                                                                                                                       | **[T]** PRD-289 §5.6                                                                                                       |
| Apple Health reader             | Read only, through `@kingstinct/react-native-healthkit` 16.2.0                                                                                                                                                               | **[T]** The sibling app's health reader (a private repository)                                                             |
| The safety gate                 | Every message is checked before it is sent and every reply before it is shown, outside the model                                                                                                                             | **[T]** The sibling app's safety gate (a private repository)                                                               |

What does not exist:

- **A server key cannot open a room**, and a room admits only members of its workspace. **[T]** PRD-289 §5.2; `orchestrator/services/rooms/eligibility.py`
- **A room message is text only.** **[T]** `orchestrator/api/rooms_models.py`
- **Core's room push** goes to workspace members' devices, on a mention only. **[T]** PRD-289 §14
- **No phone has a room screen.** Neither Automatos Go nor the sibling app calls `/api/rooms`. **[T]**
- **No Health Connect code, and no Android release** anywhere in the family. The standard says iOS first, Android kept compiling, with one item owed before any Android release. **[T]** app standard 15.1
- **The sibling app sends no remote push** (its nudges are local notifications). **[T]**

## 5. Decisions

### 5.1 Made by Gerard, 12 and 13 December 2026

| #   | Decision                                                                                                                                                                                              |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | The first version runs on iPhone and Android                                                                                                                                                          |
| D2  | The people in a group are end users in Automatos rooms. The app follows the sibling app's pattern                                                                                                     |
| D3  | A small cut for January, for his own group                                                                                                                                                            |
| D4  | The working name is **Fourteen**, for the proof of concept (13 Dec, from the design round). It replaces the Greek word asked for on 12 Dec. Whether it stays for a store release is open (section 18) |
| D5  | Everyone has private sessions with any agent, beside the group                                                                                                                                        |
| D6  | What the platform learns across users is recipes and workouts only. Personal data for training models is later, with consent                                                                          |
| D7  | The sibling wellbeing app is a partner app. Someone who wants to step away from the group is offered it                                                                                               |
| D8  | Real trainers, paid for one-to-ones: later                                                                                                                                                            |
| D9  | A person who has the app invites their friends                                                                                                                                                        |
| D10 | The weekly prize is **the crown**, drawn as lit dots on a dot board (13 Dec, from the design round). It replaces the wreath                                                                           |
| D11 | **Weight in kilos never leaves the phone** (13 Dec, from the design round). Only a percent change can, and only when the person shares it                                                             |
| D12 | Check-in facts (type, minutes, time) and the daily dry answer leave the phone for the product server, and the server works out the scores (13 Dec). Weight stays on the phone (D11)                   |
| D13 | The app's repository is public, like Automatos Go's (13 Dec)                                                                                                                                          |

Family decisions that already stand: always Clerk, on the product's own application; payments by Stripe direct; a native app with no web views; the AI work runs in Automatos; Go is the template.

### 5.2 Recommended [R]

| #   | Recommendation                                                                                                                                                                                                                                                            | Why                                                                                            |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| R1  | A check-in is a recorded workout of 20 minutes or more. One counts per day. A manual check-in is allowed and marked "self-reported"                                                                                                                                       | No typing for most people; nobody without a watch is shut out                                  |
| R2  | A dry day is one answer a day. A slip costs that day, not the season                                                                                                                                                                                                      | The day a streak breaks is the day people quit, and a rule that punishes honesty invites lying |
| R3  | The week score (section 6.4) decides who holds the crown. Weight never scores                                                                                                                                                                                             | Effort is fair across body sizes; weight is not                                                |
| R4  | Weight is off by default and private. The phone works out the percent change, because kilos never leave it (D11). Shared, which comes with the weight board after January, the group sees that percent only. No more than 1% of body weight counts towards rank in a week | Raw kilos favours the biggest person and rewards crash dieting                                 |
| R5  | Auto, Trainer and Chef are all members of the group's room. Each answers only when mentioned, which is core's rule. Only Auto posts by itself                                                                                                                             | Any agent can be called on, and the chat stays the group's                                     |
| R6  | A model never writes a number. Tables come from the server; Auto writes the words around them                                                                                                                                                                             | A wrong score in the round-up would cost the group's trust                                     |
| R7  | Scores, check-ins, dry days, groups, invites and push tokens are kept by the product server. Everything a model writes comes from an Automatos agent                                                                                                                      | Sums are not AI work. Gerard's yes, 13 December (D12)                                          |
| R8  | Push is sent by the product server through Expo, as the template does it                                                                                                                                                                                                  | One way of doing push across the family                                                        |
| R9  | Auto never jokes about a person's body, weight or a slip. Banter is about effort and absence                                                                                                                                                                              | Fun for the group must not cost one person                                                     |
| R10 | In January a person is in one group, and a group holds up to 20 people                                                                                                                                                                                                    | Smallest thing that works for the test group                                                   |

## 6. How it works

### 6.1 Groups and seasons

- A **group** is a set of people with one chat, one set of boards and one season at a time.
- A **season** has a start date, an end date, a group target and a forfeit. The January preset runs Friday 1 January to Sunday 31 January 2027.
- A **week** runs Monday to Sunday in the group's time zone. The first week of January is short: Friday to Sunday.
- When a season ends the final table is fixed, the forfeit is named, and the owner is offered the next season.

### 6.2 Check-ins

- The phone reads workouts from Apple Health or Health Connect, read only.
- A workout of 20 minutes or more on a day makes that day a check-in day. A second workout the same day shows in the person's own history and does not score twice.
- A manual check-in takes a type and a length, and shows the words "self-reported" to the group.
- The group sees: name, type, minutes, and the time. Never where.

### 6.3 Dry days and the pint button

- **The daily question.** At 21:30 local time the app asks "Dry today?". The answers are "Yes" and "I had a drink". Yesterday can still be answered until noon.
- **A slip** takes that day out of the dry count and resets the person's own streak. The season's dry days keep counting. The screen says "Back on it tomorrow", and nothing about failing.
- **The pint button** is on the home screen, in reach without scrolling. Pressing it asks one thing: "Just Auto" or "Tell the group".
  - "Just Auto" opens a private turn with Auto at once.
  - "Tell the group" also posts an event line and a push: "Bob is thinking about a pint. Talk him out of it."
- The next morning the app asks, privately, how it went.
- Three presses in seven days, or a message that reads as more than a craving, and Auto offers the sibling wellbeing app in the private session (section 6.10). Never in the group.

### 6.4 The week score, the boards, the crown and the forfeit

**The week score**, out of 14:

| Points           | For                                          |
| ---------------- | -------------------------------------------- |
| 1 a day, up to 7 | Each dry day                                 |
| 1 a day, up to 5 | Each check-in day                            |
| 2                | Meeting your own session target for the week |

- **The crown** goes to the highest week score, and is shown beside that person's name for the following week. A tie shares it.
- **Boards** (January): Week, Season, Sessions, Dry days. Each pins the person's own row. The Week board names "most improved": the biggest rise on the week before.
- **The group target** is two bars for the season: sessions and dry days, each against a number set when the season starts. Auto proposes the numbers (people × 3 sessions × weeks; people × days) and the owner can change them. Until the owner sets a number of their own, the proposed targets follow the number of people in the group, so they grow as friends join. **[R]**
- **The forfeit** is one line of text set at the start: "Last place buys dinner on 1 February." It shows with the target bars all season. At the season's end the app names who owes it. The app handles no money.
- **The weight board** (after January, section 9) ranks percent change since the season's start, for people who picked "Share as percent". The phone sends the percent; the server never holds kilos.

### 6.5 The group chat

- One room per group. The members are the group's people, Auto, Trainer and Chef.
- A person posts at any time, and no agent runs. An agent answers when it is mentioned. This is core's rule today.
- The screen shows **one timeline**: the room's messages, and event lines from the product server (a check-in, a pint-button ping, a new member, the crown changing hands). An event line is fixed text, not AI.
- A mentioned agent is given the room's recent messages by core. The product server adds the week's board and the recent events as app context for that turn only.
- Every agent message carries the small AI caption and can be reported.
- A person can mute the group, leave it, report a message and block a person (section 6.13). The group's own settings (targets, forfeit, members, invite, mute, banter level, leave) sit on one screen, opened from the chat's header. Only the owner changes the targets and the forfeit. When the owner leaves, the longest-standing member becomes the owner. **[R]**

### 6.6 Private sessions

- Each person has a private thread with **Auto**, **Trainer** and **Chef**. These are ordinary product turns: `POST /api/chat` with the agent and the person's `endUserId`.
- What an agent learns in a private session is that person's memory. A room turn does not read it.
- **The profile** (goals, injuries, food the person likes or avoids, kit, usual days) is written as the person's memories, so every agent can use it, and the person can see and forget each one.
- A private turn may carry a one-line body summary made on the phone, as the sibling app does, behind a switch.

### 6.7 The Sunday round-up

- Sunday at 19:00 in the group's time zone, the product server asks Auto to post in the room.
- The message has two parts. A **table** drawn by the app from the server's numbers: the week's scores, the crown, most improved, the target bars. Then **Auto's words**: a line for each person, in the group's banter level, and one line about the week ahead.
- A person who has stepped back (section 6.10) is not in the table or the words.

### 6.8 Food, recipes and workouts (after January)

- A person posts a food picture or a recipe in the group. Mentioning Chef gets an answer about it: what is in it, how to make it, a lighter version.
- "Add to the book" saves a recipe or a workout to the group's book.
- Later, an item can be published to every group after a check, with no personal data attached (D6).

### 6.9 Notifications

| Push                        | Default | Notes                                                    |
| --------------------------- | ------- | -------------------------------------------------------- |
| A mention of you            | On      |                                                          |
| A new message in the group  | On      | Off with mute                                            |
| A mate checked in           | On      | The mate can switch off "tell the group when I check in" |
| A pint-button ping          | On      |                                                          |
| The Sunday round-up         | On      |                                                          |
| "3 of 5 have trained today" | On      | At 18:00, once a day, only if you have not               |
| The daily dry question      | On      | A local notification, not a push                         |

- Quiet hours are 22:00 to 07:00 unless changed. A push never carries a private number.
- No more than 12 pushes a day reach one person; past that they wait for the next open.

### 6.10 The sibling wellbeing app, and stepping back (after January)

- **Step back** is a switch in the person's settings. It takes them off the boards and stops their check-in pushes. They stay in the chat. The group is shown no reason.
- **The offer of the sibling app** is made by Auto in a private session only: after a slip the person brings up, after three presses of the pint button in a week, or when the person says they want out of the group. It opens that app's store page.
- The sibling app has its own sign-in. Nothing is carried between the two apps unless the person links them, and linking is not designed here.

### 6.11 Invites

- The group's owner gets a link and a six-character code. Both stop working after 7 days or when the owner cancels them.
- The link opens the app at "Join", or the store if the app is not installed.
- The invite card is an image: the group's name and the inviter's own shared numbers. "9 days dry, 4 sessions in. Join me."
- The owner can remove a person. A removed person's messages stay; their scores leave the boards.

### 6.12 What leaves the phone

PRD-003 section 8 changed this table on 16 December 2026: the weight percent and the week's averages can now leave the phone, each behind its own switch and the consent wording `2027-03`. On 22 December 2026 the week's averages became an iPhone's only, and nothing read from Health Connect reaches a coach, a check-in included (`docs/release/health-declaration.md`, "What a coach is given on Android").

| What                                                                                             | Where it goes                                                                                                                                                                                                                                          | When                                                                                        |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| Sign-in                                                                                          | Clerk                                                                                                                                                                                                                                                  | Always                                                                                      |
| A check-in: type, minutes, time                                                                  | The product server; shown in each of the person's groups with a season running that day                                                                                                                                                                | When a workout qualifies, after the person agreed at first run                              |
| The dry answer                                                                                   | The product server, in each of the person's groups; a group sees the count                                                                                                                                                                             | Daily                                                                                       |
| Weight in kilos, and the season's starting weight                                                | Nowhere. They stay on the phone                                                                                                                                                                                                                        | Never                                                                                       |
| Weight as percent change since the season's start                                                | The product server, which keeps only the figure the board shows; shown to that group on the Weight board. Never to a coach                                                                                                                             | Only while the person has "Share as percent" on for that group, after agreeing to `2027-03` |
| Messages in the group                                                                            | The product server, then Automatos                                                                                                                                                                                                                     | When sent                                                                                   |
| Messages in a private session                                                                    | The product server, then Automatos                                                                                                                                                                                                                     | When sent                                                                                   |
| The week's averages: sessions and minutes, hours asleep a night, resting heart rate, steps a day | With a private turn to Auto, Trainer, Physio or Sleep, as app context: the product server and Automatos keep none of it, and the coach's model company gets it for that reply. Never Chef, never the group. The reply is kept and may mention a figure | Only while "Let coaches see my week" is on, on an iPhone, after agreeing to `2027-03`       |
| A photo the person adds                                                                          | The product server, for 90 days at most; the group sees it. A coach gets one only when the person sends it to one, and only while the server allows it                                                                                                 | When the person adds one, after agreeing to `2027-02`                                       |
| Each reading of heart rate, sleep, steps, distance, and every other raw sample                   | Nowhere. They stay on the phone                                                                                                                                                                                                                        | Never                                                                                       |
| The phone's notification address (push token)                                                    | The product server and Expo, then Apple or Google                                                                                                                                                                                                      | When the person allows notifications                                                        |
| A report: the item, the reason and the note                                                      | The product server; a report on a coach's private reply also Automatos                                                                                                                                                                                 | When the person reports something                                                           |

The consent step says exactly this and no more, and names the AI companies the product's agents run on.

### 6.13 People talking to people

This is new for the family: the other apps have no user-to-user content.

- Every message in the group can be reported. A report goes to the product server and to a named contact.
- A person can block another: the blocked person's messages are hidden for them.
- The owner can remove a person.
- The first run carries the group rules in three lines.

### 6.14 Safety

- **Not medical.** The app and its agents never diagnose, treat or prescribe. Trainer and Chef give general guidance and say when to see a professional.
- **Alcohol.** The first run says: "This is for cutting out social drinking. If you drink heavily most days, talk to a doctor before you stop: stopping suddenly can be dangerous." Auto's persona carries the same rule.
- **Weight.** Auto never praises fast loss and never comments on a body. The cap in R4 holds on the board.
- **The gate.** Private sessions and the pint button use the sibling app's safety gate as it is: checked before send and before show, outside the model. The group chat is section 18, question 4.

## 7. Who talks to whom

```
phone app  ──►  product server  ──►  Automatos API
(Clerk session     (one server key;        (agents, rooms, memory;
 token)             scores, groups,          the only AI)
   │                invites, push tokens)
   ├──►  Clerk (the product's own application)
   └──►  Expo push  ◄── product server
```

- The app calls its own server and nothing else. It holds no Automatos key, address or workspace id.
- The product server makes each person an id of its own, `<product>:<random id>`, with no name or email in it.
- The product has one workspace in Automatos. Its agents live there. Each group's room lives there.
- The product server keeps, in its own Postgres: people, consent, groups, seasons, invites, check-ins, dry days, shared weight percents (after January), event lines, sharing switches, push tokens, reports and blocks.

## 8. What core needs

These are changes to `automatos-ai`. Each needs its own PRD there, written without this product's name (core is public), and each touches who may reach a room, so each needs the maintainer's yes before it is built.

| #   | Change                                                                                                                                                                                                                                                                                                                                                                                                                    | Needed for                                                                                                   |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| C1  | **A product's end users can be members of a room, through the product's key.** A member may be a person of the workspace, an agent, or an end user. A message may be written by an end user. A mention may name one. The key carries room scopes and always states which end user it acts for; core checks that end user is a member. The product gives each member a display name. Today a server key cannot open a room | January                                                                                                      |
| C2  | **A room turn takes app context from the product**, for that turn only, as a private turn does                                                                                                                                                                                                                                                                                                                            | January                                                                                                      |
| C3  | **A product can ask an agent member to post in a room** without a person's message showing                                                                                                                                                                                                                                                                                                                                | January (the round-up)                                                                                       |
| C4  | **Erasing an end user removes the text of their room messages** and leaves a "removed" line, as it does for a workspace member today                                                                                                                                                                                                                                                                                      | January                                                                                                      |
| C5  | **A room message may carry a picture** from a product's key, and a mentioned agent can read it                                                                                                                                                                                                                                                                                                                            | After January                                                                                                |
| C6  | **Room events reach the product server as they happen**, for a live chat                                                                                                                                                                                                                                                                                                                                                  | After January. Until then the app reads again on open, on a push and on a short timer while the chat is open |

Also: `ROOMS_ENABLED` is off by default and must be on where the product runs. **[T]**

## 9. Waves and stories

Every story is done when its checks pass in CI (typecheck, lint, tests, and the bundle for both phones). A story with a screen adds one line: what Gerard sees on a device. Nothing runs on the Mac but the repo's pure-Node checks.

The split after Wave 1 is my proposal.

### Wave 0: set up (no app code)

**US-001: The product in Automatos.**
As the owner, I want a product record, a workspace and one server key, so the server can act for people.

- [ ] The product record exists with its owner workspace and retention in days
- [ ] The key's scopes are the least it needs: `agents:chat`, `memory:read`, `memory:write`, and the room scopes C1 adds
- [ ] The key is in the server's settings only; the key scan in CI passes
- [ ] A turn for a person with no consent on record answers 409

**US-002: The agents.**
As a person, I want Auto, Trainer and Chef to sound right and keep the rules.

- [ ] Three lean agents exist in the product's workspace, their personas seeded as data
- [ ] Each persona carries: not medical; the alcohol line; never a joke about a body, weight or a slip
- [ ] A local set of test prompts (kept out of the repo) passes on all three before Wave 1 ships

**US-003: The repo and the server.**
As a builder, I want the app's repo made from the template.

- [ ] The app starts from the Go template at its current commit, with `TEMPLATE.md` saying what was kept, removed and changed
- [ ] The server follows the shape of the sibling app's server, with its own package, lockfile and CI job
- [ ] The app has its own Clerk application, with sign-up on
- [ ] CI is green on the empty app for iOS and Android bundles

### Wave C: core (in `automatos-ai`)

**US-C1 to US-C4** are the changes C1 to C4 in section 8, one story each, in core's own PRD.

### Wave 1: the January cut

**US-101: Sign up, sign in, sign out.**

- [ ] A new person signs up with an email code on the product's own Clerk application
- [ ] The first screen carries the policy and the Terms, opened in the system browser
- [ ] Sign out clears the phone as the template does
- [ ] Device check: sign up, close the app, open it signed in

**US-102: Consent.**

- [ ] The consent step shows section 6.12's table in plain words and names the AI companies
- [ ] "Agree and continue" records the wording's version on the server, then in Automatos, before any turn
- [ ] A person who has not agreed reaches no screen that sends anything

**US-103: Start a group and invite.**

- [ ] A person names a group, becomes its owner, and gets a link and a six-character code
- [ ] The room is made in Automatos with the owner, Auto, Trainer and Chef as members
- [ ] The link and code stop working after 7 days or on cancel
- [ ] Device check: share the invite card from the share sheet

**US-104: Join a group.**

- [ ] The link opens "Join" through the app's one table for links from outside; a bad or expired code says so in words
- [ ] Joining adds the person to the group and to its room
- [ ] A 21st person is refused with a clear message

**US-105: Read workouts on iPhone.**

- [ ] The app asks in its own words before the system prompt, and says what is read and why
- [ ] Workouts are read from Apple Health, read only
- [ ] "Not now" is respected as the template's ask policy says

**US-106: Read workouts on Android.**

- [ ] Workouts are read from Health Connect, read only, in an `*.android.ts` twin beside the iPhone file
- [ ] A phone without Health Connect is told so and offered manual check-ins
- [ ] The Android bundle check passes in CI

**US-107: Check-ins.**

- [ ] A workout of 20 minutes or more makes that day a check-in day and is sent to the server once
- [ ] A second workout the same day does not score
- [ ] A manual check-in shows "self-reported" to the group
- [ ] The group sees name, type, minutes and time, never a place

**US-108: Dry days.**

- [ ] The 21:30 question arrives as a local notification and as a card on the home screen
- [ ] "I had a drink" takes that day out of the count and shows "Back on it tomorrow"
- [ ] Yesterday can be answered until noon, and not after

**US-109: Weight, private.**

- [ ] Weight is "Off" or "Only me". "Share as percent" is not offered until the weight board exists (Wave 2)
- [ ] With "Only me", the phone reads weight from Health or takes it typed, and keeps it and the season's starting value on the phone only
- [ ] The person sees their own percent change since the season's start, worked out on the phone
- [ ] No request the app sends carries a weight, in kilos or as a percent (a test on the request bodies proves it)
- [ ] On a new phone the starting value is read again from Health where Health has it; a typed one is asked for again

**US-110: The week score, the boards and the crown.**

- [ ] The server works out the week score exactly as section 6.4 says, with tests for a tie, a slip and a short first week
- [ ] The Week, Season, Sessions and Dry days boards each pin the person's own row
- [ ] The crown shows beside last week's winner, with a word as well as the mark

**US-111: The group target and the forfeit.**

- [ ] The owner sets, or accepts, the two targets and one line of forfeit text when the season starts
- [ ] Both bars show on the home screen and in the round-up, and the forfeit line shows with them on the home screen
- [ ] At the season's end the app names who owes the forfeit

**US-112: The group chat.**

- [ ] The screen shows messages and event lines in one timeline, in time order
- [ ] Typing `@` offers the room's members; a mention is sent as data
- [ ] An agent's message carries the AI caption and "Report this"
- [ ] The app reads again on open, on a push, and every few seconds while the chat is open
- [ ] Device check: two phones in one group see each other's messages

**US-113: Private sessions.**

- [ ] Auto, Trainer and Chef each have a private thread, streamed as the template's thread is
- [ ] A fact told to Auto in private is not in the context of a room turn (a test on the server's request proves it)

**US-114: The Sunday round-up.**

- [ ] At 19:00 on Sunday in the group's time zone the server asks Auto to post
- [ ] The table is drawn from the server's numbers; no number in it comes from the model
- [ ] A person who has not agreed, or has left, is in neither the table nor the words

**US-115: The pint button.**

- [ ] The button is in reach on the home screen without scrolling
- [ ] One press offers "Just Auto" and "Tell the group"
- [ ] "Tell the group" posts one event line and one push
- [ ] The private follow-up question arrives the next morning

**US-116: Push.**

- [ ] The phone registers its Expo push token with the product server, after the app's own ask
- [ ] Each push in section 6.9 is sent, honours mute and quiet hours, and carries no private number
- [ ] The 12-a-day cap holds (a test proves it)

**US-117: What the group sees.**

- [ ] One screen lists each thing the group can see about the person, each with a switch
- [ ] Every number on the home screen is labelled "Only you" or "The group sees this"

**US-118: What Auto knows about me.**

- [ ] The person sees their memories and can forget one, as the pattern has it

**US-119: Leave, and Delete all my data.**

- [ ] Leaving a group takes the person off its boards and out of its room
- [ ] Delete all erases in Automatos first (memories, private threads, the text of room messages, consent), then the Clerk user, then the server's record, then the phone
- [ ] An erase test runs end to end before launch

**US-120: Report and block.**

- [ ] Any message in the group can be reported; a person can be blocked; the owner can remove a person

**US-121: The safety gate.**

- [ ] The sibling app's gate runs on every private turn and on the pint button, before send and before show
- [ ] The first-run alcohol line is a tested string

**US-122: Onto the phones.**

- [ ] An iPhone build reaches Gerard's group through TestFlight
- [ ] An Android build reaches the Android phones in the group
- [ ] The template's release audits pass: no analytics or crash SDK, no web view, honest usage strings

### Wave 2: the February season

Pictures in the chat and on a check-in (needs C5). Chef reads a picture. The group's book. The weight board, and "Share as percent" with it (the phone sends the percent, never kilos). Several groups for one person. Step back. A season after January. The private "since you stopped" line from the phone's own health data (resting heart rate, sleep). A home-screen widget. "Who is training tomorrow?"

### Wave 3: for strangers

The offer of the sibling app. Physio and Sleep agents. A live chat (needs C6). The store releases, with their listings and ratings.

### Later

- **Trainers (D8).** A coach role in a group; Auto drafts a programme and the trainer approves it; paid one-to-ones by Stripe direct.
- **The shared library (D6).** Recipes and workouts published across groups, rated, with no personal data.
- **Personal data for training models (D6).** Only with its own consent, and only once designed.

## 10. Functional requirements

- **FR-1.** The app calls its own product server only.
- **FR-2.** No Automatos key, address, token or workspace id is in the app.
- **FR-3.** People sign in with Clerk on the product's own application. Sign-up is in the app. No social sign-in.
- **FR-4.** No turn is sent for a person before consent is recorded on the server and in Automatos.
- **FR-5.** The server makes each person's id itself, with no name, email or device id in it.
- **FR-6.** Health data is read only. Nothing is written to Apple Health or Health Connect.
- **FR-7.** A raw health sample never leaves the phone. Only what section 6.12 lists is sent.
- **FR-8.** A check-in counts once a day for the score.
- **FR-9.** The week score is worked out by the server from section 6.4's table.
- **FR-10.** Weight in kilos never leaves the phone. A percent change is sent only when the person picks "Share as percent" (after January), and it is the only form another person ever sees.
- **FR-11.** An agent in the group runs only when mentioned, or when the product asks Auto for the round-up.
- **FR-12.** A room turn's context holds no private-session memory and no unshared number.
- **FR-13.** A number shown in a round-up, a board or an event line comes from the server, never from a model's text.
- **FR-14.** Every agent message shows the AI caption and can be reported.
- **FR-15.** Every message in the group can be reported, and any person can be blocked.
- **FR-16.** Push is sent by the product server through Expo. It honours mute, quiet hours and the daily cap, and carries no private number.
- **FR-17.** The server keeps a turn limit per person per day, beside the key's own limits.
- **FR-18.** Delete all erases in Automatos, then Clerk, then the server, then the phone, in that order.
- **FR-19.** The app states one minimum age, 18, and asks no age question.
- **FR-20.** Every user-facing word is in a strings file; the reviewed safety lines are tested strings.
- **FR-21.** "Powered by Automatos AI" shows on first run and in About.
- **FR-22.** The name is read from one constant.
- **FR-23.** No analytics, tracking or crash SDK, and no web view.
- **FR-24.** A person's location is never read or sent.

## 11. Non-goals

- No calorie or macro counting, and no number estimated from a food picture.
- No location and no gym geofence.
- No money: no stakes, no pot, no payments in the January cut.
- No diagnosis, treatment, meal plan for a medical condition, or advice on medicines.
- No public feed, no following strangers, no search for groups.
- No profile photos in January: people show as initials.
- No training of models on personal data.
- No voice in January.
- No web app.

## 12. Design

The screens were designed in Claude Design in two rounds and came back finished on 13 December 2026. The full canvas (126 frames) is kept outside this repository. In it: the token file as the designer wrote it, `docs/design/fourteen-tokens.json`, and the crown and app icon as vectors, `docs/design/vectors/`.

**The look to build** is the canvas's current set: the name Fourteen, a crown drawn as lit dots on a dot board, black and white with one accent colour, in light and dark. The wreath look of the first brief is archived and is not built.

**The handoff against app standard 16.1.** The token file fills every shared colour role in light and dark and names the app's own (the pale fills, the scrim, the dot board's lit and unlit dots, the fills behind initials). No frame holds a colour that is not a token. Every text pair is 4.5 to 1 or better, and the accent is 3 to 1 or better on the page, on a card and on its own pale fill: the accent is for graphics, never for words. The component sheets are drawn in light and in dark with the three state blocks. Three things are left to the build, and `TEMPLATE.md` records them: the designer's step names for radii, spacing and shadows are mapped to the template's; Auto's avatar uses the real Automatos sail where the frames draw a stand-in; frames use in-between sizes that the build snaps to the nearest step. The build is checked against the handoff (16.2).

Shell: tabs, five at most, each with its word: **Today · Group · Boards · Coaches · Me**.

## 13. Where it follows the family's patterns, and where it differs

| Pattern                                              | This app                                                                                                                                                                                                                                                                     |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sign-in: always Clerk, the product's own application | **Follows.** It adds sign-up in the app, which the sibling app does not have                                                                                                                                                                                                 |
| The app talks only to its own server                 | **Follows**                                                                                                                                                                                                                                                                  |
| Keys only on the server (R1, R2, R9)                 | **Follows**                                                                                                                                                                                                                                                                  |
| Consent, retention, erase (R4 to R7)                 | **Follows**, with more to erase: room messages (C4)                                                                                                                                                                                                                          |
| The AI work runs in Automatos                        | **Follows.** Sums and counters are the server's (R7). Gerard's yes, 13 December (D12)                                                                                                                                                                                        |
| Push: Expo, registered with the product's server     | **Follows** the template. Differs from the sibling app, which has none                                                                                                                                                                                                       |
| Health data: no raw sample leaves the phone          | **DEVIATES in part.** Check-in facts go to the server, because a shared board needs them. Weight in kilos stays on the phone (D11); after January a percent goes only when the person shares it. Gerard's yes, 13 December, for the check-in facts and the dry answers (D12) |
| A server key cannot open a room                      | **DEVIATES**, by D2. A core change (C1)                                                                                                                                                                                                                                      |
| iOS first, Android kept compiling                    | **DEVIATES**, by D1. This is the family's first Android release. What is pattern (release steps, the owed sign-out fix, push) goes into the Go template first, then is copied here                                                                                           |
| No user-to-user content                              | **New.** Report, block and remove (section 6.13)                                                                                                                                                                                                                             |

## 14. Rules it has to answer

- **Apple, sharing personal data with a third-party AI (5.1.2(i), revised 13 November 2025).** The app must say where personal data goes and get explicit permission first. The consent step does this. Read today in press coverage, not in Apple's own text.
- **Apple and Google, health data.** Health data is not used for advertising and is shared only with permission. **[?]**
- **Apple, user-generated content (1.2).** Report, block, filtering and a contact. Section 6.13 covers it. **[?]**
- **GDPR.** Health data and alcohol use are special-category data: explicit consent, a way to see it, and erase. Sections 6.12, US-118 and US-119.
- **The AI notice.** The small caption wherever an AI writes; no model pretends to be a person.
- **Age.** 18 and over, by the store rating and the Terms, read from the store's age signal where offered.

## 15. How we will know it worked

Counted by the server. There is no analytics SDK.

- Everyone in Gerard's group joined within 3 days of their invite.
- At least 80% of check-ins came from a recorded workout, not typed.
- G6: 70% still logging in week 4.
- The Sunday round-up was opened by most of the group within 24 hours.
- No report of a private fact or an unshared number reaching the group.
- A private reply starts within 3 seconds for most turns.
- The group runs a February season.

## 16. Risks

| Risk                                                                                     | What reduces it                                                                          |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| The date. Wave 1 is 22 stories plus four core changes, in 20 days that include Christmas | Section 18, question 2: agree now what gives way first                                   |
| C1 changes who may reach a room, on a public repo                                        | Its own PRD and review in core; scopes on the key; a member check on every call          |
| The first Android release in the family                                                  | Pattern work goes into the template first; an internal build, not the store, for January |
| Auto says something wrong about a person's body or drinking                              | Persona rules, the test prompts in US-002, Report this                                   |
| A model's number is wrong                                                                | FR-13: numbers come from the server                                                      |
| Cost of turns                                                                            | Lean agents, a per-person daily limit (FR-17), the key's own limits                      |
| People lie about dry days                                                                | It is a game among friends; R2 makes honesty cheap                                       |
| A group goes quiet in week 3                                                             | The group target, most improved, the weekly reset, the round-up                          |

## 17. Not checked

- How the template registers and sends Expo push today. I relied on the earlier decision that it is the family's way and did not re-read the code.
- Whether a product's key can already start an agent post into a room by another route (a Playbook), which would make C3 smaller.
- What a personal chat does with a picture today, which C5 would extend.
- `react-native-health-connect` or another Health Connect library on Expo SDK 54: none is chosen.
- How an Android test build reaches the group (Play's internal testing, or a direct install), and what Play asks of an app that reads Health Connect.
- Apple's rules 1.2, 3.1.3(d) and 5.1.3: from memory, not re-read today.
- TestFlight's limits for testers outside the team.
- Which AI companies the product's agents will run on, for the consent step's wording.
- The size of Gerard's group, and how many are on Android.
- No name has had a trademark check. Each had one web search. The search for Fourteen found no fitness app with the name; its App Store listing, its domain and its trademark are not checked.

## 18. Open decisions for Gerard

| #   | Question                                                                                                                                                                                                                                 | My recommendation                                                                                                                                                            |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **The name, before a store release.** Fourteen is the working name (D4). Keep it, or go back to a Greek word: Kotinos (the olive wreath; KOH-tee-nos), Amilla (friendly rivalry; AH-mee-la) or Parea (your circle of friends; pa-REH-a)? | Keep Fourteen for January. Before strangers see it, clear it (App Store, domain, trademark) and settle that the week score stays out of 14, because the name is the score    |
| 2   | **If the date is at risk, what gives way first?**                                                                                                                                                                                        | First the Android health read (Android people check in by hand). Then the in-app chat (the group stays on WhatsApp; boards, check-ins, dry days and the round-up still ship) |
| 3   | **Health numbers leaving the phone** (section 13). Check-in facts always. Weight in kilos never; in January nothing about weight leaves the phone                                                                                        | **Decided 13 December: yes** (D12). Check-in facts and dry answers go to the product server, which works out the scores                                                      |
| 4   | **The safety gate in the group chat.** The sibling app's gate stops a crisis message from being sent. In a group the readers are the person's friends                                                                                    | Send the message, and show the person the support sheet as well                                                                                                              |
| 5   | **The weight cap** (R4), for the weight board after January: no extra rank past 1% of body weight a week                                                                                                                                 | Keep it                                                                                                                                                                      |
| 6   | **The banter levels.** Gentle, Banter, Merciless, set by the owner, all under R9                                                                                                                                                         | Three levels; Banter by default                                                                                                                                              |
