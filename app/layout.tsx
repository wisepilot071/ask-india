import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import Header from '@/components/Header';
import Ankur from '@/components/Ankur';
import './globals.css';
import './pages.css';

export const metadata: Metadata = {
  title: 'Ask India — what India searches',
  description: 'Ask India shows what people in India ask about any topic: questions, comparisons and A to Z ideas from Google, YouTube, Bing and AI assistants. Built for students doing market research.',
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'),
  openGraph: { title: 'Ask India', description: 'See what India is asking about any topic.', type: 'website' },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#F7F3EA' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,500;6..72,600&family=Source+Sans+3:wght@400;600;700&family=Noto+Sans+Devanagari:wght@400;600&family=Noto+Sans+Bengali:wght@400;600&family=Noto+Sans+Tamil:wght@400;600&family=Noto+Sans+Telugu:wght@400;600&display=swap" rel="stylesheet" />
      </head>
      <body>
        <Header />
        {children}
        <footer className="foot">
          <div className="footCols">
            <div><b>Ask India</b><span>Search research for India</span></div>
            <nav aria-label="Product"><b>Product</b><Link href="/">Search a topic</Link><Link href="/?mode=site">Analyse a website</Link><Link href="/features">Features</Link><Link href="/features/alerts">Listening alerts</Link><Link href="/studio">Content Studio</Link><Link href="/sources">Published sources</Link></nav>
            <nav aria-label="Research"><b>Research</b><Link href="/research">Brand research index</Link><Link href="/for/students">For students</Link><Link href="/for/seo">For SEO</Link><Link href="/for/content-marketing">For content marketing</Link><Link href="/for/consumer-research">For consumer research</Link></nav>
            <nav aria-label="Help"><b>Help</b><Link href="/help">Help &amp; FAQ</Link><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link></nav>
          </div>
          <span>Ask India is free. Every number says where it came from; a missing number is shown as “–”, never as zero.</span>
        </footer>
        <Ankur />
      </body>
    </html>
  );
}
