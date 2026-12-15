// Automatos, as the server calls it: the one module allowed to (eslint.config.js).

export { createAutomatos, DEFAULT_TIMEOUT_MS, type Automatos, type AutomatosOptions, type FetchLike } from './client.js';
export type { AgentPost, PageAsk, Picture, Posted, PrivateTurn, ReplyReport, RoomMember, RoomPost } from './calls.js';
export { AutomatosError, isBusy, refusedWith, type AutomatosFailure } from './errors.js';
export { DEFAULT_STREAM_LIMITS, REAL_TIMERS, type StreamLimits, type Timers, type Wait } from './lines.js';
export { STREAM_CODES, type RelayFrame, type StreamCode } from './relay.js';
export type { CoreMemory, CoreMessage, CorePage, CoreRoom } from './shapes.js';
