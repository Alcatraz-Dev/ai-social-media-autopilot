import Link from "next/link";
import { BrandMark } from "@/components/brand";

/**
 * Public legal copy. Change these two values in one place and both pages follow.
 * The address must be a mailbox someone actually reads — Meta and TikTok both
 * treat an unreachable contact as a review failure.
 */
export const LEGAL_CONTACT_EMAIL = "privacy@schedulal.app";
export const LEGAL_SUPPORT_EMAIL = "support@schedulal.app";
export const LEGAL_LAST_UPDATED = "28 November 2026";

export function LegalPage({
  title,
  intro,
  children,
}: {
  title: string;
  intro: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-svh bg-background">
      <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 w-full max-w-3xl items-center justify-between px-5">
          <Link href="/" className="flex items-center gap-2.5" aria-label="SchedulAl home">
            <BrandMark size={24} />
            <span className="text-[13px] font-semibold tracking-[0.14em]">SchedulAl</span>
          </Link>
          <nav className="flex items-center gap-4 text-[12.5px] text-muted-foreground" aria-label="Legal">
            <Link href="/privacy" className="hover:text-foreground">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-foreground">
              Terms
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl px-5 pb-20 pt-12">
        <p className="label-caps">Legal</p>
        <h1 className="page-title mt-2">{title}</h1>
        <p className="mt-3 max-w-2xl text-[13.5px] leading-relaxed text-muted-foreground">{intro}</p>
        <p className="mt-4 text-[11.5px] text-muted-foreground">
          Last updated <span className="numeral">{LEGAL_LAST_UPDATED}</span>
        </p>

        <div className="mt-10 space-y-9 border-t border-border pt-10">{children}</div>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-3 px-5 py-8 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[11.5px] text-muted-foreground">
            Questions about these documents? Write to{" "}
            <a href={`mailto:${LEGAL_CONTACT_EMAIL}`} className="text-foreground underline underline-offset-2">
              {LEGAL_CONTACT_EMAIL}
            </a>
            .
          </p>
          <Link href="/" className="text-[11.5px] text-muted-foreground hover:text-foreground">
            Back to SchedulAl
          </Link>
        </div>
      </footer>
    </div>
  );
}

export function LegalSection({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-20">
      <h2 id={`${id}-title`} className="display text-[1.3rem]">
        {title}
      </h2>
      <div className="prose-editorial mt-2.5 space-y-3 text-[13.5px] leading-relaxed text-muted-foreground [&_a]:text-[var(--accent-ink)] [&_a]:underline [&_a]:underline-offset-2 [&_strong]:font-medium [&_strong]:text-foreground [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5 [&_table]:w-full [&_table]:text-[12.5px] [&_th]:border-b [&_th]:border-border [&_th]:py-2 [&_th]:pr-4 [&_th]:text-left [&_th]:font-medium [&_th]:text-foreground [&_td]:border-b [&_td]:border-border/60 [&_td]:py-2 [&_td]:pr-4 [&_td]:align-top">
        {children}
      </div>
    </section>
  );
}
