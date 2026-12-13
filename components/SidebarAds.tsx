import Link from 'next/link';

export default function SidebarAds() {
  return (
    <aside
      aria-labelledby="board-tip"
      className="mt-10 flex flex-wrap items-center gap-6 rounded-2xl bg-[#0b1424] p-6 text-white sm:p-8"
    >
      <div className="min-w-0 flex-auto sm:basis-72">
        <h2 id="board-tip" className="mb-2 text-xl font-bold">Try a four-quarter challenge</h2>
        <p className="max-w-xl text-sm leading-6 text-slate-200">
          Choose up to three squares before the digits appear. If the home team leads
          24 to 17, look for the home column marked 4 and the away row marked 7.
          Their intersection wins that quarter.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-5 text-sm font-semibold">
        <a className="rounded-full bg-teal-300 px-5 py-3 text-slate-950 hover:bg-teal-200" href="/play/index.html">
          Play free
        </a>
        <Link href="/how-to-play" className="py-3 underline underline-offset-4">How to play</Link>
      </div>
    </aside>
  );
}
