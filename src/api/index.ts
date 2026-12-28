import type { UnivApiClient } from './client.ts';
import { createHttpApiClient } from './httpClient.ts';
import { createMockApiClient } from './mockClient.ts';

const configuredMode = (import.meta.env.VITE_DATA_MODE || 'mock').toLowerCase();

export const DATA_MODE: 'mock' | 'api' = configuredMode === 'api' ? 'api' : 'mock';

export const apiClient: UnivApiClient =
  DATA_MODE === 'api' ? createHttpApiClient() : createMockApiClient();

export type { UnivApiClient, AuthSession, RequestListFilters } from './client.ts';
