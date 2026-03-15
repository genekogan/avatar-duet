import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Runway Live Avatar Duet',
  description: 'Two AI avatars converse with each other in real time',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
