import Link from "next/link";
import type { Metadata } from "next";
import BuyButton from "@/components/site/BuyButton";
import { SiteFooter, SiteNav, styles } from "@/components/site/SiteShell";
import { PLANS, formatEur } from "@/lib/plans";

export const metadata: Metadata = {
  title: "CallYourHero · Видео разговор с герой за твоето дете",
  description: "Безопасен видео разговор на живо с герой, който насърчава детето да слуша родителите си. Без реклама, без запис по подразбиране.",
  robots: { index: true, follow: true },
};

const FAQ: [string, string][] = [
  ["Безопасно ли е за дете?", "Родителят дава съгласие преди всеки разговор. Камерата е изключена по подразбиране, не записваме аудио и видео, а героят е ограничен от защитни правила и винаги насърчава детето да слуша мама и тате."],
  ["Колко трае разговорът?", "До 5 минути. Родителят задава лимит и виждането на разговорите е само в неговото табло."],
  ["Реален човек ли е героят?", "Не. Разговорът се води от изкуствен интелект. Казваме го ясно на родителя и героят не се представя за реален човек."],
  ["Какви данни пазите?", "Само име и възраст, ако родителят ги въведе, и то на неговото устройство. Нямаме реклама, пиксели и анализатори. Подробности в политиката за поверителност."],
  ["Как плащам?", "Плащането минава през Stripe. В момента платформата е в тестов режим, затова реални суми не се теглят."],
];

function Art() {
  return (
    <svg className={styles.art} viewBox="0 0 400 400" role="img" aria-label="Светеща неврон мрежа">
      <defs>
        <radialGradient id="g" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#2fa383" stopOpacity=".55" /><stop offset="1" stopColor="#2fa383" stopOpacity="0" /></radialGradient>
      </defs>
      <circle cx="200" cy="200" r="190" fill="url(#g)" />
      <g stroke="#2fa383" strokeWidth="2" opacity=".7" fill="none">
        <path d="M200 200 L90 110 M200 200 L310 100 M200 200 L330 240 M200 200 L250 340 M200 200 L110 300 M200 200 L60 220 M90 110 L60 220 M310 100 L330 240 M250 340 L110 300" />
      </g>
      {[[90,110],[310,100],[330,240],[250,340],[110,300],[60,220]].map(([x,y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="11" fill="#0d1117" stroke="#2fa383" strokeWidth="3" />)}
      <circle cx="200" cy="200" r="38" fill="#f4efe6" />
      <circle cx="200" cy="200" r="22" fill="#1f6f5c" />
    </svg>
  );
}

export default function Welcome() {
  return (
    <div className={styles.page}>
      <SiteNav />
      <main>
        <section className={`${styles.wrap} ${styles.hero}`}>
          <div>
            <p className={styles.eyebrow}>Видео разговор на живо</p>
            <h1 className={styles.h1}>Героят, който детето чака, вече се обажда.</h1>
            <p className={styles.lead}>
              Пет минути видео разговор с герой, който поздравява детето по име, играе приключение в града и го насърчава да слуша мама и тате. Безопасно, без реклама и без запис.
            </p>
            <div className={styles.cta}>
              <a href="#plans" className={styles.btn}>Избери пакет</a>
              <a href="#how" className={`${styles.btn} ${styles.ghost}`}>Как работи</a>
            </div>
            <p className={styles.note}>Тестов режим: плащането е с тестови карти, без реални суми.</p>
          </div>
          <Art />
        </section>

        <section id="how" className={styles.section}>
          <div className={styles.wrap}>
            <h2 className={styles.h2}>Три стъпки до обаждането</h2>
            <div className={styles.grid3}>
              <div className={styles.card}><span className={styles.num}>1</span><h3>Родителят дава съгласие</h3><p>Въвеждате името на детето по желание и избирате лимити. Камерата остава изключена.</p></div>
              <div className={styles.card}><span className={styles.num}>2</span><h3>Сканирате QR кода</h3><p>Един бутон и разговорът започва на телефон или таблет, без инсталиране.</p></div>
              <div className={styles.card}><span className={styles.num}>3</span><h3>Детето говори с героя</h3><p>Градски приключения, загадки и похвала. Разговорът свършва с поздрав и напомняне да послуша родителите.</p></div>
            </div>
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.wrap}>
            <h2 className={styles.h2}>Направено с мисъл за децата</h2>
            <div className={styles.grid3}>
              <div className={styles.card}><h3>Родителят контролира</h3><p>Съгласие преди разговор, дневни лимити, а родителското табло показва всяко обаждане.</p></div>
              <div className={styles.card}><h3>Без запис и реклама</h3><p>Не записваме глас или видео по подразбиране и не ползваме анализатори или пиксели.</p></div>
              <div className={styles.card}><h3>Ясно, че е изкуствен интелект</h3><p>Героят е с оригинален образ, не се представя за реален човек и спазва защитни правила за деца.</p></div>
            </div>
          </div>
        </section>

        <section id="plans" className={styles.section}>
          <div className={styles.wrap}>
            <h2 className={styles.h2}>Цени</h2>
            <p className={styles.sub}>Еднократно плащане, без абонамент. Цените са примерни и могат да се променят преди официалния старт.</p>
            <div className={styles.plans}>
              {PLANS.map((p) => (
                <div key={p.id} className={`${styles.card} ${styles.plan} ${p.featured ? styles.featured : ""}`}>
                  <h3>{p.name}</h3>
                  <span className={styles.price}>{formatEur(p.priceCents)}</span>
                  <p>{p.tagline}</p>
                  <ul>{p.points.map((x) => <li key={x}>{x}</li>)}</ul>
                  <BuyButton plan={p.id} label="Купи (тестов режим)" />
                </div>
              ))}
            </div>
            <p className={styles.note}>Плащането минава през Stripe. Приемаме условията и политиката за поверителност при покупка.</p>
          </div>
        </section>

        <section id="faq" className={styles.section}>
          <div className={`${styles.wrap} ${styles.faq}`}>
            <h2 className={styles.h2}>Често задавани въпроси</h2>
            {FAQ.map(([q, a]) => (
              <details key={q}><summary>{q}</summary><p>{a}</p></details>
            ))}
            <p className={styles.note}>Имаш код за достъп от семейството? <Link href="/unlock" style={{ color: "var(--brand-2)" }}>Влез тук</Link>.</p>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
