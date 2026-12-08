// Copy for the marketing pages. Plain data so pages stay simple.
import { allBrands } from './research';

const BRAND_COUNT = allBrands().length;

export type UseCase = { slug: string; title: string; headline: string; intro: string; points: { h: string; p: string }[]; examples: string[] };

export const USE_CASES: UseCase[] = [
  {
    slug: 'students', title: 'Student projects', headline: 'Back your college project with what India actually searches',
    intro: 'Market research, case studies, startup ideas and dissertations all need evidence of demand. AskIndia turns a topic into the questions people in India ask, with monthly searches you can cite and a brief you can build on.',
    points: [
      { h: 'Size a market in an afternoon', p: 'See how many people search a problem every month, city by city, and which questions show they are ready to buy.' },
      { h: 'Find the real pain points', p: 'Questions starting with why, kaise and kitna show confusion and cost worries better than any survey you can run in a week.' },
      { h: 'Cite it properly', p: 'Every result says whether it is live Google Ads data, an AI estimate or example data, with the date it was collected.' },
      { h: 'Work as a group', p: 'Save research as projects, sort them into folders and share them with your team workspace.' },
    ],
    examples: ['cloud kitchen', 'upsc coaching', 'electric scooter', 'second hand books'],
  },
  {
    slug: 'seo', title: 'SEO', headline: 'Find the long-tail questions your pages should answer',
    intro: 'Search engines and AI answers reward pages that answer real questions directly. AskIndia collects the questions Indians type, in English, Hinglish and Indian languages, with volume and CPC so you can prioritise.',
    points: [
      { h: 'Map a topic in one search', p: 'Questions, prepositions, comparisons, A to Z and numbers show the whole shape of demand around a keyword.' },
      { h: 'Spot content gaps', p: 'Analyse your website to pull out its topics, then see which questions none of your pages answer yet.' },
      { h: 'Track change', p: 'Refresh a saved project to see which searches are new and which dropped out since last month.' },
      { h: 'Draft faster', p: 'Send any question to Content Studio for a structured first draft that answers it in the first two sentences.' },
    ],
    examples: ['gst registration', 'home loan', 'iphone 16', 'best laptop'],
  },
  {
    slug: 'content-marketing', title: 'Content marketing', headline: 'Never run out of ideas your audience is already asking for',
    intro: 'Fill a content calendar with topics that have proven demand. Each idea comes with how many people ask it and whether they want to learn, compare or buy.',
    points: [
      { h: 'Ideas by intent', p: 'Filter by learn, buy, local or brand intent to plan awareness posts, comparisons and product pages.' },
      { h: 'Every format', p: 'Switch the source to YouTube or AI assistants to see how questions change by platform.' },
      { h: 'From question to draft', p: 'Content Studio writes blog posts, YouTube scripts, carousels and LinkedIn posts from a real question.' },
      { h: 'Weekly ideas by email', p: 'Listening alerts email you the new questions on topics you track.' },
    ],
    examples: ['skincare for oily skin', 'mutual funds', 'diwali gifts', 'home workout'],
  },
  {
    slug: 'consumer-research', title: 'Consumer research', headline: 'Hear what customers say when no one is asking them',
    intro: 'People tell search engines things they would never say in a focus group. AskIndia groups those searches so you can read fears, hopes and objections at scale.',
    points: [
      { h: 'Unfiltered objections', p: 'Is it safe, is it worth it, why is it so expensive: the questions that block a purchase.' },
      { h: 'Regional differences', p: 'Compare the same topic across 26 Indian cities and states.' },
      { h: 'AI-written brief', p: 'AI insights summarise pain points, audiences, seasonality and a cautious market-size estimate.' },
      { h: 'Benchmark brands', p: `The free research index tracks what India asks about ${BRAND_COUNT} well-known brands.` },
    ],
    examples: ['health insurance', 'electric car', 'online tuition', 'gold loan'],
  },
  {
    slug: 'paid-media', title: 'Paid ads', headline: 'Plan search campaigns with rupee CPCs and buyer intent',
    intro: 'See cost per click in rupees, competition and buying intent for every suggestion, then export the list straight into your ad planning sheet.',
    points: [
      { h: 'CPC in ₹', p: 'Google Ads CPC converted to rupees, with a competition score from 0 to 100.' },
      { h: 'Buying-intent filter', p: 'Keep only price, EMI, under ₹X, near me and best-of searches for performance campaigns.' },
      { h: 'Negative keywords', p: 'Hide branches you do not want and export the rest; hidden items stay out of the CSV.' },
      { h: 'Seasonality', p: '12-month trend lines show festive peaks before you set budgets.' },
    ],
    examples: ['laptop under 50000', 'car insurance', 'study abroad', 'packers and movers'],
  },
  {
    slug: 'public-relations', title: 'Public relations', headline: 'Know what the public is asking about a brand, before it becomes a story',
    intro: 'Search questions are an early signal of how people see a brand, a product or an issue. Track them weekly and answer them first.',
    points: [
      { h: 'Brand perception', p: 'Search any brand to see the worries and comparisons attached to its name.' },
      { h: 'Listening alerts', p: 'Get a weekly email when new questions appear about your brand or category.' },
      { h: 'Pitch with data', p: 'Export a high-resolution wheel image and the numbers behind it for a deck or a press note.' },
      { h: 'Free benchmarks', p: 'Use the research index to compare a brand with its category.' },
    ],
    examples: ['air india', 'paytm', 'ola electric', 'byjus'],
  },
];

