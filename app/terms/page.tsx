import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Terms — AskIndia' };

export default function Terms() {
  return (
    <main className="band">
      <div className="page prose">
        <h1>Terms of use</h1>
        <p className="note">Plain-language terms. The site owner should review them before launch.</p>
        <h2>Using AskIndia</h2>
        <ul>
          <li>Use AskIndia for research, content and marketing work. Don’t scrape it, resell its data in bulk, or try to get around daily limits.</li>
          <li>Search numbers are estimates from third-party data (Google Ads via DataForSEO) or from AI models, and are labelled as such. Check important figures before you rely on them.</li>
          <li>AI-written drafts and insights can contain mistakes. You are responsible for what you publish.</li>
          <li>Only analyse websites and publish to WordPress sites you have the right to use.</li>
        </ul>
        <h2>Cost and limits</h2>
        <ul>
          <li>AskIndia is free and takes no payments. Fair-use limits protect shared capacity and are listed on the help page.</li>
        </ul>
        <h2>Teams</h2>
        <p>Team owners control who is in their team. Projects saved to a team can be opened and updated by every member; only the person who saved a project can delete it.</p>
      </div>
    </main>
  );
}
