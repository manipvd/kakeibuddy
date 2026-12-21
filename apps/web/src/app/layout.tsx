import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import './globals.css';
import { Providers } from './providers';

export const metadata: Metadata = {
  title: { default: 'KakeiBuddy', template: '%s · KakeiBuddy' },
  description: 'One account for every KakeiBuddy product.',
};

const themeBootScript = `try {
  var stored = localStorage.getItem('kbuddy:theme');
  var dark = stored === 'dark' || (stored !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  if (dark) document.documentElement.classList.add('dark');
} catch (e) {}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-product="kakeibuddy" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
