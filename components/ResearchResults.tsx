'use client';
import ResultsView, { type Q } from './ResultsView';
import { useMe } from './useMe';
import type { DataType, Diff, ResultData } from '@/lib/shared';

const NONE = { mods: [], queries: [] };

/** Read-only results for public research pages (no hiding, saving or insights). */
export default function ResearchResults(p: { data: ResultData; dataType: DataType; query: Q; fetchedAt: string | null; diff: Diff | null }) {
  const me = useMe();
  return <ResultsView {...p} hidden={NONE} cacheDays={me?.cacheDays ?? 30} titleTag="h1" />;
}
