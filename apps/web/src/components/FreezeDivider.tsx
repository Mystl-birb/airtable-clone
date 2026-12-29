'use client';

import { useRef, useState } from 'react';

// ours: the frozen part may fill up to 60% of the grid's width. airtable.com has a limit too (dragging far right
// shows no count and freezes nothing) but where it starts wasn't measured.
const MAX_SHARE = 0.6;

// Which count (1, 2, 3...) has its edge nearest to x. Python: min(range(len(edges)), key=lambda i: abs(edges[i] - x)) + 1
function nearestCount(edges: number[], x: number) {
  let best = 0;
  edges.forEach((edge, i) => {
    if (Math.abs(edge - x) < Math.abs(edges[best] - x)) best = i;
  });
  return best + 1;
}

// x = where the line is now (px from the grid's left side); left / width = the grid box, read once when the drag starts
type Drag = { x: number; left: number; width: number };

// Lesson 46c: the frozen part's right edge, made draggable (measured on airtable.com, scratchpad base27/: its
// .paneDivider). Invisible until hovered; then a grey line, a blue handle and a tip at the mouse's height. Dragging
// moves the line with the mouse and the tip says "Freeze N columns" (N = the column edge nearest to the mouse);
// letting go there saves N. edges[k - 1] = where the frozen part ends with k columns frozen (Grid works them out).
export function FreezeDivider({
  edges,
  count,
  onFreeze,
}: {
  edges: number[];
  count: number;
  onFreeze: (count: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [y, setY] = useState(0); // the mouse's height in the grid, for the handle and the tip
  const [drag, setDrag] = useState<Drag | null>(null);

  const target = drag ? nearestCount(edges, drag.x) : null;
  const allowed = drag !== null && target !== null && edges[target - 1] <= drag.width * MAX_SHARE;

  function follow(e: React.PointerEvent) {
    // from the grid's top (not the divider's: hovering moves the divider's top from 32 to 0)
    setY(e.clientY - (ref.current?.parentElement?.getBoundingClientRect().top ?? 0));
    if (drag) setDrag({ ...drag, x: Math.min(Math.max(e.clientX - drag.left, 84), drag.width - 6) });
  }
  function start(e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return; // left button only
    const grid = e.currentTarget.parentElement!.getBoundingClientRect();
    e.preventDefault(); // no text selection while dragging
    e.currentTarget.setPointerCapture(e.pointerId); // the moves keep coming here even off the 6px divider
    setDrag({ x: e.clientX - grid.left, left: grid.left, width: grid.width });
  }
  function end() {
    if (allowed && target !== count) onFreeze(target);
    setDrag(null);
  }

  return (
    <div
      ref={ref}
      className={drag ? 'grid__divider is-dragging' : 'grid__divider'}
      style={{ left: drag ? drag.x : edges[count - 1] }}
      aria-hidden="true" // mouse only (ours: airtable.com's has no keyboard way either, as far as the capture shows)
      onPointerEnter={follow}
      onPointerMove={follow}
      onPointerDown={start}
      onPointerUp={end}
      onPointerCancel={() => setDrag(null)}
    >
      <div className="grid__divider-line" />
      <div className="grid__divider-handle" style={{ top: y }} />
      <div className="grid__divider-tip" style={{ top: y }}>
        {allowed ? (
          <>
            Freeze <span className="grid__divider-count">{target}</span> column{target === 1 ? '' : 's'}
          </>
        ) : (
          'Drag to adjust the number of frozen columns'
        )}
      </div>
    </div>
  );
}