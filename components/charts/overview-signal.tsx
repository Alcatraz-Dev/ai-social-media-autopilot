"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  PolarAngleAxis,
  RadialBar,
  RadialBarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const TOOLTIP_STYLE = {
  background: "var(--popover)",
  border: "1px solid var(--border)",
  borderRadius: 10,
  fontSize: 11,
  padding: "6px 9px",
  color: "var(--popover-foreground)",
  boxShadow: "0 12px 32px -18px oklch(0 0 0 / 45%)",
} as const;

const AXIS_TICK = { fontSize: 10, fill: "var(--muted-foreground)" };

export interface DayPoint {
  label: string;
  value: number;
}

export interface Slice {
  key: string;
  label: string;
  value: number;
  color: string;
}

export interface PlatformRow {
  key: string;
  label: string;
  published: number;
  scheduled: number;
}

function CardShell({
  title,
  eyebrow,
  meta,
  children,
  className,
}: {
  title: string;
  eyebrow: string;
  meta?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`surface flex flex-col p-4 ${className ?? ""}`}>
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="label-caps">{eyebrow}</p>
          <h3 className="mt-1 text-[13.5px] font-medium tracking-[-0.01em]">{title}</h3>
        </div>
        {meta}
      </header>
      <div className="mt-3 flex-1">{children}</div>
    </section>
  );
}

export function PublishingRhythm({ data }: { data: DayPoint[] }) {
  const total = data.reduce((sum, point) => sum + point.value, 0);
  const peak = Math.max(...data.map((point) => point.value), 0);

  return (
    <CardShell
      eyebrow="Reach"
      title="Publishing rhythm"
      meta={
        <div className="text-right">
          <p className="numeral text-[18px] leading-none">{total}</p>
          <p className="mt-1 text-[10px] text-muted-foreground">last 14 days</p>
        </div>
      }
    >
      <div className="h-[172px] w-full" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 6, right: 4, bottom: 0, left: -22 }}>
            <defs>
              <linearGradient id="signal-area" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.32} />
                <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false} />
            <XAxis
              dataKey="label"
              tick={AXIS_TICK}
              axisLine={false}
              tickLine={false}
              interval="preserveStartEnd"
              minTickGap={18}
            />
            <YAxis
              allowDecimals={false}
              tick={AXIS_TICK}
              axisLine={false}
              tickLine={false}
              width={32}
              domain={[0, Math.max(peak, 1)]}
            />
            <Tooltip
              cursor={{ stroke: "var(--border)" }}
              contentStyle={TOOLTIP_STYLE}
              labelStyle={{ color: "var(--muted-foreground)", fontSize: 10 }}
              formatter={(value) => [`${value ?? 0} published`, ""]}
            />
            <Area
              type="monotone"
              dataKey="value"
              stroke="var(--chart-1)"
              strokeWidth={1.8}
              fill="url(#signal-area)"
              dot={false}
              activeDot={{ r: 3, strokeWidth: 0 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 flex items-center gap-1.5 text-[10.5px] text-muted-foreground">
        <span className="size-1.5 rounded-full bg-[var(--chart-1)]" aria-hidden />
        Provider-confirmed publications only — no estimated reach.
      </p>
    </CardShell>
  );
}

export function StatusDonut({ data, total }: { data: Slice[]; total: number }) {
  const visible = data.filter((slice) => slice.value > 0);

  return (
    <CardShell
      eyebrow="Pipeline"
      title="Post status"
      meta={<p className="numeral text-[18px] leading-none">{total}</p>}
    >
      <div className="flex items-center gap-3">
        <div className="relative h-[150px] w-[150px] shrink-0" aria-hidden>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={visible.length > 0 ? visible : [{ key: "empty", label: "Empty", value: 1, color: "var(--muted)" }]}
                dataKey="value"
                nameKey="label"
                innerRadius={48}
                outerRadius={68}
                paddingAngle={visible.length > 1 ? 3 : 0}
                cornerRadius={4}
                stroke="none"
                isAnimationActive={false}
              >
                {(visible.length > 0 ? visible : [{ key: "empty", color: "var(--muted)" }]).map((slice) => (
                  <Cell key={slice.key} fill={slice.color} />
                ))}
              </Pie>
              <Tooltip contentStyle={TOOLTIP_STYLE} />
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="numeral text-[20px] leading-none">{total}</span>
            <span className="mt-1 text-[9px] uppercase tracking-[0.14em] text-muted-foreground">posts</span>
          </div>
        </div>
        <ul className="min-w-0 flex-1 space-y-2">
          {data.map((slice) => (
            <li key={slice.key} className="flex items-center gap-2 text-[11.5px]">
              <span
                className="size-1.5 shrink-0 rounded-full"
                style={{ background: slice.color }}
                aria-hidden
              />
              <span className="min-w-0 flex-1 truncate text-muted-foreground">{slice.label}</span>
              <span className="numeral font-medium">{slice.value}</span>
            </li>
          ))}
        </ul>
      </div>
    </CardShell>
  );
}

