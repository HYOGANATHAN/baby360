"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";


/** Nombres à la française : 1 200, 5,85. */
const frNumber = (v: number) => v.toLocaleString("fr-FR", { maximumFractionDigits: 2 });

const AXIS = { stroke: "#4f5d63", fontSize: 12, tickLine: false, axisLine: false } as const;

type Series = { key: string; label: string; color: string; unit?: string };
type Row = Record<string, string | number | null>;

type TooltipProps = {
  active?: boolean;
  payload?: ReadonlyArray<{ dataKey?: unknown; value?: unknown }>;
  label?: unknown;
  series: Series[];
};

function ChartTooltip({ active, payload, label, series }: TooltipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-full border bg-white/80 px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-semibold">{String(label ?? "")}</p>
      {series.map((s) => {
        const item = payload.find((p) => p.dataKey === s.key);
        if (!item || item.value === null || item.value === undefined) return null;
        return (
          <p key={s.key} className="flex items-center gap-2">
            <span className="inline-block size-2.5 shrink-0 rounded-sm" style={{ background: s.color }} aria-hidden />
            {s.label} : <strong>{String(item.value).replace(".", ",")}{s.unit ? ` ${s.unit}` : ""}</strong>
          </p>
        );
      })}
    </div>
  );
}

function Legend({ series }: { series: Series[] }) {
  if (series.length < 2) return null;
  return (
    <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {series.map((s) => (
        <li key={s.key} className="flex items-center gap-1.5">
          <span className="inline-block size-2.5 shrink-0 rounded-sm" style={{ background: s.color }} aria-hidden />
          {s.label}
        </li>
      ))}
    </ul>
  );
}

/** Tableau équivalent, pour les lecteurs d'écran et la lecture précise. */
function DataTable({ rows, series, xLabel }: { rows: Row[]; series: Series[]; xLabel: string }) {
  return (
    <details className="mt-2 text-sm">
      <summary className="cursor-pointer text-xs font-semibold text-sage-strong">Voir les données en tableau</summary>
      <div className="mt-2 max-h-64 overflow-auto">
        <table className="w-full text-left text-xs tabular-nums">
          <thead>
            <tr className="border-b text-muted-foreground">
              <th className="py-1.5 pr-3 font-medium">{xLabel}</th>
              {series.map((s) => (
                <th key={s.key} className="py-1.5 pr-3 font-medium">
                  {s.label}
                  {s.unit ? ` (${s.unit})` : ""}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={String(r.label)} className="border-b last:border-0">
                <td className="py-1.5 pr-3">{r.label}</td>
                {series.map((s) => (
                  <td key={s.key} className="py-1.5 pr-3">
                    {r[s.key] === null ? "—" : String(r[s.key]).replace(".", ",")}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export function DailyBarChart({ rows, series, stacked = false }: { rows: Row[]; series: Series[]; stacked?: boolean }) {
  return (
    <figure>
      <Legend series={series} />
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 4, right: 4, bottom: 0, left: -8 }} barCategoryGap="22%">
            <CartesianGrid vertical={false} stroke="#ece7de" />
            <XAxis dataKey="label" {...AXIS} interval="preserveStartEnd" minTickGap={8} />
            <YAxis {...AXIS} allowDecimals={false} width={52} tickFormatter={frNumber} />
            <Tooltip cursor={{ fill: "rgba(38,50,56,0.05)" }} content={(props) => <ChartTooltip active={props.active} payload={props.payload} label={props.label} series={series} />} />
            {series.map((s, i) => (
              <Bar
                key={s.key}
                dataKey={s.key}
                stackId={stacked ? "a" : undefined}
                fill={s.color}
                stroke="#ffffff"
                strokeWidth={stacked ? 1 : 0}
                radius={!stacked || i === series.length - 1 ? [4, 4, 0, 0] : 0}
                maxBarSize={36}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <DataTable rows={rows} series={series} xLabel="Jour" />
    </figure>
  );
}

export function GrowthLineChart({ rows, series }: { rows: Row[]; series: Series }) {
  return (
    <figure>
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
            <CartesianGrid vertical={false} stroke="#ece7de" />
            <XAxis dataKey="label" {...AXIS} minTickGap={12} />
            <YAxis {...AXIS} width={52} domain={["auto", "auto"]} tickFormatter={frNumber} />
            <Tooltip content={(props) => <ChartTooltip active={props.active} payload={props.payload} label={props.label} series={[series]} />} />
            <Line
              type="monotone"
              dataKey={series.key}
              stroke={series.color}
              strokeWidth={2}
              dot={{ r: 4, fill: series.color, stroke: "#ffffff", strokeWidth: 2 }}
              activeDot={{ r: 6 }}
              connectNulls
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <DataTable rows={rows} series={[series]} xLabel="Date" />
    </figure>
  );
}
