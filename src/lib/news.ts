import { marketCache } from './cache';
import { NEWS_RSS_FEEDS } from './config';
import type { NewsArticle, NewsResponse } from './types';

const CATEGORY_RULES: [string, string[]][] = [
  ['RBI & Rates', ['rbi', 'repo', 'mpc', 'inflation', 'cpi', 'bond', 'yield', 'treasury', 'fed', 'fomc', 'rate cut', 'rate hike']],
  ['FII & Flows', ['fii', 'fpi', 'dii', 'foreign investor', 'outflow', 'inflow', 'mutual fund', 'sip']],
  ['Crude & Forex', ['crude', 'brent', 'oil', 'opec', 'rupee', 'inr', 'dollar', 'dxy', 'gold', 'silver']],
  ['Nifty & F&O', ['nifty', 'sensex', 'bank nifty', 'expiry', 'option', 'vix', 'gift nifty', 'futures', 'oi']],
  ['US & Global', ['wall street', 'nasdaq', 's&p', 'dow', 'trump', 'tariff', 'china', 'nikkei', 'europe']],
];

function decodeHtml(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block: string, tag: string): string {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const m = re.exec(block);
  return m ? decodeHtml(m[1]) : '';
}

function tagArticle(title: string, summary: string): string {
  const blob = `${title} ${summary}`.toLowerCase();
  for (const [cat, keywords] of CATEGORY_RULES) {
    if (keywords.some((kw) => blob.includes(kw))) return cat;
  }
  return 'Stocks & Market';
}

export async function fetchLiveNews(): Promise<NewsResponse> {
  const { value } = await marketCache.getOrFetch(
    'news:live',
    25,
    async () => {
    const batches = await Promise.all(
      NEWS_RSS_FEEDS.map(async (feed) => {
        try {
          const resp = await fetch(feed.url, {
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36',
              Accept: 'application/rss+xml, application/xml, text/xml, */*',
            },
            cache: 'no-store',
            signal: AbortSignal.timeout(10000),
          });
          if (!resp.ok) return [] as NewsArticle[];
          const xml = await resp.text();
          const items = xml.match(/<item[\s\S]*?<\/item>/gi) ?? [];
          const out: NewsArticle[] = [];
          for (const itemXml of items.slice(0, 14)) {
            const title = extractTag(itemXml, 'title');
            const link = extractTag(itemXml, 'link');
            const desc = extractTag(itemXml, 'description');
            const pub = extractTag(itemXml, 'pubDate');
            if (!title || !link) continue;
            const parsedMs = pub ? Date.parse(pub) : Date.now();
            const tsMs = Number.isNaN(parsedMs) ? Date.now() : parsedMs;
            out.push({
              title,
              link,
              summary: desc.length > 240 ? `${desc.slice(0, 240)}...` : desc,
              source: feed.source,
              category: tagArticle(title, desc),
              publishedAt: new Date(tsMs).toISOString(),
              timestamp: tsMs / 1000,
            });
          }
          return out;
        } catch {
          return [] as NewsArticle[];
        }
      })
    );

    const merged: NewsArticle[] = [];
    const seen = new Set<string>();
    for (const batch of batches) {
      for (const art of batch) {
        const key = art.title.toLowerCase().slice(0, 70);
        if (seen.has(key)) continue;
        seen.add(key);
        merged.push(art);
      }
    }
    merged.sort((a, b) => b.timestamp - a.timestamp);
    const sliced = merged.slice(0, 80);
    return {
      articles: sliced,
      count: sliced.length,
      sources: NEWS_RSS_FEEDS.map((f) => f.source),
      fetchedAt: new Date().toISOString(),
    };
  },
  { hardTtlSeconds: 300 }
  );

  return value;
}
