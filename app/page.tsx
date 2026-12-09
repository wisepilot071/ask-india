import { redirect } from 'next/navigation';
import Explorer from '@/components/Explorer';
import HomeSearch from '@/components/HomeSearch';
import SiteAnalysis from '@/components/SiteAnalysis';
import { parseReportQuery, reportHref } from '@/lib/report/query';
import './report/report.css';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Home({ searchParams }: Props) {
  const sp = await searchParams;
  // Saved keyword projects still open in the explorer; website analysis has its own page.
  if (sp.project) return <Explorer />;
  if (sp.mode === 'site') return <SiteAnalysis />;
  // Old topic links (/?q=toys) open the new report.
  const q = sp.q ? parseReportQuery(sp) : null;
  if (q) redirect(reportHref(q));
  return <HomeSearch />;
}
