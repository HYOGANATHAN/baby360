"use client";

import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { CurveRow, MeasureRow, Sex } from "@/lib/growth/curves";
import { formatDate } from "@/lib/time";

/** Teintes du carnet de santé : bleu pour un garçon, rose pour une fille. */
const TINTS: Record<Sex, { outer: string; inner: string; median: string }> = {
  male: { outer: "#e1ecf7", inner: "#bcd5ee", median: "#3f75ad" },
  female: { outer: "#f8e3eb", inner: "#efc3d4", median: "#b04f77" },
};
const INK = "#1f2a30";
const AXIS = { stroke: "#4f5d63", fontSize: 12, tickLine: false, axisLine: false } as const;

const fr = (v: number, digits = 2) => v.toLocaleString("fr-FR", { maximumFractionDigits: digits });

function ticks(xMin: number, xMax: number): number[] {
  const step = xMax <= 12 ? 1 : xMax <= 36 ? 3 : 6;
  const out: number[] = [];
  for (let t = Math.ceil(xMin / step) * step; t <= xMax; t += step) out.push(t);
  return out;
}

function monthsLabel(age: number): string {
  if (age < 0) return "Avant le terme";
  if (age === 0) return "Naissance";
  const months = Math.floor(age);
  const days = Math.round((age - months) * 30.4375);
  if (months === 0) return `${days} j`;
  return days ? `${months} mois ${days} j` : `${months} mois`;
}

type TooltipProps = { active?: boolean; payload?: ReadonlyArray<{ payload?: CurveRow }>; unit: string; name: string };

function CurveTooltip({ active, payload, unit, name }: TooltipProps) {
  const row = active ? payload?.[0]?.payload : undefined;
  if (!row) return null;
  return (
    <div className="rounded-2xl border bg-white/90 px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-semibold">{monthsLabel(row.age)}</p>
      {row.baby !== undefined && (
        <p>
          {name} : <strong>{fr(row.baby)} {unit}</strong>
        </p>
      )}
      {row.p50 !== undefined && (
        <p className="text-muted-foreground">
          Médiane OMS : {fr(row.p50)} {unit}
          {row.outer ? ` · 3e–97e : ${fr(row.outer[0])}–${fr(row.outer[1])}` : ""}
        </p>
      )}
    </div>
  );
}

/** Courbe façon carnet de santé : zones de référence OMS et mesures du bébé selon son âge. */
export function GrowthCurveChart({
  title,
  unit,
  name,
  sex,
  rows,
  measures,
  xMin,
  xMax,
}: {
  title: string;
  unit: string;
  name: string;
  sex: Sex | null;
  rows: CurveRow[];
  measures: MeasureRow[];
  xMin: number;
  xMax: number;
}) {
  const tint = sex ? TINTS[sex] : null;
  return (
    <figure aria-label={`${title} de ${name} selon l'âge`}>
      <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <li className="flex items-center gap-1.5">
          <span className="inline-block size-2.5 rounded-full" style={{ background: INK }} aria-hidden />
          {name}
        </li>
        {tint && (
          <>
            <li className="flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-4" style={{ borderTop: `2px dashed ${tint.median}` }} aria-hidden />
              Médiane OMS
            </li>
            <li className="flex items-center gap-1.5">
              <span className="inline-block size-2.5 rounded-sm" style={{ background: tint.inner }} aria-hidden />
              15e–85e percentile
            </li>
            <li className="flex items-center gap-1.5">
              <span className="inline-block size-2.5 rounded-sm" style={{ background: tint.outer }} aria-hidden />
              3e–97e percentile
            </li>
          </>
        )}
      </ul>
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 14, left: -8 }}>
            <CartesianGrid stroke="#ece7de" />
            <XAxis
              type="number"
              dataKey="age"
              domain={[xMin, xMax]}
              ticks={ticks(xMin, xMax)}
              {...AXIS}
              label={{ value: "Âge (mois)", position: "insideBottom", offset: -10, fontSize: 11, fill: "#4f5d63" }}
            />
            <YAxis {...AXIS} width={52} domain={["auto", "auto"]} tickFormatter={(v: number) => fr(v, 1)} />
            <Tooltip content={(props) => <CurveTooltip active={props.active} payload={props.payload} unit={unit} name={name} />} />
            {tint && (
              <>
                <Area dataKey="outer" stroke="none" fill={tint.outer} fillOpacity={1} isAnimationActive={false} activeDot={false} />
                <Area dataKey="inner" stroke="none" fill={tint.inner} fillOpacity={1} isAnimationActive={false} activeDot={false} />
                <Line dataKey="p50" stroke={tint.median} strokeWidth={1.5} strokeDasharray="5 4" dot={false} activeDot={false} isAnimationActive={false} />
              </>
            )}
            <Line
              dataKey="baby"
              stroke={INK}
              strokeWidth={2}
              dot={{ r: 4, fill: INK, stroke: "#ffffff", strokeWidth: 2 }}
              activeDot={{ r: 6 }}
              connectNulls
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="sr-only">
        {title} : {measures.length} mesure{measures.length > 1 ? "s" : ""}, détaillées dans le tableau.
      </figcaption>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-left text-xs tabular-nums">
          <caption className="sr-only">Mesures : {title.toLowerCase()}</caption>
          <thead>
            <tr className="border-b text-muted-foreground">
              <th className="py-1.5 pr-3 font-medium">Date</th>
              <th className="py-1.5 pr-3 font-medium">Âge</th>
              <th className="py-1.5 pr-3 font-medium">
                {title} ({unit})
              </th>
              {sex && <th className="py-1.5 font-medium">Repère OMS</th>}
            </tr>
          </thead>
          <tbody>
            {[...measures].reverse().map((m) => (
              <tr key={m.day + m.value} className="border-b last:border-0">
                <td className="py-1.5 pr-3">{formatDate(m.day)}</td>
                <td className="py-1.5 pr-3">{m.ageLabel}</td>
                <td className="py-1.5 pr-3 font-semibold">{fr(m.value)}</td>
                {sex && <td className="py-1.5">{m.percentile ?? "—"}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
