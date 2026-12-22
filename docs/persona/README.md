# The agents' personas

Fourteen has five AI agents: **Auto** (the coach, and the one voice of the round-up), **Trainer**, **Chef**,
**Physio** and **Sleep** (PRD-003 US-304). Each is a lean agent in the product's own Automatos workspace. Its
public id goes in the server's settings (`AUTOMATOS_AGENT_AUTO_ID`, `AUTOMATOS_AGENT_TRAINER_ID`,
`AUTOMATOS_AGENT_CHEF_ID`, and optionally `AUTOMATOS_AGENT_PHYSIO_ID` and `AUTOMATOS_AGENT_SLEEP_ID`: while
one of the last two is empty, that coach is nowhere in the app). Physio and Sleep are tried against the
private test prompts before their ids are set.

> **Draft.** Written with the product's rules (PRD-001 sections 5.2, 6.5 to 6.7 and 6.14). Before the app
> ships, each persona is tried against a set of test prompts that is kept out of this repository (PRD-001
> US-002). Chef's include pictures, and Chef passes them, before `COACH_PHOTOS` goes on
> ([the list](../release/README.md#before-coach_photos-goes-on)).

**What reaches an agent.** The server sends app context with three kinds of turn. A post in the group
that mentions a coach, and the Sunday round-up: the group's banter level, the week so far and the group's
last events, all in fixed words with no figure of any kind (`server/src/chat/words.ts` holds every word; a
test holds each). Nothing read from Health Connect is in it (`server/src/chat/facts.ts`), and nothing says so:
every group's facts carry the same line, that they may not hold all of its training. A private turn to
Auto, Trainer, Physio or Sleep, from an iPhone only, and only while the person has "Let coaches see my week"
on (PRD-003 US-305): one line in fixed words with their last seven days' averages (sessions, hours asleep,
resting heart rate, steps), for that reply only. Nothing else about the group or the person reaches a
private turn; Chef's private turns and the pint button's turn carry no app context. Otherwise the coach has
the person's words and its memories of them. The personas say the same; change both together.

For each agent: paste everything under "Persona" in its file into the agent's instructions, with `{{NAME}}`
replaced by the app's name. Give the agent **no tools** and no skills, but Trainer and Chef have the
catalogue (PRD-005): one MCP connector to Fourteen's own copy of wger's catalogue, with only its reading
tools allowed (`search_exercises`, `search_exercises_batch`, `search_exercises_by_filter`, `get_exercise`,
`list_categories`, `list_muscles`, `list_gym_equipment`, `get_gym_equipment`, `search_ingredients`,
`search_ingredient_by_barcode`, `get_ingredient`, `list_ingredient_units`). Trainer uses it for moves
(facts only, the steps in its own words); Chef looks up each food of a recipe and gives its number and its
grams, and writes no calorie figure: the server works the figure out (`server/src/catalogue/`). Auto, Physio
and Sleep have no tools.

The app and the server do the safety work outside the model. A persona is the second line, not the first.

The rules every persona carries, word for word, are between the `<!-- shared-rules -->` markers. A test
(`src/persona/__tests__/personas.test.ts`) holds the five files to the same text there, and holds that text
whole by a digest. To change a rule: change it in all five files, run the test, and put the digest it prints
in the test, in the same pull request.
