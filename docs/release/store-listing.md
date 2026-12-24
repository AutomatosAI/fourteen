# Store listing: Google Play and the App Store

The listing text and graphics for both stores, true to what the app does in this build (Wave 1,
PRD-002 and PRD-003, CLAUDE.md). Each field has its limit; a block is pasted as it is. Rules for every field: plain
words; "Powered by Automatos AI"; 18 and over; no health claim (nothing about losing weight,
treating anything or curing drinking); no medical advice; nothing about plans or prices (the app
sells nothing). Limits marked "check on screen" were not read in the consoles here.

Keep the disclaimer under WHO IT'S FOR whole. Google asks a health app that is not a medical device to
say so in its description, and to send people to a healthcare professional ([Health content and
services](https://support.google.com/googleplay/android-developer/answer/12261419), read on 22
December 2026). The App Store's text carries the same.

## Name

Limit 30 on both stores.

```text
Fourteen Fitness
```

**Decided (16 December 2026).** Plain "Fourteen" was refused: an App Store name must be unique. The
app itself stays **Fourteen**, on the home screen and in its own words (`app.json` `expo.name`,
`src/brand/strings.ts` `APP_NAME`).

## Google Play

### Short description

Limit 80.

```text
Get fit with your mates: dry days and sessions, scored weekly. Win the crown.
```

### Full description

Limit 4,000 (this text: 3,858 characters). The Android text names Health Connect; the App Store's
names Apple Health. Physio and Sleep show in the app only once the server has their agents set
(PRD-003 US-304): until then, say "THREE AI COACHES" and drop their two lines, in both stores.

```text
Fourteen is for a group of friends who want to get fit together. Start a group, send your mates the invite, and run a season of training and dry days. Every week is scored, and the top of the table takes the crown.

YOUR DAY
- Answer "Dry today?" each evening, or the next morning before noon.
- Check in a session by hand, or let your workouts from Health Connect check you in by themselves.
- Set your own targets: sessions a week, and whether you are doing dry days.
- Plan your week from a suggestion, and see which days your mates are in.
- Mark a big night ahead, just for you or for the group to back you.
- Follow a workout step by step, and write down the kilos you lifted. They stay on your phone.
- A voice can say each move of a workout and count you down. It is off until you turn it on.
- See your steps, how far a session went, your hours asleep and your resting heart rate, only if you choose to. They come from Health Connect. Only you see them, unless you share your week's steps or distance with a group.
- The group's owner can start a season on any day, with a warm-up first.
- Two home-screen widgets: your week, and the pint button.

YOUR GROUP
- A private group of up to 20, by invite code only. Be in up to five groups: one check-in counts in each.
- A live group chat for the banter, with your check-ins and dry days in it.
- Add a photo to the chat or to a check-in: take one, or pick one from your phone.
- Cheer a friend's session.
- A weekly challenge for the group, and leagues where groups play each other as teams.
- Train together: start one workout at the same moment, and see which move each of you is on.
- Share a week of dinners with the group, with one shopping list you all tick.
- The week's board and the season's, the crown, and most improved.
- Choose what the group sees: switch your check-ins or dry days off and they stay yours.
- Step back when you need to: off the boards, still in the chat. Nobody is told.

FIVE AI COACHES
- Auto, your coach, writes Sunday's round-up for the group.
- Trainer, for sessions, form and working round a sore knee.
- Chef, for food that fits the week.
- Physio, for warming up, mobility and easing back after a layoff. Not medical.
- Sleep, for winding down, and sleep in the first weeks off the drink. Not medical.
- Ask Trainer for a workout, or a programme that steps up as you do.
- Ask Chef for a recipe, or a week of dinners with one shopping list.
- Talk to each of them one to one; your group never sees those chats. Every coach message says it was written by AI, and you can report any of them.
- See what Auto remembers about you, and make it forget.

THINKING ABOUT A DRINK?
- Tap the button and tell Auto, or tell the group so they can talk you out of it.
- See about how many drinks you have not had and about how much money you have kept. It is worked out on your phone. Only you see it, unless you add the money to your group's goal.

PRIVATE BY DESIGN
- Your weight in kilos, if you switch it on, is kept on your phone only. If you choose, your group sees only the change since the season began, as a percent.
- Nothing the app reads from Health Connect goes to a coach.
- Your photos are kept for 90 days at most, and you can delete one at any time. A photo goes to a coach only when you send it to one.
- Before anything is kept, the app tells you what goes where, and which AI companies run the coaches.
- Delete all your data from Settings at any time.

WHO IT'S FOR
- Adults, 18 and over.
- This is for cutting out social drinking. If you drink heavily most days, talk to a doctor before you stop: stopping suddenly can be dangerous.
- Fourteen is not a medical device and does not diagnose, treat, cure or prevent any medical condition. For medical advice, diagnosis or treatment, ask a doctor or another healthcare professional.

Powered by Automatos AI.
```

### Countries

Every country Google Play offers except mainland China, which asks for separate declarations and
approvals of its own (Play Console, "Production", "Countries / regions"; check the name on screen).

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

Limit 170 (this text: 145). It can change without a new version. While Physio and Sleep are not
set on the server, say "three AI coaches".

```text
Run a season of training and dry days with your friends. Scored every week, top of the table takes the crown, and five AI coaches keep you going.
```

### Description

Limit 4,000 (this text: 3,969 characters). The same as Play's, with Apple Health for Health Connect
and the line on the week's averages, which only the iPhone offers, and the same rule for Physio and Sleep:

```text
Fourteen is for a group of friends who want to get fit together. Start a group, send your mates the invite, and run a season of training and dry days. Every week is scored, and the top of the table takes the crown.

YOUR DAY
- Answer "Dry today?" each evening, or the next morning before noon.
- Check in a session by hand, or let your workouts from Apple Health check you in by themselves.
- Set your own targets: sessions a week, and whether you are doing dry days.
- Plan your week from a suggestion, and see which days your mates are in.
- Mark a big night ahead, just for you or for the group to back you.
- Follow a workout step by step, and write down the kilos you lifted. They stay on your phone.
- A voice can say each move of a workout and count you down. It is off until you turn it on.
- See your steps, how far a session went, your hours asleep and your resting heart rate, only if you choose to. They come from Apple Health. Only you see them, unless you share your week's steps or distance with a group.
- The group's owner can start a season on any day, with a warm-up first.
- Two home-screen widgets: your week, and the pint button.

YOUR GROUP
- A private group of up to 20, by invite code only. Be in up to five groups: one check-in counts in each.
- A live group chat for the banter, with your check-ins and dry days in it.
- Add a photo to the chat or to a check-in: take one, or pick one from your phone.
- Cheer a friend's session.
- A weekly challenge for the group, and leagues where groups play each other as teams.
- Train together: start one workout at the same moment, and see which move each of you is on.
- Share a week of dinners with the group, with one shopping list you all tick.
- The week's board and the season's, the crown, and most improved.
- Choose what the group sees: switch your check-ins or dry days off and they stay yours.
- Step back when you need to: off the boards, still in the chat. Nobody is told.

FIVE AI COACHES
- Auto, your coach, writes Sunday's round-up for the group.
- Trainer, for sessions, form and working round a sore knee.
- Chef, for food that fits the week.
- Physio, for warming up, mobility and easing back after a layoff. Not medical.
- Sleep, for winding down, and sleep in the first weeks off the drink. Not medical.
- Ask Trainer for a workout, or a programme that steps up as you do.
- Ask Chef for a recipe, or a week of dinners with one shopping list.
- Talk to each of them one to one; your group never sees those chats. Every coach message says it was written by AI, and you can report any of them.
- See what Auto remembers about you, and make it forget.

THINKING ABOUT A DRINK?
- Tap the button and tell Auto, or tell the group so they can talk you out of it.
- See about how many drinks you have not had and about how much money you have kept. It is worked out on your phone. Only you see it, unless you add the money to your group's goal.

PRIVATE BY DESIGN
- Your weight in kilos, if you switch it on, is kept on your phone only. If you choose, your group sees only the change since the season began, as a percent.
- If you choose, Auto, Trainer, Physio and Sleep get your week's averages from Apple Health with your private messages to them. Never your weight, never Chef, never the group.
- Your photos are kept for 90 days at most, and you can delete one at any time. A photo goes to a coach only when you send it to one.
- Before anything is kept, the app tells you what goes where, and which AI companies run the coaches.
- Delete all your data from Settings at any time.

WHO IT'S FOR
- Adults, 18 and over.
- This is for cutting out social drinking. If you drink heavily most days, talk to a doctor before you stop: stopping suddenly can be dangerous.
- Fourteen is not a medical device and does not diagnose, treat, cure or prevent any medical condition. For medical advice, diagnosis or treatment, ask a doctor or another healthcare professional.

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
- **Countries:** every country and region except mainland China, which asks for separate
  declarations and approvals of its own (App Store Connect, "Pricing and Availability"; check the
  name on screen). Google Play's are the same (above).
- **iPad and Apple Watch:** since PRD-009 the app runs on an iPad and carries an Apple Watch app, so App
  Store Connect asks for iPad and Apple Watch screenshots too (below). The iPad’s screens are built; its
  screenshots are owed, taken from an iPad with the version that goes to the store. The watch’s are built
  too: its screenshots, and a line about it in the description, are owed with the same version.

### Screenshots (App Store)

The 6.9-inch iPhone set: portrait 1320 x 2868 or 1290 x 2796 (check on screen), one to ten images.
App Store Connect scales them down for smaller iPhones.

The 13-inch iPad set: 2064 x 2752 or 2048 x 2732, either way up, one to ten images. The Apple Watch
set: one size of watch, the same one throughout. Check both sizes on screen.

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
9. A photo in the group chat (a made-up one: no face, no place, no real person).
10. A workout in the player, or the book with a coach's draft.

Play takes eight at most, so choose eight; the App Store takes up to ten. The first six, then 9 and
10, are the ones that show the newer features.

No screenshot shows weight, a percent, kilos lifted, money kept, steps, sleep or a heart rate (no health claim), a price, or a real person.
