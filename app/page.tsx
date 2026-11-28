import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  Bookmark,
  CircleSlash,
  Clock3,
  Heart,
  Layers,
  MessageCircle,
  MessageSquare,
  MoreHorizontal,
  Send,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
} from "lucide-react";
import { BrandMark } from "@/components/brand";
import { PlatformIcon } from "@/components/platform-badge";
import { PLATFORM_LIST, capabilityLabel, type CapabilityState } from "@/lib/platforms";

const CAPABILITIES = [
  {
    number: "01",
    title: "Compose once, preview precisely",
    body: "A single caption adapts to six real constraint sets — character limits, hashtag caps, media rules — with a live preview for each network.",
    icon: Layers,
  },
  {
    number: "02",
    title: "AI that uses your facts",
    body: "Captions, rewrites, translations and replies run on your brand voice and your verified business facts. It never invents a price, a stock level or a policy.",
    icon: Sparkles,
  },
  {
    number: "03",
    title: "Publish on a real queue",
    body: "Scheduled work is handed to background jobs, claimed atomically, and retried without ever publishing the same post twice.",
    icon: Clock3,
  },
  {
    number: "04",
    title: "One inbox, with sentiment",
    body: "Comments across every connected account in a single stream, classified by intent and language, filterable down to the unanswered question.",
    icon: MessageSquare,
  },
  {
    number: "05",
    title: "Automation with a brake",
    body: "Keyword, sentiment and category rules can like or reply — always gated by capability checks, rate limits, cooldowns and an approval mode you choose.",
    icon: Heart,
  },
  {
    number: "06",
    title: "Evidence, not decoration",
    body: "Publishing results come from provider responses. Where a network exposes no metric, SOCIALIQ says so instead of drawing a chart.",
    icon: ShieldCheck,
  },
];

function CapabilityGlyph({ state }: { state: CapabilityState }) {
  if (state === "supported") return <BadgeCheck className="size-3.5 text-[var(--success-ink)]" aria-hidden />;
  if (state === "requires-approval") return <TriangleAlert className="size-3.5 text-[var(--warn-ink)]" aria-hidden />;
  return <CircleSlash className="size-3.5 text-muted-foreground" aria-hidden />;
}