export function PlatformBars({ data }: { data: PlatformRow[] }) {
  const rows = data.filter((row) => row.published + row.scheduled > 0);
  const total = rows.reduce((sum, row) => sum + row.published + row.scheduled, 0);

  return (
    <CardShell
      eyebrow="Channels"
      title="Where you publish"
      meta={<p className="text-[10px] text-muted-foreground">{rows.length} active</p>}
    >
      {rows.length === 0 ? (
        <div className="flex h-[150px] flex-col items-center justify-center text-center">
          <p className="text-[12px] font-medium">No deliveries yet</p>
          <p className="mt-1 max-w-[190px] text-[10.5px] leading-relaxed text-muted-foreground">
            Publish or schedule a post and the split by network appears here.
          </p>
        </div>
      ) : (
        <>
          <div className="h-[156px] w-full" aria-hidden>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={rows}
                layout="vertical"
                margin={{ top: 0, right: 8, bottom: 0, left: 0 }}
                barCategoryGap={10}
              >
                <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" horizontal={false} />
                <XAxis type="number" hide />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={70}
                  tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: "var(--muted)", opacity: 0.4 }}
                  contentStyle={TOOLTIP_STYLE}
                  formatter={(value, name) => [value ?? 0, name === "published" ? "Published" : "Scheduled"]}
                />
                <Bar dataKey="published" name="published" stackId="a" fill="var(--chart-1)" radius={[0, 0, 0, 0]} />
                <Bar dataKey="scheduled" name="scheduled" stackId="a" fill="var(--chart-3)" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 flex items-center justify-between gap-3 border-t border-border pt-2">
            <div className="flex items-center gap-3 text-[10px] text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-[var(--chart-1)]" aria-hidden /> Published
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-[var(--chart-3)]" aria-hidden /> Scheduled
              </span>
            </div>
            <span className="numeral text-[10px] text-muted-foreground">{total} total</span>
          </div>
        </>
      )}
    </CardShell>
  );
}

export function InboxPulse({
  sentiment,
  replyRate,
  replied,
  unanswered,
}: {
  sentiment: Slice[];
  replyRate: number;
  replied: number;
  unanswered: number;
}) {
  return (
    <CardShell
      eyebrow="Inbox"
      title="Conversation health"
      meta={
        <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--accent-ink)]">
          {replyRate}% answered
        </span>
      }
    >
      <div className="flex items-center gap-3">
        <div className="relative h-[140px] w-[128px] shrink-0" aria-hidden>
          <ResponsiveContainer width="100%" height="100%">
            <RadialBarChart
              data={sentiment.map((slice) => ({
                name: slice.label,
                value: slice.value,
                fill: slice.color,
              }))}
              innerRadius="32%"
              outerRadius="100%"
              startAngle={90}
              endAngle={-270}
              barSize={7}
            >
              <PolarAngleAxis type="number" domain={[0, Math.max(...sentiment.map((s) => s.value), 1)]} tick={false} />
              <RadialBar dataKey="value" background={{ fill: "var(--muted)" }} cornerRadius={4} />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
            </RadialBarChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="numeral text-[17px] leading-none">{replied}</span>
            <span className="mt-1 text-[9px] uppercase tracking-[0.12em] text-muted-foreground">replied</span>
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <ul className="space-y-1.5">
            {sentiment.map((slice) => (
              <li key={slice.key} className="flex items-center gap-2 text-[11px]">
                <span className="size-1.5 rounded-full" style={{ background: slice.color }} aria-hidden />
                <span className="min-w-0 flex-1 truncate text-muted-foreground">{slice.label}</span>
                <span className="numeral">{slice.value}</span>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex items-center justify-between gap-2 border-t border-border pt-2 text-[10.5px] text-muted-foreground">
            <span>Waiting on you</span>
            <span className="numeral font-medium text-foreground">{unanswered}</span>
          </div>
        </div>
      </div>
    </CardShell>
  );
}
