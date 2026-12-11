import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { ThemeProvider } from '@/components/ThemeProvider';
import { ProfileProvider } from '@/components/ProfileProvider';
import { ToastProvider } from '@/components/ui/Toast';
import './globals.css';

const geistSans = Geist({
  subsets: ['latin'],
  variable: '--font-geist-sans'
});

const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-geist-mono'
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
      className={`${geistSans.variable} ${geistMono.variable} dark`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen antialiased">
        <ThemeProvider>
          <ProfileProvider>
            <ToastProvider>{children}</ToastProvider>
          </ProfileProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
