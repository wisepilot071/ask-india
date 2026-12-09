import { describe, expect, it } from 'vitest';
import { amazonProducts, cleanProducts, shoppingProducts } from '@/lib/report/products';
import { amazonInsights, amazonItems, brandOf, parseBought } from '@/lib/report/amazon';
import { complaintsFrom } from '@/lib/report/complaints';
import { cagrIn, estimatesFrom, figuresIn } from '@/lib/report/market';
import { mdToHtml } from '@/lib/markdown';
import { parseTimeline, trendsGeo } from '@/lib/report/trends';

describe('cleanProducts', () => {
  it('keeps at most 10, drops duplicates and blanks, ranks in order', () => {
    const raw = { products: [
      { name: 'NAVYSPORT Cushioned Ankle Socks Pack of 5', brand: 'NAVYSPORT', price: '₹269.00', store: 'Amazon.in', why: 'Amazon bestseller' },
      { name: 'navysport cushioned ankle socks pack of 5', brand: 'x', price: '₹1', store: 'Amazon.in' },
      { name: '', price: '₹10' },
      ...Array.from({ length: 12 }, (_, i) => ({ name: `Product ${i}`, price: 'Rs. 1,299', store: 'Flipkart' })),
    ] };
    const out = cleanProducts(raw);
    expect(out).toHaveLength(10);
    expect(out[0]).toMatchObject({ rank: 1, price: '₹269.00', store: 'Amazon.in' });
    expect(out[1]).toMatchObject({ rank: 2, name: 'Product 0', price: '₹1,299', store: 'Flipkart' });
  });

  it('never links to a URL the model wrote; links go to a store search', () => {
    const [p] = cleanProducts({ products: [{ name: 'Puma Lifestyle Socks', price: 'about 500', store: 'Some Shop', url: 'https://evil.example/x' }] });
    expect(p.price).toBeNull();
    expect(p.link.url).toBe('https://www.google.com/search?tbm=shop&gl=in&q=Puma%20Lifestyle%20Socks');
    const [a] = cleanProducts([{ name: 'Decathlon Running Socks', store: 'amazon india', price: '199' }]);
    expect(a.link.url).toBe('https://www.amazon.in/s?k=Decathlon%20Running%20Socks');
    expect(a.price).toBe('₹199');
  });
});

describe('shoppingProducts (Google Shopping India)', () => {
  it('keeps the real photo, price, rating and store link; refuses non-https URLs', () => {
    const out = shoppingProducts({ shopping_results: [
      { title: 'Campus Mens North Running Shoes', source: 'Amazon.in', price: '₹1,299.00', rating: 4.1, reviews: 23456, product_link: 'https://www.google.com/shopping/product/1', thumbnail: 'https://encrypted-tbn0.gstatic.com/a.jpg' },
      { title: 'Shoe 2', source: 'Flipkart', price: '$20', thumbnail: 'javascript:alert(1)', link: 'http://x' },
    ] });
    expect(out[0]).toMatchObject({ rank: 1, price: '₹1,299.00', store: 'Amazon.in', why: '4.1★ from 23,456 ratings', image: 'https://encrypted-tbn0.gstatic.com/a.jpg', link: { url: 'https://www.google.com/shopping/product/1' } });
    expect(out[1].image).toBeNull();
    expect(out[1].price).toBeNull();
    expect(out[1].link.url).toBe('https://www.flipkart.com/search?q=Shoe%202');
  });
});

describe('Google Trends timeline', () => {
  it('reads weekly points, clamps 0–100 and keeps the partial week flag', () => {
    const pts = parseTimeline({ interest_over_time: { timeline_data: [
      { date: 'Dec 7 – 13, 2025', timestamp: '1765065600', values: [{ query: 'earbuds', extracted_value: 42 }] },
      { date: 'bad', timestamp: 'x', values: [] },
      { date: 'Dec 6 – 12, 2026', timestamp: '1796515200', partial_data: true, values: [{ query: 'earbuds', value: '120' }] },
    ] } }, 'earbuds');
    expect(pts).toEqual([
      { t: '2025-12-07T00:00:00.000Z', label: 'Dec 7 – 13, 2025', v: 42 },
      { t: '2026-12-06T00:00:00.000Z', label: 'Dec 6 – 12, 2026', v: 100, partial: true },
    ]);
    expect(parseTimeline({}, 'x')).toEqual([]);
  });
  it('maps cities to their state', () => {
    expect(trendsGeo('Mumbai')).toEqual(['IN-MH', 'Maharashtra']);
    expect(trendsGeo('All India')).toEqual(['IN', 'India']);
  });
});

