import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#06090f] px-4 text-center text-slate-200">
      <div className="rounded-2xl border border-slate-800 bg-[#0c121e] p-8 max-w-md w-full">
        <div className="font-mono-num text-4xl font-bold text-emerald-400">404</div>
        <h1 className="mt-2 text-xl font-bold text-white">Page Not Found</h1>
        <p className="mt-2 text-xs text-slate-400">
          The trading view or analysis page you requested could not be found.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2 text-xs">
          <Link
            href="/"
            className="rounded-lg bg-emerald-500 px-4 py-2 font-bold text-slate-950 hover:bg-emerald-400"
          >
            Live Terminal
          </Link>
          <Link
            href="/option-chain"
            className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 font-semibold text-slate-200 hover:border-emerald-500/40"
          >
            Option Chain
          </Link>
        </div>
      </div>
    </main>
  );
}
