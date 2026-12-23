'use client';

import { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// One QueryClient (the cache) for the whole browser tab. useState keeps the same one across re-renders.
export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 60_000 } } }), // data counts as fresh for 1 minute
  );
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}