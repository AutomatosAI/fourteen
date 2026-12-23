// The one switch for what this iPhone keeps once a session has ended by itself (docs/watch-link.md,
// Marks and every way of clearing). On: the watch's mark, the ids of the facts handled and a one-way
// print of the person's id stay, so an answer the watch had not sent is taken when the same person is
// back. Off: nothing of them stays, and a session that ended is the same as one they signed out of: the
// clear has no mark, and what the watch had not sent goes. Both are held by __tests__/ended.test.ts.

export const KEEP_AFTER_ENDED = true;