export default function LandingPage() {
  return (
    <div className="min-h-svh bg-background">
      <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between px-5">
          <Link href="/" className="flex items-center gap-2.5" aria-label="SchedulAl home">
            <BrandMark size={28} />
            <span className="text-[14px] font-semibold tracking-[0.14em]">SchedulAl</span>
          </Link>
          <nav className="hidden items-center gap-6 md:flex" aria-label="Main">
            <a href="#capabilities" className="text-[12.5px] text-muted-foreground hover:text-foreground">
              Capabilities
            </a>
            <a href="#platforms" className="text-[12.5px] text-muted-foreground hover:text-foreground">
              Platforms
            </a>
            <a href="#workflow" className="text-[12.5px] text-muted-foreground hover:text-foreground">
              Workflow
            </a>
          </nav>
          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="rounded-lg px-2.5 py-1.5 text-[12.5px] font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-[12.5px] font-medium text-primary-foreground transition-opacity hover:opacity-90"
            >
              Start free <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="relative overflow-hidden border-b border-border">
          <div className="paper-grid pointer-events-none absolute inset-0 opacity-60" aria-hidden />
          <div className="relative mx-auto w-full max-w-6xl px-5 pb-14 pt-16 sm:pt-24">
            <div className="mx-auto max-w-3xl text-center">
              <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                <span className="size-1.5 rounded-full bg-[var(--accent-ink)]" aria-hidden />
                AI social operations
              </p>
              <h1 className="display text-[clamp(2.6rem,6vw,4.4rem)]">
                The workspace that knows
                <br />
                what it <span className="italic text-[var(--accent-ink)]">actually</span> published.
              </h1>
              <p className="mx-auto mt-5 max-w-xl text-[14.5px] leading-relaxed text-muted-foreground">
                SchedulAl composes, previews, schedules and answers across Instagram, Facebook,
                TikTok, YouTube, LinkedIn and Threads — with an automation engine that verifies
                every action against the network instead of assuming it worked.
              </p>
              <div className="mt-7 flex flex-col items-center justify-center gap-2.5 sm:flex-row">
                <Link
                  href="/register"
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-primary px-5 text-[13.5px] font-medium text-primary-foreground transition-opacity hover:opacity-90 sm:w-auto"
                >
                  Create your workspace <ArrowRight className="size-4" aria-hidden />
                </Link>
                <a
                  href="#platforms"
                  className="inline-flex h-10 w-full items-center justify-center rounded-lg border border-border px-5 text-[13.5px] font-medium transition-colors hover:bg-muted sm:w-auto"
                >
                  See platform support
                </a>
              </div>
              <p className="mt-4 text-[11.5px] text-muted-foreground">
                Free plan architecture · No credit card required to explore the workspace
              </p>
            </div>

            {/* Product surface */}
            <div className="mx-auto mt-14 max-w-5xl">
              <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
                <div className="flex items-center gap-2 border-b border-border px-4 py-2.5">
                  <div className="flex gap-1.5" aria-hidden>
                    <span className="size-2 rounded-full bg-border" />
                    <span className="size-2 rounded-full bg-border" />
                    <span className="size-2 rounded-full bg-border" />
                  </div>
                  <p className="ml-2 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                    Publisher · Instagram
                  </p>
                  <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-[var(--success-soft)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--success-ink)]">
                    <span className="size-1.5 rounded-full bg-current" aria-hidden /> Simulated preview
                  </span>
                </div>

                <div className="grid gap-0 md:grid-cols-[1.1fr_1fr]">
                  <div className="border-b border-border p-5 md:border-b-0 md:border-r">
                    <p className="label-caps mb-2">Caption</p>
                    <p className="text-[13.5px] leading-relaxed text-foreground/90">
                      The studio ran on one idea for a year: make the first ten seconds earn the
                      next ten. Here is what changed when we finally measured it.
                    </p>
                    <p className="mt-2 text-[12.5px] text-[var(--accent-ink)]">
                      #creativeprocess #studionotes #buildinpublic
                    </p>
                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {PLATFORM_LIST.slice(0, 4).map((platform) => (
                        <span
                          key={platform.key}
                          className="inline-flex items-center gap-1.5 rounded-md border border-border px-2 py-1"
                        >
                          <PlatformIcon platform={platform.key} size={16} />
                          <span className="text-[11px] font-medium">{platform.label}</span>
                        </span>
                      ))}
                    </div>
                    <div className="mt-5 rounded-lg border border-border bg-muted/40 p-3">
                      <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                        <Sparkles className="size-3 text-[var(--accent-ink)]" aria-hidden />
                        Brand voice applied
                      </p>
                      <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
                        Specific, low-adjective, no invented numbers. Facts come only from your
                        saved business knowledge.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-center bg-muted/30 p-5">
                    <div className="w-full max-w-[248px] overflow-hidden rounded-lg bg-card ring-1 ring-foreground/10">
                      <div className="flex items-center gap-2 px-2.5 py-2">
                        <span
                          className="flex size-6 shrink-0 items-center justify-center rounded-full bg-foreground text-[9.5px] font-semibold text-background"
                          aria-hidden
                        >
                          S
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[11.5px] font-semibold leading-tight">your.studio</p>
                          <p className="truncate text-[9px] leading-tight text-muted-foreground">
                            Sponsored · Original audio
                          </p>
                        </div>
                        <MoreHorizontal className="ml-auto size-4 shrink-0 text-muted-foreground" aria-hidden />
                      </div>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src="/demo/studio-post.jpg"
                        alt="A studio desk in afternoon light, an edit timeline open on the monitor"
                        className="aspect-square w-full object-cover"
                      />
                      <div className="flex items-center gap-3.5 px-2.5 pb-1.5 pt-2 text-foreground" aria-hidden>
                        <Heart className="size-4" />
                        <MessageCircle className="size-4" />
                        <Send className="size-4" />
                        <Bookmark className="ml-auto size-4" />
                      </div>
                      <p className="px-2.5 pb-3 text-[10.5px] leading-relaxed">
                        <span className="font-semibold">your.studio</span> The studio ran on one idea
                        for a year: make the first ten seconds earn the next ten. Here is what changed
                        when we finally measured it.{" "}
                        <span className="text-muted-foreground">more</span>
                      </p>
                      <p className="border-t border-border px-2.5 py-2 text-[10px] text-muted-foreground">
                        Add a comment…
                      </p>
                    </div>
                  </div>
                </div>
              </div>
              <p className="mt-2 text-center text-[11px] text-muted-foreground">
                Previews are local simulations. Networks render their own feeds.
              </p>
            </div>
          </div>
        </section>

        {/* Capabilities */}
        <section id="capabilities" className="border-b border-border">
          <div className="mx-auto w-full max-w-6xl px-5 py-16">
            <div className="max-w-xl">
              <p className="label-caps mb-2">Capabilities</p>
              <h2 className="display text-[clamp(1.9rem,3.4vw,2.6rem)]">
                Built for the parts that usually go wrong.
              </h2>
              <p className="mt-3 text-[13.5px] leading-relaxed text-muted-foreground">
                Scheduling is easy. Knowing whether the network accepted your post, whether a reply
                was sent, and whether your automation overstepped — that is the work.
              </p>
            </div>

            <div className="mt-10 grid gap-px overflow-hidden rounded-xl bg-border sm:grid-cols-2 lg:grid-cols-3">
              {CAPABILITIES.map((capability) => (
                <div key={capability.number} className="bg-card p-6">
                  <div className="mb-4 flex items-center justify-between">
                    <span className="text-[11px] font-semibold tracking-[0.14em] text-muted-foreground">
                      {capability.number}
                    </span>
                    <capability.icon className="size-4 text-[var(--accent-ink)]" aria-hidden />
                  </div>
                  <h3 className="text-[15px] font-medium leading-snug">{capability.title}</h3>
                  <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">
                    {capability.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Platform matrix */}
        <section id="platforms" className="border-b border-border">
          <div className="mx-auto w-full max-w-6xl px-5 py-16">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-xl">
                <p className="label-caps mb-2">Platform support</p>
                <h2 className="display text-[clamp(1.9rem,3.4vw,2.6rem)]">Stated plainly.</h2>
                <p className="mt-3 text-[13.5px] leading-relaxed text-muted-foreground">
                  Network APIs are gated by app review, account type and quota. We mark what is
                  supported today, what needs provider approval, and what does not exist — so a
                  button never lies to you.
                </p>
              </div>
              <p className="text-[11.5px] text-muted-foreground">X / Twitter is intentionally excluded.</p>
            </div>

            <div className="mt-8 overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-border">
                    <th className="py-2.5 pr-4 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                      Network
                    </th>
                    {["Publish", "Read comments", "Reply", "Like"].map((column) => (
                      <th
                        key={column}
                        className="px-3 py-2.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground"
                      >
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {PLATFORM_LIST.map((platform) => (
                    <tr key={platform.key} className="border-b border-border/70">
                      <td className="py-3 pr-4">
                        <PlatformIcon platform={platform.key} size={26} className="mb-1.5" />
                        <p className="text-[12.5px] font-medium">{platform.label}</p>
                        <p className="text-[10.5px] uppercase tracking-wide text-muted-foreground">
                          {platform.organization}
                        </p>
                      </td>
                      {(
                        [
                          platform.capabilities.publish,
                          platform.capabilities.readComments,
                          platform.capabilities.reply,
                          platform.capabilities.like,
                        ] as CapabilityState[]
                      ).map((state, index) => (
                        <td key={index} className="px-3 py-3 align-middle">
                          <span className="inline-flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
                            <CapabilityGlyph state={state} />
                            {capabilityLabel(state)}
                          </span>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Workflow */}
        <section id="workflow" className="border-b border-border">
          <div className="mx-auto grid w-full max-w-6xl gap-10 px-5 py-16 lg:grid-cols-[0.9fr_1.3fr]">
            <div>
              <p className="label-caps mb-2">Workflow</p>
              <h2 className="display text-[clamp(1.9rem,3.4vw,2.6rem)]">
                From idea to evidence in four moves.
              </h2>
              <p className="mt-3 max-w-sm text-[13.5px] leading-relaxed text-muted-foreground">
                Nothing is published optimistically. The queue, the provider and the audit log all
                have to agree before an item is marked done.
              </p>
            </div>
            <ol className="space-y-0">
              {[
                {
                  title: "Connect a channel",
                  body: "OAuth through Composio. The connection's real capabilities decide which actions the interface offers.",
                },
                {
                  title: "Compose and preview",
                  body: "Per-network captions, media validation and a preview of the exact constraints that network enforces.",
                },
                {
                  title: "Schedule or publish",
                  body: "The queue is claimed atomically by a background job. Failures are recorded with the provider's own message.",
                },
                {
                  title: "Answer and automate",
                  body: "Rules classify comments, like where the network allows it, and draft replies that wait for your approval by default.",
                },
              ].map((step, index) => (
                <li key={step.title} className="flex gap-4 border-t border-border py-5 first:border-t-0">
                  <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border border-border text-[11px] font-semibold text-muted-foreground numeral">
                    {index + 1}
                  </span>
                  <div>
                    <p className="text-[14px] font-medium">{step.title}</p>
                    <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* CTA */}
        <section className="border-b border-border">
          <div className="mx-auto w-full max-w-6xl px-5 py-16">
            <div className="relative overflow-hidden rounded-2xl bg-foreground px-6 py-12 text-background sm:px-12">
              <div className="pointer-events-none absolute -right-16 -top-16 size-64 rounded-full border border-background/10" aria-hidden />
              <div className="pointer-events-none absolute -bottom-24 right-24 size-72 rounded-full border border-background/10" aria-hidden />
              <div className="relative max-w-xl">
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-background/60">
                  Start with an empty, honest workspace
                </p>
                <h2 className="display mt-3 text-[clamp(1.9rem,3.6vw,2.8rem)]">
                  Your first post should be one you trust.
                </h2>
                <p className="mt-3 text-[13.5px] leading-relaxed text-background/70">
                  Create an account, connect a channel when you are ready, and see exactly what the
                  provider reports back. No seeded followers, no invented reach.
                </p>
                <Link
                  href="/register"
                  className="mt-6 inline-flex h-10 items-center gap-2 rounded-lg bg-background px-5 text-[13.5px] font-medium text-foreground transition-opacity hover:opacity-90"
                >
                  Create your workspace <ArrowRight className="size-4" aria-hidden />
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-5 py-8 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <BrandMark size={24} />
          <span className="text-[12px] font-semibold tracking-[0.14em]">SchedulAl</span>
        </div>
        <p className="text-[11.5px] text-muted-foreground">
          Previews are simulated. Metrics are provider-reported or absent — never invented.
        </p>
        <div className="flex gap-4 text-[11.5px] text-muted-foreground">
          <Link href="/privacy" className="hover:text-foreground">
            Privacy
          </Link>
          <Link href="/terms" className="hover:text-foreground">
            Terms
          </Link>
          <Link href="/login" className="hover:text-foreground">
            Sign in
          </Link>
          <Link href="/register" className="hover:text-foreground">
            Register
          </Link>
        </div>
      </footer>
    </div>
  );
}
