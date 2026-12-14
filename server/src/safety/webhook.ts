// The named contact's webhook (REPORTS_WEBHOOK_URL, optional): each new report posts one JSON line
// to it after the answer: the report's id, the kind of target, the reason and the time. No words, no
// name, no person's or group's id: the contact reads the report itself in the database. The address
// is a secret: it is never logged and never in an error. A failure is logged by its kind and not
// retried; the row is the record. eslint.config.js lifts the fetch rule for this file.

import type { PushFetch } from '../push/expo.js';
import type { ReportReason, ReportTarget } from './reports-store.js';

export type ReportNotice = Readonly<{ reportId: string; kind: ReportTarget; reason: ReportReason; time: string }>;

export type Webhook = Readonly<{ post: (notice: ReportNotice) => Promise<void> }>;

export type WebhookFailure = 'timeout' | 'network' | 'refused';

export class WebhookError extends Error {
  readonly kind: WebhookFailure;
  readonly status: number | null;

  constructor(kind: WebhookFailure, status: number | null) {
    super(`The reports webhook: ${kind}.`);
    this.name = 'WebhookError';
    this.kind = kind;
    this.status = status;
  }
}

const TIMEOUT_MS = 10_000;

export function createWebhook(url: string, fetcher: PushFetch = fetch, timeoutMs = TIMEOUT_MS): Webhook {
  const post = async (notice: ReportNotice): Promise<void> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetcher(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(notice),
        signal: controller.signal,
        redirect: 'error',
      }).catch(() => {
        throw new WebhookError(controller.signal.aborted ? 'timeout' : 'network', null);
      });
      await response.body?.cancel().catch(() => undefined);
      if (!response.ok) throw new WebhookError('refused', response.status);
    } finally {
      clearTimeout(timer);
    }
  };
  return Object.freeze({ post });
}
