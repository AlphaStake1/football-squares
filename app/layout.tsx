import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Football Squares | Game Day',
  description:
    'Play simulated football, build a locker, join a season and host an invite-only room. Free practice with no wagers.',
  icons: { icon: '/play/mark.svg' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="font-sans">{children}</body>
    </html>
  );
}
