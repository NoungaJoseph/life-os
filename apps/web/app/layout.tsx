import type { Metadata } from 'next';
import './globals.css';
import { Nav } from './nav';

export const metadata: Metadata = {
  title: { default: 'MY LIFE OS — Your whole life, working together', template: '%s | MY LIFE OS' },
  description: 'Turn your vision into daily action with one calm system for goals, habits, money, focus, and personal growth.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Manrope:wght@500;600;700;800&display=swap" rel="stylesheet" />
      </head>
      <body><div className="shell"><Nav />{children}</div></body>
    </html>
  );
}
