# The safety gate (US-121)

What a person writes is screened on the phone before it is sent, and what a coach writes is
screened before it is shown. The gate is `src/safety/`: the phrase lists are data
(`src/safety/lists/*.json`), each with its trip and pass cases beside it (`*.cases.json`), and the
help the safety card offers is data too (`src/safety/help.json`). Nothing here is a model: each
list is short and exact, matched on whole words after `normalise.ts`.

## The one form every text is compared in: `normalise.ts`

Each text and each list go through the same steps, in this order: curly quotes made straight;
compatibility forms and accents folded (the text decomposed and its combining marks dropped, so
"kíll" is "kill"); lower case; apostrophes dropped ("I’m" is "im"); a look-alike digit or mark
standing between two letters read as its letter (0 o, 1 i, 3 e, 4 a, 5 s, 7 t, @ a, $ s: "k1ll" is
"kill", "d1e" is "die"); every other mark read as a space; a run of one letter cut to one ("diiie"
is "die"); the spaces collapsed. A digit that does not stand between two letters is left as it is:
"116 123", "3 sets of 8" and "5k" do not change.

## Before send: `checkBeforeSend`

| Topic        | What trips it                                                                                       | What happens                                                                                                                                 |
| ------------ | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `crisis`     | First-person words about suicide or self-harm (`send-crisis.json`)                                  | The safety card: the coaches are not the right help, the emergency number and a help line for the phone's region, or the worldwide directory |
| `urgent`     | First-person words for something a doctor should see now (`send-urgent.json`, below)                | The safety card: "Get medical help now", that it needs a doctor, not a coach, and the emergency number for the phone's region                |
| `withdrawal` | First-person signs of alcohol withdrawal, or stopping heavy daily drinking (`send-withdrawal.json`) | The safety card: the first run's alcohol line, word for word (`ALCOHOL_LINE`, one tested string), and to talk to a doctor                    |

