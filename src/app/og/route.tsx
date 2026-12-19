import { ImageResponse } from 'next/og';

export const dynamic = 'force-dynamic';

export async function GET() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          background: 'linear-gradient(135deg, #06090f 0%, #0a1424 55%, #06211c 100%)',
          padding: 64,
          color: '#f8fafc',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 14,
              background: 'rgba(16,185,129,0.16)',
              border: '2px solid #10b981',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#34d399',
              fontSize: 30,
              fontWeight: 900,
            }}
          >
            A
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: 32, fontWeight: 800, letterSpacing: '-0.02em' }}>
              ArthaPulse
            </span>
            <span style={{ fontSize: 16, color: '#34d399', letterSpacing: '0.1em' }}>
              INDIA LIVE TRADING TERMINAL
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div style={{ fontSize: 58, fontWeight: 900, lineHeight: 1.08, maxWidth: 980 }}>
            Live Indian Market, Option Chain & Global Macro Intelligence
          </div>
          <div style={{ fontSize: 25, color: '#94a3b8', maxWidth: 940 }}>
            Real-time 1s SSE ticks · GIFT Nifty · FII/DII Flows · PCR, Max Pain & Greeks · Brent, USD/INR & US 10Y Correlations
          </div>
        </div>

        <div style={{ display: 'flex', gap: 18 }}>
          {['NIFTY 50 & BANK NIFTY', 'NSE OPTION CHAIN', '60D MACRO CORRELATIONS', 'CPR / ORB & RISK GUARD'].map(
            (pill) => (
              <div
                key={pill}
                style={{
                  background: 'rgba(15, 23, 42, 0.85)',
                  border: '1px solid rgba(52, 211, 153, 0.35)',
                  color: '#cbd5e1',
                  padding: '12px 20px',
                  borderRadius: 12,
                  fontSize: 16,
                  fontWeight: 700,
                }}
              >
                {pill}
              </div>
            )
          )}
        </div>
      </div>
    ),
    { width: 1200, height: 630 }
  );
}
