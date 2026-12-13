// Automatos, as the server calls it: the one module allowed to (eslint.config.js).

export { createAutomatos, DEFAULT_TIMEOUT_MS, type Automatos, type AutomatosOptions, type FetchLike } from './client.js';
export { AutomatosError, type AutomatosFailure } from './errors.js';
