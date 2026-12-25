import { TableGate } from '@/components/TableGate';

// /base/{baseId}/{tableId}/{viewId}: one view of one table (lesson 30b; airtable.com: /appX/tblX/viwX).
// The tab bar and the view sidebar live in the layout (BaseFrame). Lesson 32 draws the grid here; for now the
// page only checks that the table and the view exist.
export default async function ViewPage({
  params,
}: {
  params: Promise<{ baseId: string; tableId: string; viewId: string }>;
}) {
  const { baseId, tableId, viewId } = await params;
  return <TableGate baseId={baseId} tableId={tableId} viewId={viewId} />;
}