import { TableGate } from '@/components/tables/TableGate';

// /base/{baseId}/{tableId} without a view (lesson 29 opened tables here; since lesson 30b a table is shown through
// one of its views): TableGate sends it on to the table's first view. The tab bar links here.
export default async function TablePage({ params }: { params: Promise<{ baseId: string; tableId: string }> }) {
  const { baseId, tableId } = await params;
  return <TableGate baseId={baseId} tableId={tableId} />;
}