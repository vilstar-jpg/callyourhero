import type { Metadata } from "next";
import Link from "next/link";
import { DocPage, styles } from "@/components/site/SiteShell";
import StoryViewer from "@/components/StoryViewer";

export const metadata: Metadata = { title: "История на NeuroSpider · CallYourHero", robots: { index: false, follow: false } };

export default function StoryPage() {
  return (
    <DocPage>
      <h1>История на NeuroSpider</h1>
      <p className={styles.sub} style={{ marginBottom: 20 }}>Глава 1. Историята расте с нови глави; връзката остава същата.</p>
      <StoryViewer />
      <p style={{ marginTop: 20 }}>
        <Link href="/start" style={{ color: "var(--brand-2)" }}>← Към избора на герой</Link>
      </p>
    </DocPage>
  );
}
