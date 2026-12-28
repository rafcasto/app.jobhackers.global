"use client";

import { useCallback, useEffect, useState } from "react";
import { Mono, SectionHeading } from "@/components/pipeline/shared";
import type { ModelsResponse } from "@/app/api/admin/models/route";

type Call = <T,>(path: string, init?: RequestInit) => Promise<T>;

// Which model runs which mode, and what each model costs.
export default function ModelsTab({ call }: { call: Call }) {
  const [data, setData] = useState<ModelsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(async () => { setError(null); try { setData(await call<ModelsResponse>("/api/admin/models")); } catch (e) { setError(e instanceof Error ? e.message : "Couldn't load the model settings."); } }, [call]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);

  async function set(mode: string, model: string | null) {
    setBusy(mode); setError(null);
    try { await call("/api/admin/models", { method: "PUT", body: JSON.stringify({ mode, model }) }); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Couldn't save."); }
    finally { setBusy(null); }
  }

  if (error && !data) return <p role="alert" className="text-sm text-jh-red">{error}</p>;
  if (!data) return <p className="text-jh-mute animate-pulse">Loading…</p>;
  const price = (id: string) => { const m = data.models.find((x) => x.id === id); return m ? `$${m.input.toFixed(2)} in · $${m.output.toFixed(2)} out per MTok` : ""; };
  return (
    <div className="space-y-6">
      {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
      <p className="text-sm text-jh-mute">career-ops&rsquo; spend tiers: the evaluation on the standard model, everything else on the economy one. A change reaches the next call within a minute. <Mono>default</Mono> marks a mode on its tier&rsquo;s default.</p>
      <section className="space-y-3" aria-label="Models per mode">
        <SectionHeading count={data.modes.length}>Modes</SectionHeading>
        <ol className="rows">
          {data.modes.map((m) => (
            <li key={m.mode} className="row py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
              <span className="min-w-0">
                <span className="block truncate font-display text-ui font-semibold text-jh-ink">{m.label} <Mono>{m.mode}</Mono></span>
                <span className="block text-sm text-jh-mute">{m.pinned ? `Pinned to ${m.model} — its request forces a tool call, which only the economy model accepts.` : `${price(m.model)}${m.overridden ? ` · default is ${m.default}` : ""}`}</span>
              </span>
              <span className="flex items-center gap-2">
                {!m.overridden && !m.pinned && <Mono>default</Mono>}
                {m.overridden && <span className="pill-visible">changed</span>}
                <select className="field h-10 w-full py-0 sm:w-56 text-sm" value={m.model} disabled={m.pinned || busy === m.mode} onChange={(e) => set(m.mode, e.target.value === m.default ? null : e.target.value)} aria-label={`Model for ${m.label}`}>
                  {data.models.map((x) => <option key={x.id} value={x.id}>{x.label}{x.id === m.default ? " (default)" : ""}</option>)}
                </select>
              </span>
            </li>
          ))}
        </ol>
      </section>
      <section className="space-y-3" aria-label="Prices">
        <SectionHeading count={data.models.length}>Prices, USD per million tokens</SectionHeading>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr>{["Model", "Input", "Output", "Cache write", "Cache read"].map((h, i) => <th key={h} scope="col" className={`whitespace-nowrap pb-2 text-xs font-medium text-jh-mute ${i ? "pl-4 text-right" : "text-left"}`}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-jh-line border-t border-jh-line">
              {data.models.map((x) => (
                <tr key={x.id}>
                  <th scope="row" className="py-3 text-left font-normal"><span className="whitespace-nowrap font-display text-ui font-semibold text-jh-ink">{x.label}</span> <span className="pill-neutral">{x.tier}</span><Mono className="block">{x.id}</Mono></th>
                  {[x.input, x.output, x.cacheWrite, x.cacheRead].map((p, i) => <td key={i} className="py-3 pl-4 text-right font-mono tabular-nums text-jh-ink">${p.toFixed(i < 2 ? 2 : 3)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
