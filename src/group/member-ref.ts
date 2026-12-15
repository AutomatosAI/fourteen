// Another member as an event line, a plan or a challenge names them (docs/api.md, The group chat:
// a `member` is `{ memberId, displayName, you }`, named as the server holds the name now). One
// schema for the chat and Today, so neither imports the other. Pure.

import { z } from 'zod';

const ID_MOST = 200;
const NAME_MOST = 200;

export const MemberRefSchema = z.object({
  memberId: z.string().min(1).max(ID_MOST),
  displayName: z.string().min(1).max(NAME_MOST),
  you: z.boolean(),
});
export type MemberRef = z.infer<typeof MemberRefSchema>;
