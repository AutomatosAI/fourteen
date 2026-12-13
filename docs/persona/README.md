# The agents' personas

Fourteen has three AI agents: **Auto** (the coach, and the one voice of the round-up), **Trainer** and **Chef**.
Each is a lean agent in the product's own Automatos workspace. Its public id goes in the server's settings
(`AUTOMATOS_AGENT_AUTO_ID`, `AUTOMATOS_AGENT_TRAINER_ID`, `AUTOMATOS_AGENT_CHEF_ID`).

> **Draft.** Written with the product's rules (PRD-001 sections 5.2, 6.5 to 6.7 and 6.14). Before the app
> ships, each persona is tried against a set of test prompts that is kept out of this repository (PRD-001
> US-002). The fields of the app context are named in the story that first sends them; until then a persona
> says only how to treat app context.

For each agent: paste everything under "Persona" in its file into the agent's instructions, with `{{NAME}}`
replaced by the app's name. Give the agent **no tools** and no skills.

The app and the server do the safety work outside the model. A persona is the second line, not the first.

The rules every persona carries, word for word, are between the `<!-- shared-rules -->` markers. A test
(`src/persona/__tests__/personas.test.ts`) holds the three files to the same text there, and holds that text
whole by a digest. To change a rule: change it in all three files, run the test, and put the digest it prints
in the test, in the same pull request.
