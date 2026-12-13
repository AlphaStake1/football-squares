import Link from 'next/link';

export default function Footer() {
  return (
    <footer className="bg-[#0b1424] px-6 py-8 text-sm text-slate-300">
      <nav className="mx-auto flex max-w-5xl flex-wrap items-center gap-6" aria-label="More game links">
        <Link className="font-bold text-white hover:underline" href="/">Football Squares</Link>
        <Link className="hover:underline" href="/how-to-play">Rules</Link>
        <Link className="hover:underline" href="/faq">FAQ</Link>
        <Link className="hover:underline" href="/fantasy">Fantasy guide</Link>
        <a className="font-bold text-[#c1fc55] hover:underline" href="/play/index.html">Play free →</a>
      </nav>
    </footer>
  );
}
