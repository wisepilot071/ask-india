import { redirect } from 'next/navigation';
import Explorer from '@/components/Explorer';
import HomeSearch from '@/components/HomeSearch';
import { parseReportQuery, reportHref } from '@/lib/report/query';
import './report/report.css';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Home({ searchParams }: Props) {
  const sp = await searchParams;
  // Saved projects and website analysis still use the explorer.
  if (sp.project || sp.mode === 'site') return <Explorer />;
  // Old topic links (/?q=toys) open the new report.
  const q = sp.q ? parseReportQuery(sp) : null;
  if (q) redirect(reportHref(q));
  return <HomeSearch />;
}
