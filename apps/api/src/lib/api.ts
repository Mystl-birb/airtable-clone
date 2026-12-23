import { initClient } from '@ts-rest/core';
import { contract } from '@airtable/contract';

// The browser's typed API client. baseUrl '/api' = this same site; next.config.ts forwards it to NestJS.
// Only call it inside TanStack Query (useQuery / useMutation), never directly in a component.
export const browserApi = initClient(contract, { baseUrl: '/api', baseHeaders: {} });