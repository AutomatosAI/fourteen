# External TestFlight testers

People outside the team, on an iPhone, before the App Store. [README.md](README.md) "First release"
and `first-release.mjs` cover the **internal** group only: App Store Connect users, no review. An
external group takes anyone with an email address or a link, and Apple reviews the first build first
(Beta App Review). It is all done by hand in App Store Connect; nothing in this repository does it.
Names and limits below were not read in the console: check them on screen.

**Typed in App Store Connect only, never here:** the reviewer's address and code, the contact's name,
phone and email, the invite code, the testers' addresses and the group's public link.

## What to fill in

App Store Connect > Fourteen Fitness > TestFlight > Test Information, once for the app:

| Field                | Value                                                                                     |
| -------------------- | ----------------------------------------------------------------------------------------- |
| Beta App Description | The first block below                                                                     |
| Feedback Email       | TO CONFIRM (owner): an address the owner reads. The support address is owed (TEMPLATE.md) |
| Marketing URL        | None                                                                                      |
| Privacy Policy URL   | `https://<server>/privacy`                                                                |
| Contact Information  | `<name, phone and email: in App Store Connect only>`                                      |
| Sign-in required     | Yes                                                                                       |
| User name, Password  | `<the reviewer's address and code: in App Store Connect only>`                            |
| Review Notes         | The Apple Notes block in [review-access.md](review-access.md), with its values filled in  |

How the reviewer gets a code, and the review group to join, are the same as for the App Store:
[review-access.md](review-access.md).

Beta App Description:

```text
Fourteen is for a group of friends who want to get fit together: dry days and training sessions, scored every week, in a private group by invite. Auto, Trainer, Chef, Physio and Sleep are AI coaches. It is for adults, 18 and over, and it is not medical advice. If you drink heavily most days, talk to a doctor before you stop.

This is a test version: things may break and scores or messages may be lost. You can delete your account at any time in Me > Settings > Delete all my data.
```

What to Test (each build has its own; change it when the build changes):

```text
Start a group and send a friend the invite, or join with the code you were given.
1. Answer "Dry today?" and check in a session by hand. Do both show in the group?
2. Let workouts from Apple Health check you in. Is the right workout found, once?
3. Ask a coach something in the group (type @) and one to one.
4. Look at Boards: does the week's score match what you did?
5. Add the two home-screen widgets.
Tell us what was confusing as well as what broke: take a screenshot in the app and choose to send it as beta feedback.
```

## The steps, in order

1. **The internal group has the build first.** `node scripts/release/first-release.mjs` finds it, and
   `node scripts/release/state.mjs` says `testflight-build: ok`. Use it on a phone for a day.
2. **The review group and the reviewer's sign-in**, set up and tried as
   [review-access.md](review-access.md) says. A testers' build talks to the `preview` environment, so
   the reviewer's address must work in the Clerk instance that environment names.
3. **Test Information**, from the table above.
4. **The group.** TestFlight > External Testing > the add button, named "Friends" (or as you like).
   Automatic distribution, if it is offered: off, so a build goes out only when you add it.
5. **The build.** In the group, Builds > add the build the internal group has; paste What to Test;
   submit it for review. Export compliance is answered by the build
   (`ITSAppUsesNonExemptEncryption`, `app.json`).
6. **Wait for Beta App Review.** Keep the reviewer's sign-in working and the invite code fresh (it
   works for 7 days) until it is approved. A later build of the same version may go out with a shorter
   check or none.
7. **The testers.** Add them by email, or turn on the public link with a limit on how many can join.
   A group in Fourteen holds 20 people at most, so give testers a group's invite code or tell them to
   start their own.
8. **After that.** A merge with no native change reaches the testers over the air on the channel
   `testflight`, with no new review: JavaScript only, and it never changes what the app is for. A
   native change is a new build: add it to the group and submit it as in step 5. A TestFlight build
   stops opening after 90 days, so add a newer one before then.
9. **At the end.** Turn the public link off, remove the group's testers, and, if the reviewer's
   sign-in used Clerk's test addresses, turn test mode off ([review-access.md](review-access.md)).
