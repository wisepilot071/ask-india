// The Ask India Research Index: curated Indian brand and category collections, each brand with a public results page.
import { slugify } from './shared';

export type Collection = { slug: string; title: string; category: string; blurb: string; keywords: string[] };

/** Every public research page uses these query settings, so a cached search can be reused. */
export const RESEARCH_QUERY = { region: 'All India', lang: 'English + Hinglish', source: 'Google' } as const;

export const COLLECTIONS: Collection[] = [
  { slug: 'airlines-in-india', title: 'Airlines flying in India', category: 'Travel', blurb: 'Domestic carriers and the international airlines Indians search for most.',
    keywords: ['air india', 'air india express', 'indigo', 'spicejet', 'akasa air', 'vistara', 'alliance air', 'star air', 'fly91', 'emirates', 'qatar airways', 'etihad', 'singapore airlines', 'lufthansa', 'british airways'] },
  { slug: 'travel-booking-apps', title: 'Travel booking apps', category: 'Travel', blurb: 'Flights, trains, buses and hotels.',
    keywords: ['makemytrip', 'goibibo', 'cleartrip', 'easemytrip', 'ixigo', 'yatra', 'irctc', 'redbus', 'abhibus', 'booking.com', 'agoda', 'oyo', 'airbnb'] },
  { slug: 'edtech-platforms', title: 'Edtech platforms', category: 'Education', blurb: 'Online learning, test prep and upskilling.',
    keywords: ["byju's", 'unacademy', 'physics wallah', 'vedantu', 'upgrad', 'simplilearn', 'great learning', 'testbook', 'adda247', 'coursera', 'udemy', 'scaler', 'newton school', 'khan academy'] },
  { slug: 'coaching-institutes', title: 'Coaching institutes', category: 'Education', blurb: 'JEE, NEET, UPSC, GATE and MBA entrance coaching.',
    keywords: ['allen career institute', 'aakash institute', 'fiitjee', 'resonance', 'vision ias', 'drishti ias', 'vajiram and ravi', 'next ias', 'made easy', 'ace academy', 'career launcher', 'time institute', 'ims learning'] },
  { slug: 'b-schools', title: 'Business schools', category: 'Education', blurb: 'The MBA colleges applicants research most.',
    keywords: ['iim ahmedabad', 'iim bangalore', 'iim calcutta', 'iim lucknow', 'iim kozhikode', 'iim indore', 'xlri', 'fms delhi', 'isb hyderabad', 'spjimr', 'mdi gurgaon', 'nmims', 'sibm pune', 'iift'] },
  { slug: 'job-portals', title: 'Job and internship portals', category: 'Jobs', blurb: 'Where Indian students and freshers look for work.',
    keywords: ['naukri', 'linkedin', 'indeed', 'foundit', 'internshala', 'apna', 'unstop', 'glassdoor', 'cutshort', 'instahyre', 'wellfound'] },
  { slug: 'quick-commerce-apps', title: 'Quick commerce apps', category: 'Commerce', blurb: '10-minute grocery and essentials delivery.',
    keywords: ['blinkit', 'zepto', 'swiggy instamart', 'bigbasket', 'flipkart minutes', 'jiomart', 'amazon fresh'] },
  { slug: 'fashion-ecommerce', title: 'Fashion shopping', category: 'Commerce', blurb: 'Marketplaces and fashion brands online.',
    keywords: ['myntra', 'ajio', 'meesho', 'flipkart', 'amazon', 'tata cliq', 'nykaa fashion', 'snitch', 'the souled store', 'bewakoof', 'h&m', 'zara', 'westside', 'max fashion'] },
  { slug: 'beauty-brands', title: 'Beauty and personal care brands', category: 'Beauty', blurb: 'D2C and heritage skincare and make-up brands.',
    keywords: ['mamaearth', 'nykaa', 'sugar cosmetics', 'the derma co', 'minimalist', 'plum goodness', 'wow skin science', 'mcaffeine', 'lakme', 'biotique', 'forest essentials', 'kama ayurveda', 'dot and key', 'foxtale'] },
  { slug: 'upi-payment-apps', title: 'UPI and payment apps', category: 'Finance', blurb: 'The apps India pays with.',
    keywords: ['phonepe', 'google pay', 'paytm', 'bhim upi', 'amazon pay', 'cred', 'mobikwik', 'navi', 'super.money'] },
  { slug: 'banks', title: 'Banks', category: 'Finance', blurb: 'Public, private and small finance banks.',
    keywords: ['sbi', 'hdfc bank', 'icici bank', 'axis bank', 'kotak mahindra bank', 'punjab national bank', 'bank of baroda', 'canara bank', 'union bank of india', 'idfc first bank', 'yes bank', 'indusind bank', 'au small finance bank', 'federal bank'] },
  { slug: 'stockbroking-apps', title: 'Stockbroking apps', category: 'Finance', blurb: 'Demat, trading and investing platforms.',
    keywords: ['zerodha', 'groww', 'upstox', 'angel one', 'dhan', '5paisa', 'icici direct', 'hdfc securities', 'kotak securities', 'paytm money', 'motilal oswal'] },
  { slug: 'mutual-fund-houses', title: 'Mutual fund houses', category: 'Finance', blurb: 'Asset management companies and popular funds.',
    keywords: ['sbi mutual fund', 'hdfc mutual fund', 'icici prudential mutual fund', 'nippon india mutual fund', 'axis mutual fund', 'kotak mutual fund', 'parag parikh flexi cap fund', 'quant mutual fund', 'mirae asset mutual fund', 'uti mutual fund'] },
  { slug: 'insurance-companies', title: 'Insurance companies', category: 'Finance', blurb: 'Life, health and general insurers, and aggregators.',
    keywords: ['lic', 'hdfc life', 'icici prudential life', 'sbi life', 'axis max life', 'tata aia', 'star health', 'care health insurance', 'niva bupa', 'policybazaar', 'acko', 'digit insurance', 'bajaj allianz'] },
  { slug: 'food-delivery', title: 'Food delivery and cloud kitchens', category: 'Food', blurb: 'Delivery apps and the kitchen brands behind them.',
    keywords: ['zomato', 'swiggy', 'eatsure', 'magicpin', 'faasos', 'behrouz biryani', 'ovenstory', 'box8'] },
  { slug: 'cafe-and-qsr-chains', title: 'Cafe and fast-food chains', category: 'Food', blurb: 'Coffee, chai and quick-service restaurants.',
    keywords: ['starbucks', 'third wave coffee', 'blue tokai', 'chaayos', 'chai point', 'cafe coffee day', "domino's", "mcdonald's", 'burger king', 'kfc', 'wow momo', "haldiram's"] },
  { slug: 'electric-two-wheelers', title: 'Electric two-wheelers', category: 'Auto', blurb: 'EV scooters and motorcycles sold in India.',
    keywords: ['ola electric', 'ather', 'tvs iqube', 'bajaj chetak', 'hero vida', 'revolt motors', 'okinawa scooters', 'simple energy', 'ampere electric', 'river indie'] },
  { slug: 'car-brands', title: 'Car brands', category: 'Auto', blurb: 'Passenger car makers in India.',
    keywords: ['maruti suzuki', 'tata motors', 'mahindra', 'hyundai', 'kia', 'toyota', 'honda cars', 'mg motor', 'skoda', 'volkswagen', 'renault', 'nissan', 'citroen', 'byd'] },
  { slug: 'smartphone-brands', title: 'Smartphone brands', category: 'Tech', blurb: 'Phones Indian buyers compare.',
    keywords: ['samsung', 'xiaomi', 'redmi', 'realme', 'vivo', 'oppo', 'oneplus', 'iqoo', 'poco', 'motorola', 'nothing phone', 'iphone', 'google pixel', 'lava', 'infinix'] },
  { slug: 'telecom-and-broadband', title: 'Telecom and broadband', category: 'Telecom', blurb: 'Mobile networks and home internet.',
    keywords: ['jio', 'airtel', 'vi', 'bsnl', 'jiofiber', 'airtel xstream fiber', 'act fibernet', 'hathway'] },
  { slug: 'ott-platforms', title: 'Streaming platforms', category: 'Media', blurb: 'OTT apps for films, series and sport.',
    keywords: ['jiohotstar', 'netflix', 'amazon prime video', 'sonyliv', 'zee5', 'mx player', 'aha', 'sun nxt', 'hoichoi'] },
];

export const CATEGORIES = [...new Set(COLLECTIONS.map((c) => c.category))];

export const brandSlug = (k: string) => slugify(k.replace(/&/g, ' and '));

/** All tracked keywords, de-duplicated, with the collections they belong to. */
export function allBrands() {
  const map = new Map<string, { keyword: string; slug: string; collections: string[] }>();
  for (const c of COLLECTIONS) for (const k of c.keywords) {
    const s = brandSlug(k);
    const cur = map.get(s) || { keyword: k, slug: s, collections: [] };
    cur.collections.push(c.slug);
    map.set(s, cur);
  }
  return [...map.values()];
}

export const findBrand = (slug: string) => allBrands().find((b) => b.slug === slug) || null;
export const findCollection = (slug: string) => COLLECTIONS.find((c) => c.slug === slug) || null;
