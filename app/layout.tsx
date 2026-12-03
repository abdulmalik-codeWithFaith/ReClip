import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ReClip — See it. Learn it. Recreate it.",
  description:
    "Paste a video you love. Learn how it was edited, or let AI recreate it with your own photos and clips.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
