# Fourteen

Fourteen is a phone app for getting fit with your mates: a small group trains, keeps dry days and
cheers each other on through a season. Powered by Automatos AI.

It is a native Expo app for iPhone, iPad and Android, built from the Automatos Go template
(https://github.com/AutomatosAI/automatos-go); `TEMPLATE.md` says what was kept, removed and
changed. The app talks only to Fourteen's own server, in `server/`.

Wave 0 laid the foundation: the five places (Today, Group, Boards, Coaches, Me) and Settings. Wave 1
is under way. Built so far: the first run, sign-up and sign-in with an email code, consent, the
person's name, starting a group and sharing its invite, joining by code or link, Group settings;
targets, Today with the dry question and check-ins, the boards and the crown, Me's month and the
season's end; workouts from Apple Health and Health Connect, weight kept on the phone, the daily dry
reminder and the invite card; and the coaches in private threads, the group
chat with mentions and the Sunday round-up, the pint button, What Auto knows, and the safety gate
that screens what is sent and shown (`docs/safety.md`); pushes from the group (with the person's
permission), choosing what the group sees, muting a group, leaving a group and removing a person,
reporting a message or a coach's reply and blocking a person, and deleting all your data. Every
day (PRD-002): workouts you can follow one move at a time and recipes, from the app, Trainer and
Chef, kept in your own book or the group's; the week's challenge; cheers and who's training; and
the drinks not had and money kept, worked out on the phone; photos for the group, a check-in or a coach (a coach is sent one only when the server's setting is on); and steps, distance, sleep and resting heart rate, read on the phone and shown only to the person.
The full app (PRD-003): up to five groups for one person; Step back (off the boards, still in the
chat); a weight percent shared with a group, if the person chooses, never the kilos; two more
coaches, Physio and Sleep; the week's averages sent to a coach with a private message, if the person
chooses (iPhone and iPad only); a card that offers a kind way out; the group chat live; home-screen widgets; and the
store's age signal, read on the phone.
The week ahead (PRD-004): a suggested week to keep or change, and the group's week with "Me too"; big
nights marked ahead; a week of dinners from Chef with one shopping list; programmes from Trainer that
step up; "Training now"; pictures of how to do a move; a picture of your week to share; leagues
between groups; and a group's goal, a tally of money kept that the app never holds or moves. The
libraries (PRD-005 to PRD-007): every move in Fourteen's own copy of wger, with how to do it; and
recipes and workouts Chef and Trainer wrote once for everyone, to scroll without asking a coach, each
recipe with its calories and protein a portion. Together (PRD-009, its first release): train together,
one workout started at the same moment with each person's place in it on every phone; a week of dinners
shared with a group, with one shopping list everyone ticks; and pictures: move pictures beside a
workout's moves, and a place for one on each recipe, which shows a drawn plate until the pictures are
made.

PRD-009's second release is built in part, and needs a new native build: none has been made, and none
of it has been tried on a device. Built: a voice in the workout player that says each move and counts
down, off until turned on; the iPad, with the places at the side and two columns where there is room;
and, for the Apple Watch, the workout logic in Swift, the link with the iPhone and the workout session
that saves to Apple Health. Not built: the watch's own screens (it shows one plain line) and its face
(it shows the app's name), which wait for their design. What only a device can show is in
`docs/release/DEVICE-CHECKS-PRD-009.md`.

Real trainers are a later phase.

## Where things are

- `docs/prd/PRD-001-FOURTEEN.md`: what the product is, its rules and its stories, wave by wave.
- `docs/prd/PRD-002-EVERY-DAY.md`: the every-day features.
- `docs/prd/PRD-003-THE-FULL-APP.md`: several groups, Step back, the percent, the two new coaches, the
  live chat, the widgets and the rest of the full app.
- `docs/prd/PRD-004-THE-WEEK-AHEAD.md`: planning the week, big nights, dinners, programmes, leagues and
  the group's goal.
- `docs/prd/PRD-005-THE-CATALOGUE.md`, `docs/prd/PRD-006-THE-MOVES-LIBRARY.md` and
  `docs/prd/PRD-007-THE-RECIPES-AND-WORKOUTS-LIBRARY.md`: the foods and moves of wger, and the two libraries.
- `docs/prd/PRD-008-DEPTH.md`: how the app is drawn: keys, wells and lamps.
- `docs/prd/PRD-009-ON-YOUR-WRIST-AND-TOGETHER.md`: pictures, train together, a group's dinners, a voice in the
  player, the iPad and the Apple Watch, with what of them is built.
- `docs/watch-link.md`: what crosses between the iPhone and the watch, and nothing else does.
- `docs/design/`: the design's tokens and vectors, and how its step names map onto the app's.
- `docs/persona/`: the personas of the five agents (Auto, Trainer, Chef, Physio, Sleep), as they are
  given to Automatos.
- `docs/safety.md`: the safety gate, and the help content with the page each number was checked on.
- `server/`: Fourteen's server, its own package (`server/README.md`).
- `TEMPLATE.md`: what came from the template, and where the app differs from the app standard.

## Licence

Copyright Automatos AI. All rights reserved (`LICENSE`). The source is published so it can be
read; it is not licensed for use, copying or redistribution. The third-party packages the app ships
keep their own licences, listed in the app under Settings > About > Licences; the bundled fonts'
are in `assets/fonts/`.

## Environment

Set in the EAS environment of each build profile (there is no `.env.example`):

- `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`: the publishable key of Fourteen's Clerk application
  (`pk_live_` in production).
- `EXPO_PUBLIC_SERVER_URL`: the https address of Fourteen's server.
- `EXPO_PUBLIC_PRIVACY_URL`, `EXPO_PUBLIC_TERMS_URL`: the https addresses of the privacy policy
  and the Terms, linked from the first screen. A build without one shows no link for it; a
  production or TestFlight build is refused without both.

## Checks

```bash
npm ci --ignore-scripts
npm run typecheck
npm run lint
npm run test:coverage
npm run check:core
npm run check:routes
npm run check:bundle
npm run check:bundle:android
npx expo-doctor
```

CI runs them on every pull request (`.github/workflows/ci.yml`). The watch's Swift is tested by
`.github/workflows/watch.yml`. How the app is built and released:
`CLAUDE.md`, `docs/native-modules.md` and `docs/release/README.md`.
