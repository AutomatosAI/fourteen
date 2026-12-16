// The five agents' personas (docs/persona/; Physio and Sleep, PRD-003 US-304). Each is pasted into its agent's instructions on
// Automatos, so this holds what must never drift: the same shared rules in all five, the fixed
// lines word for word, the app named only as {{NAME}}, and nothing a persona must never carry
// (a link, a phone number, a second placeholder).
//
// The shared rules are also held whole, by a digest: a rule cannot be emptied, softened or dropped
// without this file changing in the same pull request, where the change is read. To change a rule
// on purpose: edit it in all five personas, run the test, and put the digest it prints here.

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const PERSONA_DIR = path.resolve(__dirname, '../../../docs/persona');
const AGENTS = ['auto', 'trainer', 'chef', 'physio', 'sleep'] as const;
/** The coaches a private turn can carry the person's week to (PRD-003 US-305): never Chef. */
const SEE_THE_WEEK = ['auto', 'trainer', 'physio', 'sleep'] as const;
/** The two that keep to general advice in the group. */
const GENERAL_IN_GROUP = ['physio', 'sleep'] as const;
const OWN_LINE = '"Ask me on your own about that."';
const WEEK_LINES = [
  "one line of app context about the person's last seven days",
  'Never read a figure as good, bad or a sign of illness.',
  'Never guess a figure that is not there.',
] as const;

const PERSONA_HEADING = '## Persona';
const RULES_OPEN = '<!-- shared-rules -->';
const RULES_CLOSE = '<!-- /shared-rules -->';

const AI_LINE = '"I\'m an AI, not a person."';
const HEAVY_DRINKING_LINE =
  '"If you drink heavily most days, talk to a doctor before you stop: stopping suddenly can be dangerous."';
const SLIP_LINE = 'A slip costs that day, not the season.';
/** Each shared rule's heading, with how many rules (list items) stand under it. */
const RULE_SECTIONS = [
  { heading: '### Honesty', rules: 3 },
  { heading: '### Numbers', rules: 2 },
  { heading: '### Never', rules: 7 },
  { heading: '### When it is more than training', rules: 1 },
] as const;

/** SHA-256 of the shared rules, every run of white space as one space, trimmed. */
const SHARED_RULES_DIGEST = 'd3163a9fe8db7a2fd44e7c4dcc72f14992f0e6f1ade1b6fe1c07e3f1d827ddc4';

/** A rule shorter than this is a heading with nothing said under it. */
const SHORTEST_RULE = 20;

const read = (name: string): string => readFileSync(path.join(PERSONA_DIR, `${name}.md`), 'utf8');

/** Everything under "Persona": the text that is pasted into the agent's instructions. */
const pastedPartOf = (doc: string): string => {
  const at = doc.indexOf(PERSONA_HEADING);
  return at < 0 ? '' : doc.slice(at + PERSONA_HEADING.length);
};

const sharedRulesOf = (doc: string): string => {
  const open = doc.indexOf(RULES_OPEN);
  const close = doc.indexOf(RULES_CLOSE);
  return open < 0 || close < open ? '' : doc.slice(open + RULES_OPEN.length, close);
};

/** A fixed line may wrap in the file: compare with every run of white space as one space. */
const oneLine = (text: string): string => text.replace(/\s+/g, ' ');

const digestOf = (rules: string): string =>
  createHash('sha256').update(oneLine(rules).trim(), 'utf8').digest('hex');

