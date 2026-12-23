import { HealthStatus } from '../HealthStatus';
import { Button } from '../../components/Button';
import { Skeleton } from '../../components/Skeleton';

// The homepage (/). Until lesson 7 it is a demo of the shared components.
export default function HomePage() {
  return (
    <main className="demo">
      <h1>Airtable clone</h1>
      <HealthStatus />

      <div className="demo-row">
        <Button href="#" nav>Sign up for free</Button>
        <Button href="#">Get started for free</Button>
        <Button href="#" variant="secondary">Book demo</Button>
        <Button disabled>Disabled</Button>
        <Button variant="secondary" disabled>Disabled</Button>
      </div>

      <div className="demo-row">
        <Skeleton width={200} height={20} />
        <Skeleton width={120} height={40} radius="lg" tone="strong" />
        <Skeleton width={80} height={24} radius="pill" tone="medium" />
        <Skeleton width={40} height={40} radius="circle" tone="strong" />
      </div>
    </main>
  );
}