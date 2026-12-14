// The product's own Clerk application: the seam in AppDeps (types.ts) and the real one (backend.ts).

export {
  createClerk,
  EXPIRED_GRACE_MS,
  KEY_ID_LIMIT_REASON,
  PAUSED_REASON,
  TOKEN_EXPIRED_REASON,
  type ClerkOptions,
  type DeleteUser,
  type VerifyToken,
} from './backend.js';
export {
  keyIds,
  UNKNOWN_KEY_IDS_IN_ALL,
  UNKNOWN_KEY_IDS_PER_ADDRESS,
  type KeyIdLimits,
  type KeyIds,
} from './key-ids.js';
export { PAUSE_AFTER_FAULT_MS } from './pause.js';
export { TOKEN_LIFETIME_MAX_S } from './token-shape.js';
export {
  CLERK_USER_ID_PATTERN,
  ClerkError,
  clerkUserIdOf,
  type Clerk,
  type ClerkFailure,
  type ClerkUserId,
  type ExpiredToken,
} from './types.js';