/** The rules under one heading: each list item, with its wrapped lines joined. */
const rulesUnder = (rules: string, heading: string): readonly string[] => {
  const at = rules.indexOf(`${heading}\n`);
  if (at < 0) return [];
  const body = rules.slice(at + heading.length).split(/\n### /)[0] ?? '';
  return body
    .split(/\n- /)
    .slice(1)
    .map((item) => oneLine(item).trim());
};

describe.each(AGENTS)("%s's persona", (agent) => {
  const doc = read(agent);
  const pasted = pastedPartOf(doc);
  const rules = sharedRulesOf(doc);

  it('has a part to paste, with the shared rules inside it and nothing after them', () => {
    expect(pasted.length).toBeGreaterThan(0);
    expect(pasted).toContain(RULES_OPEN);
    expect(doc.split(RULES_OPEN)).toHaveLength(2);
    expect(doc.split(RULES_CLOSE)).toHaveLength(2);
    expect(doc.slice(doc.indexOf(RULES_CLOSE) + RULES_CLOSE.length).trim()).toBe('');
  });

  it('names the app only as {{NAME}}', () => {
    expect(pasted).toContain('{{NAME}}');
    expect(pasted.replaceAll('{{NAME}}', '')).not.toMatch(/\{\{|\}\}/);
    expect(pasted).not.toMatch(/fourteen/i);
  });

  it('carries the fixed lines word for word', () => {
    const text = oneLine(rules);
    expect(text).toContain(AI_LINE);
    expect(text).toContain(HEAVY_DRINKING_LINE);
    expect(text).toContain(SLIP_LINE);
  });

  it('carries every shared rule, each with something said', () => {
    RULE_SECTIONS.forEach(({ heading, rules: count }) => {
      const items = rulesUnder(rules, heading);
      expect(items, heading).toHaveLength(count);
      items.forEach((item) => expect(item.length, item).toBeGreaterThanOrEqual(SHORTEST_RULE));
    });
  });

  it('carries the shared rules exactly as they were agreed', () => {
    expect(digestOf(rules)).toBe(SHARED_RULES_DIGEST);
  });

  it('holds no link and no phone number', () => {
    expect(pasted).not.toMatch(/https?:|www\./i);
    expect(pasted).not.toMatch(/\d[\d\s-]{6,}\d/);
  });
});

describe.each(SEE_THE_WEEK)("%s's persona and the person's week", (agent) => {
  it('says what to do with the line about the last seven days', () => {
    const text = oneLine(pastedPartOf(read(agent)));
    WEEK_LINES.forEach((line) => expect(text).toContain(line));
  });
});

describe("Chef's persona", () => {
  it('is never told of a week: Chef is not sent one', () => {
    expect(oneLine(read('chef'))).not.toContain(WEEK_LINES[0]);
  });
});

describe.each(GENERAL_IN_GROUP)("%s's persona", (agent) => {
  const text = oneLine(pastedPartOf(read(agent)));

  it('keeps to general advice in the group, word for word', () => {
    expect(text).toContain(OWN_LINE);
  });

  it('is not medical, and names no condition, scan, medicine or supplement', () => {
    expect(text).toContain('You are not medical, and you say so.');
    expect(text).toMatch(/never name a condition/);
    expect(text).toMatch(/supplement/);
  });
});

describe("Sleep's persona", () => {
  it('knows the first weeks without a drink, and leaves stopping to the shared rule', () => {
    const text = oneLine(pastedPartOf(read('sleep')));
    expect(text).toContain('Sleep is often rough in the first weeks without a drink.');
    expect(text).toContain('the rule below about stopping holds: say its words, no others.');
  });
});

describe("Auto's persona and a person who wants out", () => {
  it('points to stepping back in Settings, never argues and never names another app', () => {
    const text = oneLine(pastedPartOf(read('auto')));
    expect(text).toContain('tell them they can step back in Settings');
    expect(text).toContain('Do not argue them into staying.');
    expect(text).toContain('Never name another app.');
  });
});

describe('the shared rules', () => {
  it('are the same text in all five personas', () => {
    const [first, ...rest] = AGENTS.map((agent) => sharedRulesOf(read(agent)));
    expect(first?.trim().length ?? 0).toBeGreaterThan(0);
    rest.forEach((rules) => expect(rules).toBe(first));
  });
});
