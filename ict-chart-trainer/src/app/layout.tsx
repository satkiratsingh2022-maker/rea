import type { Metadata } from "next";
import "./globals.css";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "ICT Chart Trainer — Real Historical Trading Simulator",
  description:
    "Master Inner Circle Trader (ICT) concepts through half-chart practice, real historical market replay, automated scoring, and rule-based mentoring.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="font-sans bg-[#0a0d12] text-[#eef2f7] min-h-screen overflow-x-hidden">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
