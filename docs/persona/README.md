# The agents' personas

Fourteen has three AI agents: **Auto** (the coach, and the one voice of the round-up), **Trainer** and **Chef**.
Each is a lean agent in the product's own Automatos workspace. Its public id goes in the server's settings
(`AUTOMATOS_AGENT_AUTO_ID`, `AUTOMATOS_AGENT_TRAINER_ID`, `AUTOMATOS_AGENT_CHEF_ID`).

> **Draft.** Written with the product's rules (PRD-001 sections 5.2, 6.5 to 6.7 and 6.14). Before the app
> ships, each persona is tried against a set of test prompts that is kept out of this repository (PRD-001
> US-002).

**What reaches an agent.** The server sends app context with two kinds of turn only: a post in the group
that mentions a coach, and the Sunday round-up. It is the group's banter level, the week so far and the
group's last events, all in fixed words with no figure of any kind (`server/src/chat/words.ts` holds every
word; a test holds each). A private turn and the pint button's turn carry no app context: the coach has the
person's words and its memories of them. The personas say the same; change both together.

For each agent: paste everything under "Persona" in its file into the agent's instructions, with `{{NAME}}`
replaced by the app's name. Give the agent **no tools** and no skills.

The app and the server do the safety work outside the model. A persona is the second line, not the first.

The rules every persona carries, word for word, are between the `<!-- shared-rules -->` markers. A test
(`src/persona/__tests__/personas.test.ts`) holds the three files to the same text there, and holds that text
whole by a digest. To change a rule: change it in all three files, run the test, and put the digest it prints
in the test, in the same pull request.
