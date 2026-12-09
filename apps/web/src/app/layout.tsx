import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'VYORA — Progress, in motion.',
  description: 'Multi-college CS & AI/ML internship roadmap, YouTube-style resource tracker, SM-2 DSA spaced repetition, and proof-of-work portfolio.',
  manifest: '/manifest.json'
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
