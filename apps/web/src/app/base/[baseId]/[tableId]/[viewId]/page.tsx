import { TableGate } from '@/components/tables/TableGate';

// /base/{baseId}/{tableId}/{viewId}: one view of one table (lesson 30b; airtable.com: /appX/tblX/viwX).
// Lesson 46d: the grid moved to the layout (ViewArea), so it can swap to a clicked table before this page has
// come back from the server. This page only checks the URL: TableGate fixes a wrong table or view.
export default async function ViewPage({
  params,
}: {
  params: Promise<{ baseId: string; tableId: string; viewId: string }>;
}) {
  const { baseId, tableId, viewId } = await params;
  return <TableGate baseId={baseId} tableId={tableId} viewId={viewId} />;
}