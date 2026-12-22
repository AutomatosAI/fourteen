// The bar. The scanner's own verdict stops only at a critical finding; this one stops at anything
// a store has a written rule about and nobody has answered: every critical and high finding with no
// waiver, a scan that did not cover both phones, and a waiver that no longer fits. Medium findings
// are advice: they are listed, and never fail.

import { LOOK_AGAIN_DAYS, isClaim, isDue, nameOf } from './waivers.mjs';

const STOPS = ['critical', 'high'];
/** The scanner's own way of saying a part was skipped. It is a note there, and a failure here. */
const SKIPPED = /^Note\..*(?:not checked|could not)/i;
/** Those notes are only in the scanner's own text, so a scan without it is not a whole one. */
const NO_REPORT = "the scanner's report is missing, so a part it skipped could go unseen";

function coverageProblems({ coverage, note, platforms }) {
  if (!coverage) return [`the app was not scanned: ${note || 'no reason given'}`];
  const unseen = platforms.filter((platform) => !coverage[platform]);
  return [
    ...(coverage.state === 'complete' ? [] : [`the scan was incomplete: ${coverage.reason}`]),
    ...unseen.map((platform) => `the scanner found no ${platform} project`),
  ];
}

function answers(claims, finding) {
  return claims.find(
    (claim) => claim.finding_id === finding.id && claim.severity === finding.severity,
  );
}

/**
 * @param {{
 *   scanned: { coverage: object | null, note: string, findings: readonly object[] },
 *   report: string,
 *   platforms: readonly string[],
 *   waivers: readonly object[],
 *   problems: readonly string[],
 *   today: string,
 * }} input `scanned` is the sweep's result for the app, `report` the scanner's whole text
 */
export function judge({ scanned, report, platforms, waivers, problems, today }) {
  const claims = waivers.filter(isClaim);
  const stops = scanned.findings.filter((finding) => STOPS.includes(finding.severity));
  const answered = stops.filter((finding) => answers(claims, finding));
  const idle = scanned.coverage
    ? claims.filter((claim) => !answered.some((finding) => answers([claim], finding)))
    : [];
  const notes = report.split('\n').filter((line) => SKIPPED.test(line.trim()));
  const failures = {
    unanswered: stops.filter((finding) => !answered.includes(finding)),
    problems: [
      ...coverageProblems({ ...scanned, platforms }),
      ...(report.trim() === '' ? [NO_REPORT] : []),
      ...notes.map((line) => line.trim()),
      ...problems,
      ...idle.map((claim) => `${nameOf(claim)}: not reported any more, take the waiver out`),
    ],
  };
  return {
    ok: failures.unanswered.length === 0 && failures.problems.length === 0,
    ...failures,
    accepted: waivers.filter((waiver) => !idle.includes(waiver)),
    due: waivers.filter((waiver) => isDue(waiver, today)),
    advice: scanned.findings.filter((finding) => !STOPS.includes(finding.severity)),
  };
}

const findingLines = (finding) => [
  `- **${finding.severity}** \`${finding.id}\` ${finding.title}`,
  ...(finding.file ? [`  - where: \`${finding.file}\``] : []),
  ...(finding.fix ? [`  - the scanner's fix: ${finding.fix}`] : []),
];

function section(title, lines) {
  return lines.length === 0 ? [] : ['', `### ${title}`, '', ...lines];
}

/** The verdict as Markdown: the log and the run's summary page show the same lines. */
export function verdictLines({ app, scanner, verdict, notScanned }) {
  const { ok, unanswered, problems, accepted, due, advice } = verdict;
  return [
    `## Store scan: ${app}, ${ok ? 'pass' : 'FAIL'}`,
    '',
    `Scanner ${scanner}. ${unanswered.length} to answer, ${problems.length} problems, ` +
      `${accepted.length} accepted, ${advice.length} advice.`,
    ...section('To answer: fix it, or accept it in waivers.json', unanswered.flatMap(findingLines)),
    ...section(
      'Problems with the scan or a waiver',
      problems.map((line) => `- ${line}`),
    ),
    ...section(
      'Accepted',
      accepted.map((waiver) => `- \`${nameOf(waiver)}\`: ${waiver.reason}`),
    ),
    ...section(
      `Accepted more than ${LOOK_AGAIN_DAYS} days ago: read the code again before the next submission`,
      due.map((waiver) => `- \`${nameOf(waiver)}\`, last on ${waiver.checked_on}`),
    ),
    ...section('Advice (never fails the scan)', advice.flatMap(findingLines)),
    ...section('Not in the app, so not scanned', [notScanned.join(', ')]),
  ];
}