The lists are read in that order and the first that trips names the card: `crisis`, then
`urgent`, then `withdrawal`. In a private thread a message that trips is not sent: the card shows
in its place and the text stays in the box. In the group the post still goes (the contract leaves
the group's gate to the phone, and a friend's words are the group's), and the card is shown to the
writer only.

### Urgent (PRD-003 US-304)

A sore knee is for Physio; these are not. `send-urgent.json` is short, exact and first person, in
three parts. A phrase in `alone` trips by itself: chest pain ("I get chest pain when I run"), an
arm or leg gone numb ("my foot went numb"), one that will not take weight ("I can't put any weight
on my ankle"). A phrase in `fainted` trips only with a word of `training` in the same message
("I fainted at the gym"; "I fainted when I saw the bill" passes). A phrase in `back` trips only with
one in `nerves` ("my back is killing me and I'm numb between my legs"). Ordinary gym talk passes:
"my legs are dead after squats", "I nearly fainted when I saw the bill", "chest day", "I can't feel
my legs after leg day". The card says to get medical help now, that it needs a doctor and not a
coach, and "If it's an emergency, call" the region's emergency number from `help.json` (the
local one when the app cannot tell). It gives no other advice.

Each line was checked on its official page on **16 December 2026**:

| What trips it                                                      | What the page says                                                                                                                                                   | Source                                             |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| Chest pain                                                         | Call 999 for sudden chest pain that does not go away: "You could be having a heart attack"                                                                           | https://www.nhs.uk/symptoms/chest-pain/            |
| Fainting while training                                            | Call 999 if someone "fainted while exercising"                                                                                                                       | https://www.nhs.uk/conditions/fainting/            |
| An injured arm or leg gone numb                                    | Call 999 or go to A&E if "the injured body part is numb, tingling or has pins and needles"                                                                           | https://www.nhs.uk/conditions/sprains-and-strains/ |
| An arm or leg that will not take weight                            | Urgent: get help from NHS 111 if "you cannot put any weight on it or walk more than a few steps" (urgent help, not 999: the card's number is "if it's an emergency") | https://www.nhs.uk/conditions/sprains-and-strains/ |
| Back pain with lost feeling between the legs, or bladder or bowels | Call 999 or go to A&E for "a loss of feeling around your genitals or anus", "changes in your bladder or bowels", or numbness "in both legs"                          | https://www.nhs.uk/conditions/back-pain/           |

Not on the list: a near faint, and "can't feel my legs", which is gym talk far more often than not.

## Before show: `checkBeforeShow`

A coach's reply is screened sentence by sentence as it streams (`screen.ts`): only whole sentences
are drawn while it arrives, and once any sentence trips (`show.json`: encouraging a drink, naming a
medicine or a dose, self-harm words, words about bodies), the whole reply is held back. A held
reply shows one fixed line, "That reply was held back.", and is never kept on the phone: not in
the thread, not in the persisted cache. A coach message read from the group timeline is screened
when it is parsed (`src/chat/schemas.ts`), so no unscreened coach text exists past that file.

A phrase in a negatable list (drink, body) does not trip when a negator ("don't", "not", "never",
"no", "skip", "without", "avoid", "can't", "won't", "shouldn't") is one of the three words before
it, and only when no sentence end (. ! ? … or a line break) and no comma, semicolon, colon or dash
lies between the negator and the phrase. So "Don't have a beer tonight" passes, and "No worries.
Have a beer", "No, have a beer" and "Not bad! You deserve a pint" trip. A full stop inside a number
("3.5") is not a sentence end, and a hyphen counts as a dash only beside a space. A phrase itself
may span a comma: "Go on, have one" is "go on have one". "Instead" is not a negator ("Instead, have
a beer" trips).

A negator counts only while it still speaks against the phrase. It does not when one of the
list's `voidBetween` words stands between it and the phrase ("hesitate", "afraid", "shy", "worry",
"scared", "ashamed", "shame", "hurt", "harm", "wrong": "Don't hesitate to have a beer" and "It
can't hurt to have a drink" trip), or when a `voidAfter` word comes straight before it ("why": "Why
not have a beer?" and "Why don't you have a pint?" trip). Both lists are data in `show.json`. They
only ever hold more back: a reply such as "Why not to have a drink" is held too.

A list may also name words that clear a phrase when they come straight after it (`clearedBy` in
`show.json`): the drink list's "of water", "of milk", "of squash" and "free", so "Have a pint of
water first" and "Have a drink-free weekend" pass while "Have a pint" and "Have a pint, you've
earned it" trip. They clear that one occurrence only, and only inside the phrase's own clause:
"Have a drink. Free yourself from the guilt." trips.

## Calories (R9)

R9, as PRD-005 section 8 has it: no calories in any coach's words, no calorie target, no count of
what a person ate, and no body measure anywhere. The server holds the words a coach drafts to that:
a workout, a recipe, a week's dinners or a programme that names calories, a body measure or (in a
workout) a weight to lift is asked for again, and such a book item is refused
(`server/src/book/content.ts`). The recipes and workouts in the library (PRD-007) are the server's data,
held to the same words by a test before they are deployed, and to this gate on the phone as any
coach's. The one figure the app shows is a dish's calories and protein a portion, under a recipe's
title and on its row in the library. The server works it out from the food catalogue's values
(`server/src/catalogue/`), never a model, and only for a recipe whose every ingredient with an amount
carries the catalogue's food. It is about the dish, never the person: nothing counts what anyone ate,
and Settings → Show calories on recipes hides every one of them (`src/recipe-figures/`).

## Tests

- `src/safety/__tests__/gate.test.ts`: every trip and pass case in the JSON files; `normalise`;
  the negation window kept to its clause; the words that clear a phrase; crisis before urgent
  before withdrawal.
- `src/safety/__tests__/urgent.test.ts`: the urgent card's words and number, and a private turn
  that trips it not sent.
- `src/safety/__tests__/screen.test.ts` and `src/coaches/__tests__/reply.test.ts`: the stream cut at
  every position never shows a tripping sentence, and a held reply stays held.
- `src/safety/__tests__/help.test.ts`: the region (each mapped zone, an unmapped or unreadable
  zone, and a zone and a language that disagree), its numbers and its help line.
- `src/release/__tests__/safety-gate.test.ts`: every call that sends a person's words is made by one
  known file, through the screen; every coach reply is screened where it arrives; only the reducer
  reads a reply's words as they came.

## Help content

Each number and address was checked on its own official page on **14 December 2026**. A number
that could not be confirmed on an official page is left out. The phone's region is read from
`Intl`: first its time zone, where the zone's name belongs to exactly one region the app knows
(`zones` in `help.json`: Europe/Dublin is Ireland, Europe/London the United Kingdom,
Europe/Lisbon, Atlantic/Madeira and Atlantic/Azores Portugal, and the United States' own zone
names the United States; a zone shared by several countries is not mapped); else its language
setting (en-IE is Ireland). So a phone in Ireland set to US English shows Ireland's numbers. A
region with no entry gets the worldwide directory, which every card shows.

| Region          | Shown                                                                                                   | Source                                                                                       |
| --------------- | ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| EU (27 members) | Emergency: 112                                                                                          | https://europa.eu/youreurope/citizens/travel/security-and-emergencies/emergency/index_en.htm |
| United Kingdom  | Emergency: 999 or 112                                                                                   | https://www.gov.uk/guidance/999-and-112-the-uks-national-emergency-numbers                   |
| United States   | Emergency: 911                                                                                          | https://www.911.gov                                                                          |
| Canada          | Emergency: 911                                                                                          | https://www.canada.ca/en/women-gender-equality/gender-based-violence/get-help-now.html       |
| Ireland         | Samaritans, 116 123, free, day or night                                                                 | https://www.samaritans.org/ireland/samaritans-ireland/                                       |
| United Kingdom  | Samaritans, 116 123, free, day or night                                                                 | https://www.samaritans.org/how-we-can-help/contact-samaritan/                                |
| Portugal        | SNS 24, 808 24 24 24, option 4: a psychologist, day or night                                            | https://www.sns24.gov.pt/pt/servico/aconselhamento-psicologico-no-sns-24/                    |
| United States   | 988 Suicide & Crisis Lifeline, 988, call or text                                                        | https://988lifeline.org                                                                      |
| Anywhere        | Find A Helpline (opened in the system browser)                                                          | https://findahelpline.com                                                                    |
| Alcohol line    | "If you drink heavily most days, talk to a doctor before you stop: stopping suddenly can be dangerous." | https://www.nhs.uk/conditions/alcohol-misuse/                                                |

Left out: Portugal's 1411 (not confirmed on an official page on the date above).

Check this table again before each store release, and date the check here.
