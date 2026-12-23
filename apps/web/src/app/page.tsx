import { HealthStatus } from './HealthStatus';

// The homepage (/). Until lesson 7 it only shows that the whole stack works.
export default function HomePage() {
  return (
    <main>
      <h1>Airtable clone</h1>
      <HealthStatus />
    </main>
  );
}