import type { Metadata } from 'next';
import SourcesExplorer from '@/components/SourcesExplorer';

export const metadata: Metadata = {
  title: 'Find published sources — Ask India',
  description: 'Search papers, reports and datasets in OpenAlex and look up DOIs through Crossref, with open-access and retraction status shown for every record.',
};

export default function SourcesPage() {
  return <SourcesExplorer />;
}
