import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./Site.module.css";

export function SiteNav() {
  return (
    <nav className={`${styles.wrap} ${styles.nav}`} aria-label="Основна навигация">
      <Link href="/welcome" className={styles.brand}>CALLYOURHERO</Link>
      <div className={styles.navLinks}>
        <Link href="/welcome#plans">Цени</Link>
        <Link href="/welcome#faq">Въпроси</Link>
        <Link href="/unlock" className={`${styles.btn} ${styles.ghost}`} style={{ minHeight: 40, padding: "0 16px", fontSize: 14 }}>Имам код</Link>
      </div>
    </nav>
  );
}

export function SiteFooter() {
  return (
    <footer className={`${styles.wrap} ${styles.footer}`}>
      <span>© CallYourHero. Без реклама, без проследяване.</span>
      <span style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
        <Link href="/privacy">Поверителност</Link>
        <Link href="/terms">Условия</Link>
        <Link href="/imprint">Данни за фирмата</Link>
      </span>
    </footer>
  );
}

export function DocPage({ children }: { children: ReactNode }) {
  return (
    <div className={styles.page}>
      <SiteNav />
      <main className={`${styles.wrap} ${styles.doc}`}>{children}</main>
      <SiteFooter />
    </div>
  );
}

export { styles };
