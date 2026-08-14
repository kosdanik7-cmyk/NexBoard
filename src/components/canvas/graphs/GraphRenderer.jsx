import React from "react";
import {
  BarChart, Bar, LineChart, Line, AreaChart, Area, ComposedChart,
  PieChart, Pie, Cell, ScatterChart, Scatter, ZAxis,
  RadarChart, Radar, PolarGrid, PolarAngleAxis,
  FunnelChart, Funnel, LabelList, RadialBarChart, RadialBar,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from "recharts";
import { formatNumber } from "./graphSpec";

const axisStyle = { fontSize: 10, fill: "#94a3b8" };
const tooltipStyle = { fontSize: 11, borderRadius: 10, border: "1px solid #e2e8f0", boxShadow: "0 4px 12px rgba(0,0,0,0.08)" };
const gridStroke = "#f1f5f9";

// Renders any registered graph type from {type, data, series, options}
export default function GraphRenderer({ type, data = [], series = [], options = {} }) {
  const o = /** @type {any} */ (options);
  const fmt = (v) => formatNumber(v, o.numberFormat);
  // Keep axis labels readable at small sizes: truncate long labels, skip crowding
  const trunc = (v) => { const s = String(v ?? ""); return s.length > 12 ? s.slice(0, 11) + "…" : s; };
  const anim = o.animated !== false;
  const legend = o.showLegend !== false && series.length > 0;
  const legendProps = /** @type {any} */ ({ wrapperStyle: { fontSize: 10 }, verticalAlign: o.legendPos === "top" ? "top" : "bottom" });
  const grid = o.showGrid !== false;
  const labels = !!o.showLabels;
  const margin = { top: 8, right: 12, left: -14, bottom: 0 };

  if (!data.length || !series.length) {
    return <div className="w-full h-full flex items-center justify-center text-xs text-gray-300">No data</div>;
  }

  // ── Percent-normalized transforms ──
  const to100 = () => data.map(d => {
    const total = series.reduce((s, sr) => s + (Number(d[sr.key]) || 0), 0) || 1;
    const n = { label: d.label };
    series.forEach(sr => { n[sr.key] = Math.round(((Number(d[sr.key]) || 0) / total) * 1000) / 10; });
    return n;
  });

  const common = (Chart, children, chartData = data, extra = {}) => (
    <ResponsiveContainer width="100%" height="100%">
      <Chart data={chartData} margin={margin} {...extra}>
        {grid && <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />}
        <XAxis dataKey="label" tick={axisStyle} axisLine={false} tickLine={false} tickFormatter={trunc} minTickGap={10} interval="preserveStartEnd" />
        <YAxis tick={axisStyle} axisLine={false} tickLine={false} tickFormatter={fmt} />
        <Tooltip contentStyle={tooltipStyle} formatter={(v, n) => [fmt(v), n]} />
        {legend && <Legend {...legendProps} />}
        {children}
      </Chart>
    </ResponsiveContainer>
  );

  const barLabel = /** @type {any} */ (labels ? { position: "top", fontSize: 9, fill: "#64748b", formatter: fmt } : false);

  // ── Bar family ──
  if (type === "bar" || type === "groupedBar")
    return common(BarChart, series.map(s => <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color} radius={[4, 4, 0, 0]} isAnimationActive={anim} label={barLabel} />));
  if (type === "stackedBar")
    return common(BarChart, series.map(s => <Bar key={s.key} stackId="a" dataKey={s.key} name={s.name} fill={s.color} isAnimationActive={anim} />));
  if (type === "stackedBar100")
    return common(BarChart, series.map(s => <Bar key={s.key} stackId="a" dataKey={s.key} name={s.name} fill={s.color} isAnimationActive={anim} />), to100());
  if (type === "hbar") {
    return (
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 8, right: 20, left: 10, bottom: 0 }}>
          {grid && <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />}
          <XAxis type="number" tick={axisStyle} axisLine={false} tickLine={false} tickFormatter={fmt} />
          <YAxis type="category" dataKey="label" tick={axisStyle} axisLine={false} tickLine={false} width={80} tickFormatter={trunc} />
          <Tooltip contentStyle={tooltipStyle} formatter={(v, n) => [fmt(v), n]} />
          {legend && <Legend {...legendProps} />}
          {series.map(s => <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color} radius={[0, 4, 4, 0]} isAnimationActive={anim} label={labels ? { position: "right", fontSize: 9, fill: "#64748b", formatter: fmt } : false} />)}
        </BarChart>
      </ResponsiveContainer>
    );
  }
  if (type === "lollipop")
    return common(ComposedChart, series.map(s => (
      <React.Fragment key={s.key}>
        <Bar dataKey={s.key} name={s.name} fill={s.color} barSize={3} isAnimationActive={anim} legendType="none" />
        <Line dataKey={s.key} name={s.name} stroke="transparent" dot={{ r: 6, fill: s.color }} isAnimationActive={anim} />
      </React.Fragment>
    )));
  if (type === "combo")
    return common(ComposedChart, series.map((s, i) => i === 0
      ? <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color} radius={[4, 4, 0, 0]} isAnimationActive={anim} />
      : <Line key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2.5} dot={{ r: 3, fill: s.color }} isAnimationActive={anim} />));
  if (type === "waterfall") {
    let cum = 0;
    const wf = data.map(d => {
      const v = Number(d[series[0].key]) || 0;
      const row = { label: d.label, base: v >= 0 ? cum : cum + v, val: Math.abs(v), pos: v >= 0 };
      cum += v;
      return row;
    });
    return common(BarChart, [
      <Bar key="b" stackId="w" dataKey="base" fill="transparent" isAnimationActive={false} legendType="none" tooltipType="none" />,
      <Bar key="v" stackId="w" dataKey="val" name={series[0].name} isAnimationActive={anim} radius={[3, 3, 0, 0]}>
        {wf.map((r, i) => <Cell key={i} fill={r.pos ? series[0].color : "#ef4444"} />)}
      </Bar>,
    ], wf);
  }

  // ── Line / area family ──
  const lineType = type === "spline" ? "monotone" : type === "step" ? "stepAfter" : "linear";
  if (type === "line" || type === "spline" || type === "step")
    return common(LineChart, series.map(s => <Line key={s.key} type={lineType} dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2.5} dot={{ r: 3, fill: s.color }} activeDot={{ r: 5 }} isAnimationActive={anim} label={labels ? { position: "top", fontSize: 9, fill: "#64748b", formatter: fmt } : false} />));
  if (type === "area" || type === "stackedArea" || type === "area100") {
    const stacked = type !== "area";
    const chartData = type === "area100" ? to100() : data;
    return (
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={margin}>
          <defs>
            {series.map(s => (
              <linearGradient key={s.key} id={`gr-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={s.color} stopOpacity={stacked ? 0.55 : 0.3} />
                <stop offset="95%" stopColor={s.color} stopOpacity={stacked ? 0.25 : 0.02} />
              </linearGradient>
            ))}
          </defs>
          {grid && <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />}
          <XAxis dataKey="label" tick={axisStyle} axisLine={false} tickLine={false} tickFormatter={trunc} minTickGap={10} interval="preserveStartEnd" />
          <YAxis tick={axisStyle} axisLine={false} tickLine={false} tickFormatter={fmt} />
          <Tooltip contentStyle={tooltipStyle} formatter={(v, n) => [fmt(v), n]} />
          {legend && <Legend {...legendProps} />}
          {series.map(s => <Area key={s.key} type="monotone" stackId={stacked ? "a" : undefined} dataKey={s.key} name={s.name} stroke={s.color} fill={`url(#gr-${s.key})`} strokeWidth={2.5} isAnimationActive={anim} />)}
        </AreaChart>
      </ResponsiveContainer>
    );
  }

  // ── Pie family ──
  if (type === "pie" || type === "doughnut" || type === "semiDoughnut") {
    const colors = series.map(s => s.color);
    const pieData = data.map((d, i) => ({ name: d.label, value: Number(d[series[0].key]) || 0, color: colors[i % colors.length] || "#7c3aed" }));
    const RADIAN = Math.PI / 180;
    const renderLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, percent }) => {
      if (percent < 0.04) return null;
      const r = innerRadius + (outerRadius - innerRadius) * 0.55;
      return (
        <text x={cx + r * Math.cos(-midAngle * RADIAN)} y={cy + r * Math.sin(-midAngle * RADIAN)} fill="white" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 10, fontWeight: 700 }}>
          {(percent * 100).toFixed(0)}%
        </text>
      );
    };
    // Fall back to a palette spread when only one series color exists
    const spread = ["#7c3aed", "#3b82f6", "#22c55e", "#f59e0b", "#ef4444", "#06b6d4", "#ec4899", "#f97316"];
    return (
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={pieData} cx="50%" cy={type === "semiDoughnut" ? "75%" : "50%"} labelLine={false} label={renderLabel}
            outerRadius={type === "semiDoughnut" ? "115%" : "72%"}
            innerRadius={type === "pie" ? 0 : type === "doughnut" ? "48%" : "62%"}
            startAngle={type === "semiDoughnut" ? 180 : 90} endAngle={type === "semiDoughnut" ? 0 : 450}
            dataKey="value" isAnimationActive={anim}>
            {pieData.map((e, i) => <Cell key={i} fill={series.length > 1 ? e.color : spread[i % spread.length]} />)}
          </Pie>
          <Tooltip contentStyle={tooltipStyle} formatter={(v, n) => [fmt(v), n]} />
          {legend && <Legend {...legendProps} />}
        </PieChart>
      </ResponsiveContainer>
    );
  }
  if (type === "funnel") {
    const spread = ["#7c3aed", "#6d28d9", "#5b21b6", "#4c1d95", "#3b0764", "#2e1065"];
    const fData = data.map((d, i) => ({ name: d.label, value: Number(d[series[0].key]) || 0, fill: spread[i % spread.length] }));
    return (
      <ResponsiveContainer width="100%" height="100%">
        <FunnelChart>
          <Tooltip contentStyle={tooltipStyle} formatter={(v, n) => [fmt(v), n]} />
          <Funnel dataKey="value" data={fData} isAnimationActive={anim}>
            <LabelList position="right" fill="#64748b" stroke="none" dataKey="name" style={{ fontSize: 10 }} />
          </Funnel>
        </FunnelChart>
      </ResponsiveContainer>
    );
  }

  // ── Relationship ──
  if (type === "scatter" || type === "bubble") {
    const sc = data.map(d => ({
      x: Number(d[series[0]?.key]) || 0,
      y: Number(d[series[1]?.key]) || 0,
      z: type === "bubble" ? (Number(d[series[2]?.key]) || 1) : 1,
      name: d.label,
    }));
    return (
      <ResponsiveContainer width="100%" height="100%">
        <ScatterChart margin={margin}>
          {grid && <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />}
          <XAxis type="number" dataKey="x" tick={axisStyle} axisLine={false} tickLine={false} name={series[0]?.name || "X"} tickFormatter={fmt} />
          <YAxis type="number" dataKey="y" tick={axisStyle} axisLine={false} tickLine={false} name={series[1]?.name || "Y"} tickFormatter={fmt} />
          {type === "bubble" && <ZAxis type="number" dataKey="z" range={[40, 500]} name={series[2]?.name || "Size"} />}
          <Tooltip contentStyle={tooltipStyle} cursor={{ strokeDasharray: "3 3" }} />
          <Scatter data={sc} fill={series[0]?.color || "#7c3aed"} fillOpacity={0.75} isAnimationActive={anim} />
        </ScatterChart>
      </ResponsiveContainer>
    );
  }
  if (type === "radar" || type === "polarArea") {
    return (
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart data={data} margin={{ top: 8, right: 24, left: 24, bottom: 8 }}>
          <PolarGrid stroke={gridStroke} />
          <PolarAngleAxis dataKey="label" tick={axisStyle} />
          <Tooltip contentStyle={tooltipStyle} formatter={(v, n) => [fmt(v), n]} />
          {legend && <Legend {...legendProps} />}
          {series.map(s => <Radar key={s.key} name={s.name} dataKey={s.key} stroke={s.color} fill={s.color} fillOpacity={type === "polarArea" ? 0.55 : 0.2} isAnimationActive={anim} />)}
        </RadarChart>
      </ResponsiveContainer>
    );
  }

  // ── Progress & metrics ──
  if (type === "kpi") {
    const key = series[0].key;
    const last = Number(data[data.length - 1]?.[key]) || 0;
    const prev = data.length > 1 ? Number(data[data.length - 2]?.[key]) || 0 : null;
    const total = data.reduce((s, d) => s + (Number(d[key]) || 0), 0);
    const mode = o.kpiMode || "total";
    const value = mode === "latest" ? last : total;
    const delta = prev != null && prev !== 0 ? ((last - prev) / Math.abs(prev)) * 100 : null;
    return (
      <div className="w-full h-full flex flex-col items-center justify-center gap-1">
        <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">{series[0].name}</p>
        <p className="font-bold text-gray-800" style={{ fontSize: "clamp(22px, 18%, 44px)", color: series[0].color }}>{fmt(value)}</p>
        {delta != null && (
          <p className={`text-[11px] font-semibold ${delta >= 0 ? "text-green-600" : "text-red-500"}`}>
            {delta >= 0 ? "▲" : "▼"} {Math.abs(delta).toFixed(1)}% vs previous
          </p>
        )}
        <p className="text-[9px] text-gray-300">{mode === "latest" ? "Latest value" : `Total across ${data.length} entries`}</p>
      </div>
    );
  }
  if (type === "progressBar") {
    const key = series[0].key;
    const max = Math.max(100, ...data.map(d => Number(d[key]) || 0));
    return (
      <div className="w-full h-full flex flex-col justify-center gap-2.5 px-2 overflow-y-auto">
        {data.map((d, i) => {
          const v = Number(d[key]) || 0;
          return (
            <div key={i}>
              <div className="flex justify-between text-[10px] font-semibold text-gray-600 mb-0.5">
                <span className="truncate">{d.label}</span><span>{fmt(v)}</span>
              </div>
              <div className="h-2.5 rounded-full bg-gray-100 overflow-hidden">
                <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(100, (v / max) * 100)}%`, background: series[0].color }} />
              </div>
            </div>
          );
        })}
      </div>
    );
  }
  if (type === "radialProgress" || type === "gauge") {
    const v = Math.max(0, Math.min(100, Number(data[0]?.[series[0].key]) || 0));
    const rd = [{ name: data[0]?.label || "", value: v, fill: series[0].color }];
    return (
      <div className="w-full h-full relative">
        <ResponsiveContainer width="100%" height="100%">
          <RadialBarChart data={rd} innerRadius="70%" outerRadius="95%"
            startAngle={type === "gauge" ? 210 : 90} endAngle={type === "gauge" ? -30 : 90 - (v / 100) * 360 + 360}
            cy={type === "gauge" ? "60%" : "50%"}>
            <RadialBar dataKey="value" cornerRadius={10} background={{ fill: "#f1f5f9" }} isAnimationActive={anim} />
          </RadialBarChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none" style={type === "gauge" ? { paddingTop: "12%" } : {}}>
          <p className="text-2xl font-bold" style={{ color: series[0].color }}>{v}%</p>
          <p className="text-[10px] text-gray-400 font-semibold">{data[0]?.label || series[0].name}</p>
        </div>
      </div>
    );
  }

  // Unknown type — fall back to bar
  return common(BarChart, series.map(s => <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color} radius={[4, 4, 0, 0]} isAnimationActive={anim} />));
}