describe('amazonProducts', () => {
  it('skips sponsored, keeps photo, price, badge, rating and monthly buys; links only to amazon.in', () => {
    const out = amazonProducts({ organic_results: [
      { sponsored: true, title: 'Ad earbuds', asin: 'A0' },
      { title: 'boAt Airdopes 141', asin: 'B1', extracted_price: 1099, rating: 4.1, reviews: 412345, badges: ['Best seller'], bought_last_month: '10K+ bought in past month', link_clean: 'https://www.amazon.in/dp/B1/', thumbnail: 'https://m.media-amazon.com/images/I/x.jpg' },
      { title: 'Odd link earbuds', asin: 'B2', link: 'https://evil.example/x' },
    ] });
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ rank: 1, price: '₹1,099', store: 'Amazon.in', why: 'Best seller · 4.1★ from 4,12,345 ratings · 10K+ bought in past month', link: { url: 'https://www.amazon.in/dp/B1/' }, image: 'https://m.media-amazon.com/images/I/x.jpg' });
    expect(out[1].link.url).toBe('https://www.amazon.in/s?k=Odd%20link%20earbuds');
  });
});

describe('Amazon keyword snapshot', () => {
  const raw = { organic_results: [
    { title: 'boAt Airdopes 141', asin: 'A1', extracted_price: 1099, rating: 4.1, reviews: 400000, badges: ['Best seller'], bought_last_month: '10K+ bought in past month', link_clean: 'https://www.amazon.in/dp/A1/' },
    { title: 'Noise Buds VS102', asin: 'A2', extracted_price: 1299, rating: 4.0, reviews: 90000, bought_last_month: '5K+ bought in past month' },
    { title: 'boAt Airdopes 91', asin: 'A3', extracted_price: 899, rating: 3.9, reviews: 20000, sponsored: true },
    { title: 'Wireless Earbuds Bluetooth 5.3', asin: 'A4', extracted_price: 299, rating: 3.5, reviews: 40, badges: ['Limited time deal'], bought_last_month: '1L+ bought in past month' },
    { title: 'boAt Airdopes 141', asin: 'A1' },
  ] };
  it('parses page 1, de-duplicates, guesses brands and reads "bought" labels', () => {
    const items = amazonItems(raw);
    expect(items.map((i) => [i.pos, i.brand, i.sponsored])).toEqual([[1, 'boAt', false], [2, 'Noise', false], [3, 'boAt', true], [4, 'Other', false]]);
    expect(parseBought('10K+ bought in past month')).toBe(10000);
    expect(parseBought('1L+ bought in past month')).toBe(100000);
    expect(parseBought('500+ bought in past month')).toBe(500);
    expect(brandOf("Men's Cotton Socks")).toBe('Other');
  });
  it('sums demand, ranks brands, prices and scores competition', () => {
    const s = amazonInsights(amazonItems(raw))!;
    expect(s).toMatchObject({ results: 4, organic: 3, sponsored: 1, adShare: 25, boughtTotal: 115000, boughtListings: 3, bestSellers: 1, deals: 1, avgRating: 3.9 });
    expect(s.brands).toEqual([{ name: 'boAt', count: 1 }, { name: 'Noise', count: 1 }, { name: 'Others', count: 1 }]);
    expect(s.price).toMatchObject({ min: 299, max: 1299, median: 999 });
    expect(s.competition.level).toMatch(/Low|Medium|High/);
    expect(amazonInsights([])).toBeNull();
  });
});

describe('Pain points from Amazon reviews', () => {
  const page = (title: string, neg: number) => ({ fallbackLink: 'https://www.amazon.in/s?k=x', raw: {
    product_results: { title, link_clean: 'https://www.amazon.in/dp/' + title + '/', rating: 3.9, reviews: 100 },
    reviews_information: {
      summary: { insights: [
        { title: 'Like', sentiment: 'positive', mentions: { total: 900, negative: 5 }, examples: [{ snippet: 'Not bad at all, I like it a lot really' }] },
        { title: 'Battery life', sentiment: 'mixed', mentions: { total: 2000, negative: neg }, examples: [{ snippet: 'Battery stopped charging after two weeks of use', link: 'https://www.amazon.in/portal/customer-reviews/srp/-/R1' }, { snippet: 'Great battery, lasts all day long for me' }] },
        { title: 'Connectivity', sentiment: 'negative', mentions: { total: 800, negative: 600 }, examples: [{ snippet: 'Keeps disconnecting from my phone every few minutes', link: 'https://evil.example/x' }] },
      ] },
      authors_reviews: [{ rating: 5, text: 'Superb product, worth every rupee spent' }, { rating: 1, text: 'Worst purchase, left bud died in a month' }],
    } } });
  it('ranks topics by complaints, keeps only negative quotes and amazon.in links', () => {
    const r = complaintsFrom([page('A', 1000), page('B', 400)]);
    expect(r.topics.map((t) => [t.topic, t.negative, t.products])).toEqual([['Battery life', 1400, 2], ['Connectivity', 1200, 2]]);
    expect(r.topics[0].share).toBe(35);
    const texts = r.complaints.map((c) => c.text);
    expect(texts).toContain('Worst purchase, left bud died in a month');
    expect(texts).toContain('Battery stopped charging after two weeks of use');
    expect(texts.some((t) => /Great battery|Superb|I like it/.test(t))).toBe(false);
    expect(new Set(texts).size).toBe(texts.length);
    expect(r.complaints[0]).toMatchObject({ rank: 1, topic: 'Low rating', stars: 1 });
    expect(r.complaints.find((c) => c.topic === 'Connectivity')!.link).toBeNull();
    expect(r.products.map((p) => p.title)).toEqual(['A', 'B']);
  });
});

