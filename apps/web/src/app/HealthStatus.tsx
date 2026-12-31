'use client';

import { useQuery } from '@tanstack/react-query';
import { browserApi } from '@/lib/api';
import { Skeleton } from '@/components/ui/Skeleton';

// Temporary: proves web -> /api proxy -> NestJS -> Postgres works. Removed when the homepage is built.
export function HealthStatus() {
  const health = useQuery({
    queryKey: ['health'], // the cache "name": every component asking for ['health'] shares one request
    queryFn: async () => {
      const res = await browserApi.health.check();
      if (res.status !== 200) throw new Error('API is down');
      return res.body; // typed as { ok: boolean; users: number } from the contract
    },
  });

  // While the first request is in flight there is no data yet: show a skeleton the size of the final text
  if (health.isPending)
    return (
      <p aria-busy="true">
        <Skeleton width={340} height={30} />
        <span className="visually-hidden">Checking the API…</span>
      </p>
    );
  if (health.isError) return <p>{health.error.message}</p>;
  return <p>API ok, {health.data.users} users in the database</p>;
}