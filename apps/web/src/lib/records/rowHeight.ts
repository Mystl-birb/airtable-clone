'use client';



import { createContext, useContext } from 'react';
import type { RowHeight } from '@/components/toolbar/ToolbarPopups';

// The toolbar's row height choice (lesson 31) reaches the grid (lesson 32) through this context: the toolbar lives
// in the layout (ViewArea) and the grid in the page under it, so a prop can't go from one to the other. ViewArea
// holds the state and wraps the page in <RowHeightContext value={...}>; the grid reads it with useRowHeight().
export const RowHeightContext = createContext<RowHeight>('short');
export const useRowHeight = () => useContext(RowHeightContext);

// Row heights in px. Short = 32 is measured on airtable.com; the other three are NOT measured yet (ours, close to
// what Airtable shows; re-measure when the grid gets taller rows' content in lesson 41).
export const ROW_PX: Record<RowHeight, number> = { short: 32, medium: 56, tall: 88, extraTall: 128 };