export const FEATURES: { id: string; h: string; p: string; access: string }[] = [
  { id: 'search', h: 'Questions, prepositions, comparisons, A–Z and numbers', p: 'One topic becomes every way India asks about it, from autocomplete on Google, YouTube and Google Shopping, in English, Hinglish and six Indian languages, for 26 regions.', access: 'No account needed' },
  { id: 'ai-source', h: 'What people ask AI assistants', p: 'Switch the source to AI assistants to see the longer, conversational questions people put to ChatGPT-style tools (modelled by AI and labelled as estimates).', access: 'Free account' },
  { id: 'website', h: 'Analyse a website', p: 'Drop in a website address. AskIndia reads its title, description and headings, picks the topics it covers and researches each one.', access: 'No account needed' },
  { id: 'wheel', h: 'The question wheel', p: 'A two-ring wheel shows each way of asking and every search inside it. Tap a section to focus, tap a search to open it, write about it or hide it.', access: 'No account needed' },
  { id: 'data', h: 'Data cards and table', p: 'Monthly searches, CPC in rupees, competition, intent and a 12-month trend for every suggestion, sortable and filterable.', access: 'No account needed' },
  { id: 'compare', h: 'Compare over time', p: 'Refresh a saved project to fetch fresh data. New searches are marked NEW and the ones that dropped out are listed as GONE.', access: 'Free account' },
  { id: 'alerts', h: 'Listening alerts', p: 'Track topics and get a weekly email with the new questions people started asking.', access: 'Free account' },
  { id: 'hide', h: 'Hide branches and suggestions', p: 'Prune anything that is off-topic. Hidden items disappear from the wheel, cards, table and exports, and are saved with the project.', access: 'No account needed' },
  { id: 'export', h: 'CSV and image export', p: 'Download the data as CSV for spreadsheets, or the wheel as a high-resolution PNG for slides.', access: 'No account needed' },
  { id: 'projects', h: 'Projects, folders and history', p: 'Save research as projects, organise them in folders, and find any past search in your history.', access: 'Free account' },
  { id: 'team', h: 'Team workspace', p: 'Invite teammates by email and share projects with the whole team.', access: 'Free account' },
  { id: 'studio', h: 'Content Studio', p: 'Turn a real question into a structured draft (blog post, YouTube script, carousel, LinkedIn post or FAQ page), edit it, export it or publish it to WordPress.', access: 'Free account' },
  { id: 'insights', h: 'AI insights', p: 'A research brief from the searches: pain points, audiences, content and business ideas, seasonality and a cautious market size.', access: 'Free account' },
  { id: 'sources', h: 'Published sources', p: 'Find papers, reports and datasets on your topic from OpenAlex, or look up a DOI through Crossref. Every result shows whether the full text is openly available, whether it was retracted, and where the record came from.', access: 'No account needed' },
  { id: 'index', h: 'Free research index', p: 'Public research pages for well-known Indian brands across travel, education, finance, food, auto, tech and more.', access: 'No account needed' },
];

export const FAQ: { q: string; a: string }[] = [
  { q: 'Where do the questions come from?', a: 'When live data is switched on, AskIndia asks Google, YouTube or Google Shopping autocomplete what people type after and before your topic, for the region and language you pick, and looks up Google Ads monthly searches and cost per click for every suggestion through DataForSEO. Each result says where its numbers came from. When no search-data provider is connected, AskIndia says so instead of showing made-up numbers.' },
  { q: 'What is an “AI estimate”?', a: 'If live data is not available, or when you pick the AI assistants source, an AI model writes the likely searches and estimates their numbers. These are useful for ideas and direction. Check them against a keyword tool before citing them.' },
  { q: 'What do NEW and GONE mean?', a: 'When the same search has been collected before, AskIndia compares the two. NEW marks searches that were not there last time; GONE lists searches that dropped out.' },
  { q: 'How often does data refresh?', a: 'Each search is cached for 30 days and shared, so repeat searches are instant and free. Signed-in accounts can refresh a saved project at any time to compare.' },
  { q: 'What counts toward my daily limit?', a: 'Only new searches. Opening a cached search, a saved project or a research index page is free.' },
  { q: 'Does AskIndia cost anything?', a: 'No. AskIndia has no paid plans, upgrades or payments. A free account lets you save your work. Fair-use limits exist only to protect shared capacity and the paid data sources behind live search.' },
  { q: 'How do listening alerts work?', a: 'Pick a topic, region, language and source. Once a week AskIndia checks it and emails you any new questions. You can also see the latest changes on the Alerts page.' },
  { q: 'Is my WordPress password stored?', a: 'No. Content Studio uses a WordPress application password only for the one request that publishes your post, over https, and does not save it. You can revoke application passwords in WordPress at any time.' },
  { q: 'Where do published sources come from?', a: 'Paper and report search uses OpenAlex, an open index of scholarly works. DOI lookups use Crossref. AskIndia shows whether the full text is open, abstract-only or not available, and never gets around a paywall.' },
  { q: 'Who can see my projects?', a: 'Only you, unless you save a project to a team workspace; then everyone in that team can open it. Only the person who saved a project can delete it.' },
];
