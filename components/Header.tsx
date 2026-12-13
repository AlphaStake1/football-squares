import Link from 'next/link';
import Image from 'next/image';
import { Providers } from '@/app/providers';
import { ThemeToggle } from './ui/theme-toggle';

export default function Header() {
  return (
    <header className="sticky top-0 z-50 bg-white text-[#002244] shadow-md dark:bg-[#002244] dark:text-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-3 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2 py-3 font-bold">
          <Image src="/play/mark.svg" alt="" width={32} height={32} priority />
          <span className="text-sm max-[359px]:sr-only sm:text-base">Football Squares</span>
        </Link>
        <nav
          className="order-last flex w-full justify-center gap-8 text-sm font-semibold md:order-none md:w-auto"
          aria-label="Football guides"
        >
          <Link href="/fantasy" className="py-3 hover:underline">Fantasy</Link>
          <Link href="/how-to-play" className="py-3 hover:underline">How to play</Link>
        </nav>
        <div className="flex items-center gap-2">
          <Providers><ThemeToggle /></Providers>
          <a
            href="/play/index.html"
            className="rounded-full bg-[#004953] px-3 py-2.5 text-sm font-semibold text-white hover:bg-[#002244] dark:bg-teal-300 dark:text-[#002244] dark:hover:bg-teal-200 sm:px-6"
          >
            Play free
          </a>
        </div>
      </div>
    </header>
  );
}
