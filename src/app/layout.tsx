import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource/marcellus/400.css";
import "@fontsource/mukta/400.css";
import "@fontsource/mukta/600.css";
import "@fontsource/mukta/700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sagar Setu Line — a train across the sea",
  description: "Walk round the train, open a coach, choose your berth and take a sample ticket.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
