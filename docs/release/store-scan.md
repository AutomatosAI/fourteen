# Store scan

Every pull request reads the app against the App Store's and Google Play's written rules:
`.github/workflows/store-scan.yml`, job `App Store and Google Play rules`. It catches what a store
would bounce while it is still a line in a change. It does not replace the checks around it: the
release audits (`src/release/__tests__/`), the scans of the built file (`scan-ipa.mjs`,
`scan-apk.mjs`) and a person walking through the app.

## What it does

1. Makes the iPhone and the Android project (`expo prebuild`), on the runner only.
2. Copies what ships into an empty folder (`scripts/store-scan/settings.json`, `ships`). Tests,
   documents and the server stay out: the scanner takes any mention as proof, so a test that says
   "delete account" would stand for a screen that is not there. `app.json` stays out too: the two
   projects are what was made of it. The Android permissions the app refuses are taken out of the
   copy, because some rules read a refusal as a request (`scan-apk.mjs` checks the built file). React
   Native's own names (`com.facebook.react`, `com.facebook.fresco`) are crossed out of it, because the
   scanner takes `com.facebook` for the Facebook SDK; any other `com.facebook` is still found.
3. Runs the scanner over the copy, and judges the answer by our own bar.

It fails on:

- a **critical** or **high** finding nobody has answered;
- a scan that did not see both phones, that skipped a part, or whose report is missing;
- a waiver that no longer fits.

**Medium** findings are advice: listed, never a failure. The run's summary page shows the verdict; the
log has the scanner's whole report, with the dates of rules that are coming.

## Answering a finding

Read the line it names. The scanner matches words, so it is sometimes wrong.

- **It is right:** fix the app.
- **It is wrong:** say so in `scripts/store-scan/waivers.json`, once you have checked it in the code.
  Merging the pull request is the owner's agreement.

A waiver is one of two kinds. Words the scanner misreads are named exactly, with their file:

```json
{
  "finding_id": "BOTH-PLACEHOLDER",
  "severity": "high",
  "file": "src/auth/strings.ts",
  "text": "you@example.com",
  "reason": "The hint inside the empty email field. It is not unfinished copy.",
  "reviewed_by": "Name (confirmed by merging the pull request)",
  "checked_on": "2026-12-22"
}
```

Those words, and nothing else, are taken out of the copy before the scan. The scanner names only the
first place it meets a rule, so a waiver for the place would hide every later one; this way a second
case is still found. There is no line number to keep up to date.

A claim about the whole app ("there is no account deletion") has no words to take out. It carries
its proof instead, each a file and a text that must be in it:

```json
"proof": [{ "file": "src/erase/routes.ts", "text": "path: '/v1/me'" }]
```

If the proof goes, the waiver goes with it.

A claim answers its rule for the whole app: a second case of that rule, added later, is not reported.
So a claim is only for a rule with one answer for the whole app. Where some words set the rule off,
name the words.

A waiver fails the scan until it is taken out when its words or its proof are gone, or when the scanner
does not make a claim's finding any more. It cannot tell when it would no longer mind some accepted
words: take those out of the list and scan again when the scanner moves to a newer commit. A waiver
checked more than 180 days ago is listed as due another look: read the code again, then change
`checked_on`, before the next submission.

`npx vitest run scripts/__tests__/store-scan.test.ts` checks the words and the proofs in seconds.

## The scanner

[mjmirza/app-store-compliance](https://github.com/mjmirza/app-store-compliance), a shell script and
its rules, at the one commit the workflow names. It is fetched for each run and never copied here:
its licence is its own (OpenRoots Agent License 2.3). It reads files and prints. Its hook is not
installed, and nothing is sent anywhere.

To move to a newer commit, change `ref` in the workflow in a pull request of its own: new rules can
bring new findings, and they are easier to answer alone.

Its Ruling Register is off here (`--no-register`). That part asks the owner to vouch for legal points
no scan can see, and belongs to the check before a submission.
