import Link from 'next/link';

const gamePath = '/play/index.html';

export default function Home() {
  return (
    <main className="flex h-screen supports-[height:100dvh]:h-[100dvh] flex-col bg-[#0b1424] text-white">
      <h1 className="sr-only">Football Squares</h1>
      <a href="#guides" className="sr-only focus:not-sr-only focus:p-3">
        Skip to game links
      </a>
      <iframe
        src={gamePath}
        title="Football Squares game and arcade"
        allow="clipboard-write"
        className="block min-h-0 w-full flex-1 border-0"
      />
      <nav
        id="guides"
        aria-label="Game links"
        className="flex shrink-0 flex-wrap justify-center gap-x-5 border-t border-white/10 px-2 text-xs text-slate-200"
      >
        <a className="py-3 underline underline-offset-4" href={gamePath}>Open game directly</a>
        <Link className="py-3 hover:underline" href="/how-to-play">How to play</Link>
        <Link className="py-3 hover:underline" href="/fantasy">Fantasy</Link>
      </nav>
    </main>
  );
}
