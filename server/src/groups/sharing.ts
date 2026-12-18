// What the group sees of a member: THE one reading of a member's sharing (docs/api.md, "What the
// group sees" and "Step back"). Every reader that decides what another member, a push, a coach or
// the round-up may see of someone goes through `sharingOf`: the scoring's records (routes/today.ts),
// the timeline's view (chat/visible.ts), the facts for Automatos (chat/audience.ts), the pushes
// (push/rules.ts, push/jobs.ts, routes/plans.ts), a check-in's picture (photos/access.ts) and the
// lines moved when it changes (groups/switches.ts).
//
// A member who stepped back reads to everyone else exactly as one who shares neither check-ins nor
// dry days: the same answer, byte for byte. Their own switches are kept as they left them
// (`Member.switches`), and only their own GET and PUT /v1/me/sharing read those.

/** A member's switches on what the group sees, as they set them. */
export type Sharing = Readonly<{ checkIns: boolean; dryDays: boolean; tellOnCheckIn: boolean; tellOnStart: boolean }>;

/** What `sharingOf` reads of a member. */
export type SharingOfMember = Readonly<{ switches: Sharing; steppedBack: boolean }>;

/** Stepped back: shares nothing the group could read. */
const STEPPED_BACK: Sharing = Object.freeze({ checkIns: false, dryDays: false, tellOnCheckIn: false, tellOnStart: false });

/** What the group sees of the member now: their switches, or nothing while they have stepped back. */
export function sharingOf(member: SharingOfMember): Sharing {
  return member.steppedBack ? STEPPED_BACK : member.switches;
}

/** On the score boards: sharing both check-ins and dry days (the score is the two together). */
export function onScoreBoardOf(member: SharingOfMember): boolean {
  const sharing = sharingOf(member);
  return sharing.checkIns && sharing.dryDays;
}

/** Whether the group is told when the member starts a workout (docs/api.md, "Training now"): their
 * switch is on and they share check-ins, so never while they have stepped back. */
export function tellsOnStart(member: SharingOfMember): boolean {
  const sharing = sharingOf(member);
  return sharing.checkIns && sharing.tellOnStart;
}

/** Whether the group may see the member's shared percent on the weight board: not while they have
 * stepped back (their share is kept, and shows again when they come back). */
export function weightShownOf(member: SharingOfMember): boolean {
  return !member.steppedBack;
}
