import type { Metadata } from 'next';
import { Inter, Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import { SpotlightProvider } from '@/components/SpotlightProvider';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter'
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
  variable: '--font-jakarta'
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-mono'
});

export const metadata: Metadata = {
  title: 'VYORA — Progress, in motion.',
  description:
    'Multi-college CS & AI/ML internship roadmap, YouTube-style resource tracker, SM-2 DSA spaced repetition, and proof-of-work portfolio.',
  manifest: '/manifest.json'
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('vyora-theme');if(t==='light'){document.documentElement.classList.add('light');document.documentElement.classList.remove('dark');}var c=localStorage.getItem('vyora-sidebar-collapsed');if(c==='true'){document.documentElement.style.setProperty('--sidebar-w','68px');}}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${plusJakarta.variable} ${jetbrainsMono.variable} dark`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen antialiased">
        <SpotlightProvider>{children}</SpotlightProvider>
      </body>
    </html>
  );
}