describe('Market size figures (sector and industry)', () => {
  it('pulls each money figure with its year, reported or forecast, exactly as written', () => {
    expect(figuresIn('The India wireless earbuds market size reached USD 1.1 billion in 2025, is projected to reach USD 1.9 billion by 2034 at a CAGR of 5.75% ...'))
      .toEqual([{ year: 2025, kind: 'reported', text: 'USD 1.1 billion', currency: 'USD', value: 1.1 }, { year: 2034, kind: 'forecast', text: 'USD 1.9 billion', currency: 'USD', value: 1.9 }]);
    expect(figuresIn('The India true wireless stereo earbuds market generated a revenue of USD 1,730.5 million in 2022 and is expected to reach USD 22,160.5 million by 2030.').map((f) => [f.year, f.value, f.kind]))
      .toEqual([[2022, 1.7305, 'reported'], [2030, 22.1605, 'forecast']]);
    expect(figuresIn('India Consumer Electronics Market size was valued at USD 86.49 Bn in 2025 and is projected to reach USD 170.85 Bn by 2035').map((f) => f.text)).toEqual(['USD 86.49 Bn', 'USD 170.85 Bn']);
    expect(figuresIn('The market is worth ₹1.5 lakh crore in 2024')[0]).toMatchObject({ currency: 'INR', value: 150000, year: 2024 });
    expect(figuresIn('estimated at 0.5 billion units in 2026')).toEqual([]);
    expect(figuresIn('valued to increase by USD 15.38 billion')).toEqual([]);
    expect(cagrIn('grow at a CAGR of 6.05% to reach')).toEqual({ text: '6.05%', value: 6.05 });
    expect(cagrIn('a 17.6% CAGR. India is')).toEqual({ text: '17.6%', value: 17.6 });
  });
  it('keeps India estimates only and puts the most complete one first', () => {
    const serp = { organic_results: [
      { title: 'Consumer Electronics Market Size, Share Report', link: 'https://www.grandviewresearch.com/x', source: 'Grand View Research', snippet: 'Consumer electronics market size was valued at $1319.3B in 2025 and is projected to grow to $2074.0B by 2033, at a CAGR of 5.9%' },
      { title: 'India Consumer Electronics Market', link: 'https://www.custommarketinsights.com/x', source: 'Custom Market Insights', snippet: 'India Consumer Electronics Market size was valued at USD 86.49 Bn in 2025 and is projected to reach USD 170.85 Bn by 2035, growing at a CAGR ...' },
      { title: 'India Consumer Electronics Market Size', link: 'https://www.imarcgroup.com/x', source: 'IMARC Group', snippet: 'India consumer electronics market size valued USD 95.30 Billion in 2026 and grow at a CAGR of 6.05% to reach USD 164.21 Billion by 2035.' },
      { title: 'Investment Opportunities', link: 'http://insecure.example/x', source: 'X', snippet: 'India market USD 300 Bn by 2026' },
    ] };
    const e = estimatesFrom(serp);
    expect(e.map((x) => x.source.publisher)).toEqual(['IMARC Group', 'Custom Market Insights']);
    expect(e[0].cagr?.text).toBe('6.05%');
    expect(e[0].figures.every((f) => e[0].source.snippet.includes(f.text))).toBe(true);
  });
});

describe('mdToHtml tables', () => {
  it('renders pipe tables and escapes cell HTML', () => {
    const html = mdToHtml('| Sock | Price |\n|---|---|\n| Cotton <b> | ₹200 |\n| Wool | ₹450 |\n\nAfter.');
    expect(html).toContain('<table><thead><tr><th scope="col">Sock</th><th scope="col">Price</th></tr></thead>');
    expect(html).toContain('<td>Cotton &lt;b&gt;</td><td>₹200</td>');
    expect(html).toContain('<p>After.</p>');
  });
});
