import type { Metadata, Viewport } from 'next';
import { AppProvider } from '@/components/app-provider';
import { Footer, Header } from '@/components/shell';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Arc Randoms — ARC Raiders Randomizers', template: '%s | Arc Randoms' },
  description: 'Unofficial ARC Raiders paid kits, True Randomizer and custom randomizers.',
  robots: { index: true, follow: true },
};
export const viewport: Viewport = { themeColor: '#111413', width: 'device-width', initialScale: 1 };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <head>
        <link rel="stylesheet" href="/fonts/fonts.css" />
      </head>
      <body>
        <a href="#main-content" className="skip-link">
          Skip to content
        </a>
        <AppProvider>
          <Header />
          <main id="main-content">{children}</main>
          <Footer />
        </AppProvider>
      </body>
    </html>
  );
}
