import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import Report from '@/components/report/Report';
import { parseReportQuery } from '@/lib/report/query';
import './report.css';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const q = parseReportQuery(await searchParams);
  return { title: q ? `${q.q} — what India asks | Ask India` : 'Ask India report', robots: { index: false } };
}

export default async function ReportPage({ searchParams }: Props) {
  const q = parseReportQuery(await searchParams);
  if (!q) redirect('/');
  return <Report query={q} />;
}
