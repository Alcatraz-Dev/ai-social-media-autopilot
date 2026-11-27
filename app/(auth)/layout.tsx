import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { BrandMark } from "@/components/brand";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-svh lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-border bg-sidebar p-10 lg:flex">
        <div className="paper-grid pointer-events-none absolute inset-0 opacity-70" aria-hidden />
        <div className="relative">
          <Link href="/" className="inline-flex items-center gap-2.5" aria-label="SchedulAl home">
            <BrandMark size={30} />
            <span className="text-[15px] font-semibold tracking-[0.14em]">SchedulAl</span>
          </Link>
        </div>

        <div className="relative max-w-md">
          <p className="label-caps mb-4">The intelligent social workspace</p>
          <h2 className="display text-[2.6rem] leading-[1.06]">
            Create with intent.
            <br />
            Publish with proof.
            <br />
            Reply with judgement.
          </h2>
          <p className="mt-5 max-w-sm text-[13.5px] leading-relaxed text-muted-foreground">
            Six networks, one queue, and an automation engine that asks before it speaks. Every
            result you see comes from a provider response, not a placeholder.
          </p>
        </div>

        <div className="relative grid grid-cols-2 gap-4 border-t border-border pt-6">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
              Platforms
            </p>
            <p className="mt-1 text-[13px]">Instagram · Facebook · TikTok · YouTube · LinkedIn · Threads</p>
          </div>
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
              Automation
            </p>
            <p className="mt-1 text-[13px]">Keyword, sentiment and category rules with approval gates.</p>
          </div>
        </div>
      </aside>

      <main className="flex flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between lg:hidden">
          <Link href="/" className="inline-flex items-center gap-2">
            <BrandMark size={26} />
            <span className="text-[13.5px] font-semibold tracking-[0.14em]">SchedulAl</span>
          </Link>
        </div>
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-[25rem]">{children}</div>
        </div>
        <div className="flex items-center justify-between text-[11.5px] text-muted-foreground">
          <Link href="/" className="inline-flex items-center gap-1.5 hover:text-foreground">
            <ArrowLeft className="size-3" /> Back to site
          </Link>
          <span>SchedulAl</span>
        </div>
      </main>
    </div>
  );
}
