import Link from "next/link";
import { styles } from "@/components/site/SiteShell";

export const metadata = { title: "Благодарим · CallYourHero", robots: { index: false } };

export default function Success() {
  return (
    <main className={`${styles.page} ${styles.center}`}>
      <p className={styles.eyebrow}>Тестово плащане прието</p>
      <h1 className={styles.h1}>Благодарим!</h1>
      <p className={styles.lead}>Това е тестов режим: не е изтеглена реална сума. Когато плащането стане реално, тук ще получите код за достъп.</p>
      <Link href="/welcome" className={styles.btn}>Към началото</Link>
    </main>
  );
}
