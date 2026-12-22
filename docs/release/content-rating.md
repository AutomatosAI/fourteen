# Content rating and audience: Google Play and the App Store

Fourteen is for adults, 18 and over: one minimum age everywhere. The app says so on Who it's for
("For adults, 18 and over.", `src/welcome/strings.ts` `WHO_COPY.adults`), the Terms say so ("Who
can use it", `server/src/legal/words.ts` `TERMS`) and the privacy policy says so ("Who runs
Fourteen", `PRIVACY`). No screen asks a person's age (PRD-001 FR-19). Where the phone's store can
say, the app listens: it reads Apple's Declared Age Range (iOS 26 and later) or Google Play's Age
Signals once, before sign-up; a person the store says is under 18 sees "Fourteen is for 18 and over"
and goes no further until the store says 18 or over, and the answer stays on the phone (`src/age/`,
PRD-003 US-309). This page gives the answers to
Play's IARC questionnaire, Play's Target audience and content, and Apple's age rating, each with
its reason. The questionnaires' wording was not read here: match each answer to its question by
topic, and check the name on screen.

## The facts every answer rests on

- **The subject is not drinking.** Dry days, the daily "Dry today?" question, the pint button
  "Thinking about a drink?", "I had a drink" as an answer (`src/today/strings.ts`,
  `src/pint/strings.ts`). The app never shows drinking as good: the safety gate holds back any coach
  reply that encourages a drink (`docs/safety.md`, `show.json`), and the first run carries the
  alcohol line: "If you drink heavily most days, talk to a doctor before you stop: stopping
  suddenly can be dangerous." (`ALCOHOL_LINE`).
- **People talk to each other.** A private group of up to 20, joined by invite code, has a group
  chat (`docs/api.md`, The group chat). Members can also share photos with the group: a photo in the
  chat, or the picture on a check-in (`docs/api.md`, Photos). Another person's photo line, check-in
  picture or message with a picture is reported like a message, with Report, from a long press;
  Block hides a blocked person's photos both ways; a person deletes their own photo at any time
  (`src/chat/actions.ts`; `docs/api.md`, Report, Block, Photos). A reported photo is copied to the
  report, so the contact can see what was reported. The app has no automatic check of what a photo
  shows: the group sees it, and moderation is by report. Report, Block and the owner's Remove a person
  are in the app (`src/reports/`, `src/blocks/`, `src/leaving/`).
- **AI writes text.** Auto, Trainer, Chef, Physio and Sleep are AI, named so on the consent step and
  on the Coaches place; Physio and Sleep show only once the server has their agents set. Every coach
  message carries "Written by AI · {time}" and can be reported with "Report this" from a long press
  (`src/coaches/strings.ts`, `src/coaches/ThreadScreen.tsx`, `src/chat/actions.ts`). The safety gate
  screens what a person sends for crisis words, for things that need a doctor now (chest pain or
  fainting when training, a numb limb or one that will not take weight, back pain with numbness or
  loss of bladder control: "Get medical help now" and the emergency number) and for withdrawal, and
  every coach reply for encouraging a drink, a medicine or a dose, self-harm and words about bodies
  (`docs/safety.md`).
- **The weight board.** A person can share the change in their weight since the season began, as
  a percent, with their group (off by default). The board lists only those who share, never a
  weight, and it never scores: no crown, push, chat line or coach comment (PRD-003 US-303).
- **Group banter** has three levels, Gentle, Banter and Merciless, set by the group's owner, and is
  "Never about bodies or slips" (`src/group/strings.ts` `banterNote`).
- **No location, no purchases, no ads, no WebView.** `app.json` blocks every location permission;
  nothing is sold; links open the system browser (CLAUDE.md, Never).
- **Not medical.** "It is not medical advice" (Terms); the coaches give general training, food,
  moving and resting ideas, and the gate holds back a reply that names a medicine or a dose. Physio
  and Sleep say they are not medical, never name a condition, never read a scan and never suggest a
  medicine or a supplement (`docs/persona/physio.md`, `sleep.md`).

## Google Play: IARC questionnaire

Play Console > App content > Content rating.

| Question (by topic)                          | Answer                                                        | Reason                                                                                                                                                                                                                                                                                                            |
| -------------------------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Category                                     | Utility, Productivity, Communication, or Other (recommended)  | Not a game. The other honest pick is "Social Networking, Forums, Blogs and UGC Sharing"; the group chat is private and by invite, so the recommended one fits better. Owner's choice.                                                                                                                             |
| Violence, blood, fear                        | No                                                            | None in the app.                                                                                                                                                                                                                                                                                                  |
| Sexuality, nudity                            | No                                                            | None in the app; the gate holds back coach words about bodies. A photo a friend adds is not checked by the app; it can be reported.                                                                                                                                                                               |
| Language (profanity, crude humour)           | No for the app's own content                                  | The app's words have none. What friends write is answered under user interaction below.                                                                                                                                                                                                                           |
| Controlled substances: references to alcohol | **Yes**: references, no depiction of use and no encouragement | The app is about not drinking: the daily question, the pint button, "I had a drink". If the form separates "use" from "references", answer references only.                                                                                                                                                       |
| Tobacco, drugs                               | No                                                            | None.                                                                                                                                                                                                                                                                                                             |
| Gambling, simulated gambling                 | No                                                            | None. The forfeit is between friends; the app handles no money.                                                                                                                                                                                                                                                   |
| Users can interact or exchange content       | **Yes**                                                       | The group chat, mentions, photos and posts seen by the group. Photos can be reported and their person blocked. Groups in a league see each other's group names and team scores; a team's name can be reported.                                                                                                    |
| Shares the user's personal information       | No (recommended)                                              | A person's display name and posts reach only the group they joined by invite; other groups in a league see the group's name and the team's average, never a person; the companies that receive data are service providers ([store-facts.md](store-facts.md)). If Play reads a group as third parties, answer Yes. |
| Shares the user's current location           | No                                                            | No location permission.                                                                                                                                                                                                                                                                                           |
| Digital purchases                            | No                                                            | Nothing is sold.                                                                                                                                                                                                                                                                                                  |
| Unrestricted internet access                 | No                                                            | No WebView or in-app browser.                                                                                                                                                                                                                                                                                     |
| Content generated by AI (if asked)           | **Yes**                                                       | The coaches' replies and the Sunday round-up are written by AI, labelled "Written by AI", and reported in the app with "Report this" (Google Play's AI-generated content policy asks for reporting inside the app).                                                                                               |

