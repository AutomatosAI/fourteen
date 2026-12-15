# Store listing: Google Play and the App Store

The listing text and graphics for both stores, true to what the app does in this build (Wave 1,
CLAUDE.md). Each field has its limit; a block is pasted as it is. Rules for every field: plain
words; "Powered by Automatos AI"; 18 and over; no health claim (nothing about losing weight,
treating anything or curing drinking); no medical advice; nothing about plans or prices (the app
sells nothing). Limits marked "check on screen" were not read in the consoles here.

## Name

`app.json` `expo.name` and `src/brand/strings.ts` `APP_NAME`: **Fourteen**. Play's limit is 30,
Apple's 30.

```text
Fourteen
```

**Owner decision.** App Store Connect's record is named "Automatos Fourteen"
(`docs/release/README.md`), and an App Store name must be unique. PRD-001 D4 calls Fourteen a working
name, and its App Store listing, domain and trademark are not checked (PRD-001, section 17).
Options, recommendation first: (1) "Fourteen" on both stores if App Store Connect accepts it; (2)
"Automatos Fourteen" on both, as App Store Connect already holds it; (3) "Fourteen" on Play and
"Automatos Fourteen" on the App Store. The home screen shows "Fourteen" whichever is chosen.

## Google Play

### Short description

Limit 80.

```text
Get fit with your mates: dry days and sessions, scored weekly. Win the crown.
```

### Full description

Limit 4,000. The Android text names Health Connect; the App Store's names Apple Health.

```text
Fourteen is for a group of friends who want to get fit together. Start a group, send your mates the invite, and run a season of training and dry days. Every week is scored, and the top of the table takes the crown.

YOUR DAY
- Answer "Dry today?" each evening, or the next morning before noon.
- Check in a session by hand, or let your workouts from Health Connect check you in by themselves.
- Set your own targets: sessions a week, and whether you are doing dry days.

YOUR GROUP
- A private group of up to 20, by invite code only.
- A group chat for the banter, with your check-ins and dry days in it.
- The week's board and the season's, the crown, and most improved.
- Choose what the group sees: switch your check-ins or dry days off and they stay yours.

THREE AI COACHES
- Auto, your coach, writes Sunday's round-up for the group.
- Trainer, for sessions, form and working round a sore knee.
- Chef, for food that fits the week.
- Talk to each of them one to one; your group never sees those chats. Every coach message says it was written by AI, and you can report any of them.
- See what Auto remembers about you, and make it forget.

THINKING ABOUT A DRINK?
- Tap the button and tell Auto, or tell the group so they can talk you out of it.

PRIVATE BY DESIGN
- Your weight, if you switch it on, is kept on your phone only.
- Before anything is kept, the app tells you what goes where, and which AI companies run the coaches.
- Delete all your data from Settings at any time.

WHO IT'S FOR
- Adults, 18 and over.
- This is for cutting out social drinking. If you drink heavily most days, talk to a doctor before you stop: stopping suddenly can be dangerous.
- Fourteen is not medical advice.

Powered by Automatos AI.
```

### Category and contact

- **Category:** Health & Fitness (recommended). Social is the other honest pick.
- **Contact email:** owed. TEMPLATE.md lists a support address as owed. Recommended: a support
  address the owner reads; the privacy address in the policy is the fallback.
- **Privacy policy:** `https://<server>/privacy`.

### Graphics (Play)

| Asset             | Size and format (check on screen)                                                                           | What it shows                                                                       |
| ----------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| App icon          | 512 x 512, 32-bit PNG (with alpha), up to 1 MB                                                              | `assets/brand/icon.png` at 512 x 512                                                |
| Feature graphic   | 1024 x 500, JPEG or 24-bit PNG (no alpha)                                                                   | The name and the tagline on the app's ground colour; no device frame, no small text |
| Phone screenshots | 2 to 8; 16:9 or 9:16; each side at least 320 px and at most 3,840 px, the long side at most twice the short | The list below, taken on an Android phone                                           |

## App Store

### Subtitle

Limit 30.

```text
Get fit with your mates
```

### Promotional text

Limit 170. It can change without a new version.

```text
Run a season of training and dry days with your friends. Scored every week, top of the table takes the crown, and three AI coaches keep you going.
```

### Description

Limit 4,000. The same as Play's, with Apple Health for Health Connect:

```text
Fourteen is for a group of friends who want to get fit together. Start a group, send your mates the invite, and run a season of training and dry days. Every week is scored, and the top of the table takes the crown.

YOUR DAY
- Answer "Dry today?" each evening, or the next morning before noon.
- Check in a session by hand, or let your workouts from Apple Health check you in by themselves.
- Set your own targets: sessions a week, and whether you are doing dry days.

YOUR GROUP
- A private group of up to 20, by invite code only.
- A group chat for the banter, with your check-ins and dry days in it.
- The week's board and the season's, the crown, and most improved.
- Choose what the group sees: switch your check-ins or dry days off and they stay yours.

THREE AI COACHES
- Auto, your coach, writes Sunday's round-up for the group.
- Trainer, for sessions, form and working round a sore knee.
- Chef, for food that fits the week.
- Talk to each of them one to one; your group never sees those chats. Every coach message says it was written by AI, and you can report any of them.
- See what Auto remembers about you, and make it forget.

THINKING ABOUT A DRINK?
- Tap the button and tell Auto, or tell the group so they can talk you out of it.

PRIVATE BY DESIGN
- Your weight, if you switch it on, is kept on your phone only.
- Before anything is kept, the app tells you what goes where, and which AI companies run the coaches.
- Delete all your data from Settings at any time.

WHO IT'S FOR
- Adults, 18 and over.
- This is for cutting out social drinking. If you drink heavily most days, talk to a doctor before you stop: stopping suddenly can be dangerous.
- Fourteen is not medical advice.

Powered by Automatos AI.
```

### Keywords

Limit 100, comma-separated, no spaces. The name's word is indexed already and not repeated. "Dry
January" is a registered trade mark of another organisation: never use it in a keyword or the text.

```text
fitness,friends,group,dry,sober,workout,training,challenge,streak,leaderboard,coach,alcohol,habit
```

### Other fields

- **Category:** Health & Fitness (primary, recommended); Social Networking (secondary).
- **Support URL:** owed (see Play's contact above). Apple requires one.
- **Privacy policy URL:** `https://<server>/privacy`.
- **Copyright:** the owner's to fill in.
- **iPad:** none: `ios.supportsTablet` is false (`app.json`), so only iPhone screenshots.

### Screenshots (App Store)

The 6.9-inch iPhone set: portrait 1320 x 2868 or 1290 x 2796 (check on screen), one to ten images.
App Store Connect scales them down for smaller iPhones.

## Which screens to capture (both stores)

In the review group of made-up people ([review-access.md](review-access.md)): no real name, no
notification from another app in the status bar, light or dark as chosen, the same order on both.

1. Today: "Dry today?", the week, the group's bars.
2. Boards: the week's board with the crown.
3. Group: the chat with a check-in line and a coach's reply showing "Written by AI".
4. Coaches: a private thread with Trainer.
5. The pint sheet: "Thinking about a drink?", Just Auto, Tell the group.
6. "Workout found": a workout from Health Connect or Apple Health counted.
7. Me: the month.
8. The invite card.

No screenshot shows weight or a percent (no health claim), a price, or a real person.
