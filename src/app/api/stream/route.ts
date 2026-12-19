import { NextRequest } from 'next/server';
import { INDIA_BENCHMARKS, PULSE_MACRO_SYMBOLS } from '@/lib/config';
import { fetchLiveNews } from '@/lib/news';
import { getMarketStatus } from '@/lib/nse';
import { fetchFastQuotesBatch } from '@/lib/yahoo';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const rawSymbols = searchParams.get('symbols') || '';
  const customSymbols = rawSymbols
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .slice(0, 20)
    .map((symbol) => ({
      symbol,
      name: symbol,
      short: symbol.replace('.NS', '').replace('.BO', ''),
    }));

  const encoder = new TextEncoder();
  let closed = false;
  let lastSeenNewsKeys = new Set<string>();
  let newsTickCounter = 0;

  const stream = new ReadableStream({
    start(controller) {
      const send = (event: string, data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          closed = true;
        }
      };

      const pushTick = async () => {
        if (closed) return;
        const started = Date.now();
        try {
          const [indiaRes, macroRes, watchRes, nseRes] = await Promise.all([
            fetchFastQuotesBatch(INDIA_BENCHMARKS, false),
            fetchFastQuotesBatch(PULSE_MACRO_SYMBOLS, false),
            customSymbols.length > 0
              ? fetchFastQuotesBatch(customSymbols, false)
              : Promise.resolve({ quotes: [], anyStale: false }),
            getMarketStatus(false).catch(() => null),
          ]);

          send('tick', {
            fetchedAt: new Date().toISOString(),
            latencyMs: Date.now() - started,
            indiaBenchmarks: indiaRes.quotes,
            macroTicks: macroRes.quotes,
            watchlistQuotes: watchRes.quotes,
            nseStatus: nseRes?.data ?? null,
            feedHealth: {
              yahooStale: indiaRes.anyStale || macroRes.anyStale || watchRes.anyStale,
              nseStale: nseRes ? nseRes.isStale : true,
              nseAgeMs: nseRes?.ageMs ?? 0,
            },
          });
        } catch {
          send('heartbeat', { ts: Date.now() });
        }

        // Push live breaking news check every ~20s (and immediately on first connect)
        if (newsTickCounter % 20 === 0) {
          void fetchLiveNews()
            .then((res) => {
              if (closed) return;
              const freshItems =
                lastSeenNewsKeys.size === 0
                  ? res.articles.slice(0, 5)
                  : res.articles.filter((a) => !lastSeenNewsKeys.has(a.link)).slice(0, 5);

              if (lastSeenNewsKeys.size === 0) {
                for (const a of res.articles) lastSeenNewsKeys.add(a.link);
                send('news_init', { latest: res.articles.slice(0, 6), count: res.count });
              } else if (freshItems.length > 0) {
                for (const a of freshItems) lastSeenNewsKeys.add(a.link);
                send('news_breaking', { articles: freshItems });
              }
            })
            .catch(() => {});
        }
        newsTickCounter++;
      };

      void pushTick();
      const intervalId = setInterval(() => {
        void pushTick();
      }, 1000);

      const onAbort = () => {
        closed = true;
        clearInterval(intervalId);
        try {
          controller.close();
        } catch {
          // Already closed
        }
      };

      req.signal.addEventListener('abort', onAbort, { once: true });
    },
    cancel() {
      closed = true;
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
