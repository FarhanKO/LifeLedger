import type { Metadata, Viewport } from "next";
import { Hind_Siliguri, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta" });
// Plus Jakarta Sans has no Taka sign (৳); this Bengali font supplies it as a fallback.
const taka = Hind_Siliguri({ subsets: ["bengali"], weight: ["500", "600", "700"], variable: "--font-taka" });

export const metadata: Metadata = {
  title: "LifeLedger",
  description: "Your financial co-pilot for life in Bangladesh",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${jakarta.variable} ${taka.variable}`}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
