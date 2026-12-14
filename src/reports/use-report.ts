// Sending a report through TanStack Query (api.ts), for the report sheet.

import { useMutation } from '@tanstack/react-query';

import { useApiClient } from '../app-state/session';
import { sendReport, type Report } from './api';

export function useSendReport() {
  const client = useApiClient();
  return useMutation({ mutationFn: (report: Report) => sendReport(client, report) });
}
