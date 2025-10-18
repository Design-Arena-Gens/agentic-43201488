import "./globals.css";
import { ReactNode } from "react";

export const metadata = {
  title: "Slack-like Nostr DM",
  description: "1:1 Slack clone using Nostr",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="h-dvh bg-white text-slate-900 antialiased">{children}</body>
    </html>
  );
}
