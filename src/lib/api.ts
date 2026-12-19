import type {
  ChartResponse,
  MacroHubResponse,
  MtfResponse,
  NewsResponse,
  OptionChainResponse,
  OverviewResponse,
  ProIntelResponse,
  PulseResponse,
  ScreenerResponse,
  SearchResult,
} from './types';

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, cache: 'no-store' });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(text || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getPulse: (symbols: string[] = [], fresh = false) => {
    const params = new URLSearchParams();
    if (symbols.length > 0) params.set('symbols', symbols.join(','));
    if (fresh) params.set('fresh', '1');
    const qs = params.toString();
    return fetchJson<PulseResponse>(`/api/pulse${qs ? `?${qs}` : ''}`);
  },
  getOverview: (fresh = false) =>
    fetchJson<OverviewResponse>(`/api/overview${fresh ? '?fresh=1' : ''}`),
  getChart: (symbol: string, interval: string, range: string, fresh = false) =>
    fetchJson<ChartResponse>(
      `/api/chart?symbol=${encodeURIComponent(symbol)}&interval=${encodeURIComponent(interval)}&range=${encodeURIComponent(range)}${fresh ? '&fresh=1' : ''}`
    ),
  getMtf: (symbol: string) =>
    fetchJson<MtfResponse>(`/api/mtf?symbol=${encodeURIComponent(symbol)}`),
  searchSymbols: (q: string) =>
    fetchJson<{ query: string; results: SearchResult[]; presets: Record<string, string[]> }>(
      `/api/search?q=${encodeURIComponent(q)}`
    ),
  getMacro: (range = '6mo') =>
    fetchJson<MacroHubResponse>(`/api/macro?range=${encodeURIComponent(range)}`),
  getOptionChain: (symbol: string, expiry?: string, fresh = false) => {
    const params = new URLSearchParams({ symbol });
    if (expiry) params.set('expiry', expiry);
    if (fresh) params.set('fresh', '1');
    return fetchJson<OptionChainResponse>(`/api/option-chain?${params.toString()}`);
  },
  getScreener: () => fetchJson<ScreenerResponse>('/api/screener'),
  getProIntel: () => fetchJson<ProIntelResponse>('/api/pro-intel'),
  getNews: () => fetchJson<NewsResponse>('/api/news'),
  refreshAll: () => fetchJson<{ cleared: boolean }>('/api/refresh', { method: 'POST' }),
};