IARC gives each region its own rating, and it may come out under 18. Play's minimum age comes from
the next section.

## Google Play: Target audience and content

| Question (check the name on screen)                          | Answer                                                                                                              |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| Target age groups                                            | **18 and over** only                                                                                                |
| Could your store listing unintentionally appeal to children? | **No**: plain words about training and not drinking, no characters, no games ([store-listing.md](store-listing.md)) |
| Appeals to children                                          | No                                                                                                                  |

## Google Play: AI-generated content

If Play asks whether the app makes content with generative AI (in Content rating or in App content;
check the name on screen): **Yes**. The coaches write text replies in private chats and in the group,
and Auto writes the Sunday round-up. Users report any coach message inside the app: long-press it,
"Report this", choose a reason, Send; "Reports go to us, not to the group."
(`src/reports/strings.ts`). A report on a group message is kept by the server for 90 days; a report on
a private reply goes to Automatos AI (`docs/api.md`, Report). Replies are screened on the phone before
they show (`docs/safety.md`, "Before show").

## Apple: App Store Connect age rating

App Store Connect > App Information > Age Rating. Apple works out a rating from the answers; if it
is under 18+, choose 18+ with the option to set a higher rating than the answers give.

| Topic                                      | Answer                             | Reason                                                                                                                                                                                                                                                                                                   |
| ------------------------------------------ | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Parental controls                          | No                                 | None.                                                                                                                                                                                                                                                                                                    |
| Age assurance                              | **Yes**                            | No screen asks the age. The app reads the store's age signal once before sign-up (Apple's Declared Age Range on iOS 26 and later) and stops a person the store says is under 18; the answer stays on the phone (`src/age/`). Answer this for a build that has it (PRD-003, the one iPhone build onward). |
| Unrestricted web access                    | No                                 | No WebView; links open Safari.                                                                                                                                                                                                                                                                           |
| User-generated content                     | **Yes**                            | The group chat among invited friends, with photos, Report (a photo too), Block and Remove a person.                                                                                                                                                                                                      |
| Messaging and chat                         | **Yes**                            | The group chat and the private chats with the coaches.                                                                                                                                                                                                                                                   |
| AI assistant or chatbot (if asked)         | **Yes**                            | Auto, Trainer, Chef, Physio and Sleep, labelled "Written by AI", each message reportable.                                                                                                                                                                                                                |
| Advertising                                | No                                 | No advertising SDK.                                                                                                                                                                                                                                                                                      |
| Profanity or crude humour                  | Infrequent/Mild                    | None of the app's own; friends' posts and the Merciless banter level can carry mild language.                                                                                                                                                                                                            |
| Mature or suggestive themes                | None                               | None.                                                                                                                                                                                                                                                                                                    |
| Horror or fear themes                      | None                               | None.                                                                                                                                                                                                                                                                                                    |
| Alcohol, tobacco or drug use or references | **Frequent/Intense** (recommended) | Alcohol is referred to every day (the question, the pint button). Infrequent/Mild is arguable, since nothing shows drinking as good; the honest answer is the frequent one, and it costs nothing at 18+.                                                                                                 |
| Medical or treatment information           | Infrequent/Mild                    | The alcohol line points to a doctor; the coaches give general training, food, moving and resting ideas; Physio and Sleep are not medical and say when to see a professional; the urgent card says to get medical help now; no treatment, and the gate holds back medicines and doses.                    |
| Health or wellness topics                  | **Yes**                            | Training, drinking less, moving well and sleep are the app's subject.                                                                                                                                                                                                                                    |
| Sexual content or nudity; graphic          | None                               | None.                                                                                                                                                                                                                                                                                                    |
| Cartoon, realistic or graphic violence     | None                               | None.                                                                                                                                                                                                                                                                                                    |
| Guns or other weapons                      | None                               | None.                                                                                                                                                                                                                                                                                                    |
| Simulated gambling, gambling               | None / No                          | None.                                                                                                                                                                                                                                                                                                    |
| Contests                                   | No                                 | Boards and a crown among friends, and between groups in a league, with no prize; the group's goal is a figure to look at and the app holds no money; the forfeit is between friends.                                                                                                                     |
| Loot boxes                                 | No                                 | None.                                                                                                                                                                                                                                                                                                    |

## Owner steps

1. Answer IARC and Target audience from the Play tables; record the ratings IARC gives here.
2. Answer Apple's questionnaire; if the result is under 18+, choose 18+. Record the result here.
