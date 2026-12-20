import type { Metadata } from "next";
import { DocPage, styles } from "@/components/site/SiteShell";

export const metadata: Metadata = { title: "Данни за фирмата · CallYourHero" };

export default function Imprint() {
  const name = process.env.NEXT_PUBLIC_COMPANY_NAME;
  const addr = process.env.NEXT_PUBLIC_COMPANY_ADDRESS;
  const mail = process.env.NEXT_PUBLIC_COMPANY_EMAIL;
  const filled = name && addr && mail;
  return (
    <DocPage>
      <h1>Данни за фирмата</h1>
      {filled ? (
        <ul>
          <li>Фирма: {name}</li>
          <li>Адрес: {addr}</li>
          <li>Имейл: {mail}</li>
        </ul>
      ) : (
        <p className={styles.todo}>
          Незапълнено: задайте NEXT_PUBLIC_COMPANY_NAME, NEXT_PUBLIC_COMPANY_ADDRESS и NEXT_PUBLIC_COMPANY_EMAIL във Vercel (юридическо име, адрес, ЕИК/ДДС номер, имейл за контакт). Тази страница е задължителна преди продажба.
        </p>
      )}
    </DocPage>
  );
}
