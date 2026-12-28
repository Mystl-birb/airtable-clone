import { Grid } from '@/components/Grid';
import { TableGate } from '@/components/TableGate';

// /base/{baseId}/{tableId}/{viewId}: one view of one table (lesson 30b; airtable.com: /appX/tblX/viwX).
// The tab bar, the view sidebar and the toolbar live in the layout (BaseFrame). TableGate fixes a wrong table or
// view in the URL; the grid (lesson 32) draws the table's records.
// key={viewId} (lesson 37): another view = a fresh grid, so widths dragged in one view never show in the next.
export default async function ViewPage({
  params,
}: {
  params: Promise<{ baseId: string; tableId: string; viewId: string }>;
}) {
  const { baseId, tableId, viewId } = await params;
  return (
    <>
      <TableGate baseId={baseId} tableId={tableId} viewId={viewId} />
      <Grid key={viewId} tableId={tableId} viewId={viewId} />
    </>
  );
}