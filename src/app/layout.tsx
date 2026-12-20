import type { Metadata, Viewport } from "next";
import { Onest, Unbounded } from "next/font/google";
import "./globals.css";

const onest = Onest({ variable: "--font-onest", subsets: ["latin", "cyrillic"], weight: ["400", "500", "600"] });
const unbounded = Unbounded({ variable: "--font-unbounded", subsets: ["latin", "cyrillic"], weight: ["500", "700"] });

export const metadata: Metadata = {
  title: "NEURO-SPIDER · Видео разговор в реално време",
  description: "AI асистент за видео разговор в реално време от CALLYOURHERO.",
};

export const viewport: Viewport = { themeColor: "#0d1117", viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="bg" className={`${onest.variable} ${unbounded.variable}`}>
      <body>{children}</body>
    </html>
  );
}
