import { TableGate } from '@/components/tables/TableGate';

// /base/{baseId} without a table: TableGate sends it on to the first table (lesson 29)
export default async function BasePage({ params }: { params: Promise<{ baseId: string }> }) {
  const { baseId } = await params;
  return <TableGate baseId={baseId} />;
}