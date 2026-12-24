import { TableGate } from '@/components/TableGate';

// /base/{baseId}/{tableId}: one table (lesson 29). The tab bar above it lives in the layout (BaseFrame).
// Lesson 32 draws the grid here; for now the page only checks that the table exists.
export default async function TablePage({ params }: { params: Promise<{ baseId: string; tableId: string }> }) {
  const { baseId, tableId } = await params;
  return <TableGate baseId={baseId} tableId={tableId} />;
}