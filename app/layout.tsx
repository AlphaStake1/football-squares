import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Football Squares | Game Day',
  description:
    'Pick up to three squares, play four quarters of simulated football and challenge a friend. Earn XP in the skill arcade for free.',
  icons: { icon: '/play/mark.svg' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="font-sans">{children}</body>
    </html>
  );
}
