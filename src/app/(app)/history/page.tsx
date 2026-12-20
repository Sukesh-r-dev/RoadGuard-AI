"use client";

import { useCallback, useEffect, useState } from "react";
import { ImageOff, Trash2, X } from "lucide-react";
import { Card, PageHeader, RiskBadge, fmtDateTime } from "@/components/ui";
import { useEvents } from "@/hooks/useEvents";
import type { AlertRecord } from "@/lib/types";

const PAGE = 15;

interface Detail extends Omit<AlertRecord, "hasSnapshot"> {
  snapshot: string | null;
}

export default function HistoryPage() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [level, setLevel] = useState("");
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<AlertRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<Detail | null>(null);

  const load = useCallback(async () => {
    const q = new URLSearchParams({ limit: String(PAGE), offset: String(page * PAGE) });
    if (from) q.set("from", new Date(`${from}T00:00:00`).toISOString());
    if (to) q.set("to", new Date(`${to}T23:59:59.999`).toISOString());
    if (level) q.set("level", level);
    const r = await fetch(`/api/alerts?${q}`).then((x) => x.json());
    setItems(r.items);
    setTotal(r.total);
    setLoading(false);
  }, [from, to, level, page]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  useEvents({ alert: () => load() }, ["alert"]);

  const open = async (id: number) => {
    const d = await fetch(`/api/alerts/${id}`).then((r) => r.json());
    setDetail(d);
  };

  const clearAll = async () => {
    if (!confirm("Delete ALL stored alerts? This cannot be undone.")) return;
    await fetch("/api/alerts", { method: "DELETE" });
    setPage(0);
    load();
  };

  const pages = Math.max(1, Math.ceil(total / PAGE));
  const inputCls = "rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-200 outline-none focus:border-amber-500";

  return (
    <>
      <PageHeader title="Alert History" subtitle="Stored pedestrian–vehicle interaction events with snapshots and detection details">
        <button onClick={clearAll} className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:border-red-500 hover:text-red-300">
          <Trash2 size={15} /> Clear history
        </button>
      </PageHeader>

      <Card className="mb-4 flex flex-wrap items-end gap-4 p-4">
        <label className="text-xs text-slate-400">
          From date
          <input type="date" value={from} onChange={(e) => (setFrom(e.target.value), setPage(0))} className={`mt-1 block ${inputCls}`} />
        </label>
        <label className="text-xs text-slate-400">
          To date
          <input type="date" value={to} onChange={(e) => (setTo(e.target.value), setPage(0))} className={`mt-1 block ${inputCls}`} />
        </label>
        <label className="text-xs text-slate-400">
          Risk level
          <select value={level} onChange={(e) => (setLevel(e.target.value), setPage(0))} className={`mt-1 block ${inputCls}`}>
            <option value="">All levels</option>
            <option value="CRITICAL">CRITICAL</option>
            <option value="MEDIUM">MEDIUM</option>
          </select>
        </label>
        {(from || to || level) && (
          <button
            onClick={() => {
              setFrom("");
              setTo("");
              setLevel("");
              setPage(0);
            }}
            className="pb-2 text-sm text-amber-400 hover:underline"
          >
            Reset filters
          </button>
        )}
        <span className="ml-auto pb-2 text-sm text-slate-500">{total} event(s)</span>
      </Card>

      <Card className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3">Date &amp; time</th>
              <th className="px-4 py-3">Risk</th>
              <th className="px-4 py-3">Vehicle ID</th>
              <th className="px-4 py-3">Pedestrian ID</th>
              <th className="px-4 py-3">TTC</th>
              <th className="px-4 py-3">Source</th>
              <th className="px-4 py-3">Snapshot</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {items.map((a) => (
              <tr key={a.id} onClick={() => open(a.id)} className="cursor-pointer hover:bg-slate-800/50">
                <td className="px-4 py-3 text-slate-300">{fmtDateTime(a.createdAt)}</td>
                <td className="px-4 py-3">
                  <RiskBadge level={a.riskLevel} />
                </td>
                <td className="px-4 py-3">
                  #{a.vehicleTrackId} <span className="text-slate-500">({a.vehicleClass})</span>
                </td>
                <td className="px-4 py-3">#{a.pedestrianTrackId}</td>
                <td className="px-4 py-3">{a.ttc != null ? `${a.ttc.toFixed(1)} s` : "n/a"}</td>
                <td className="px-4 py-3 capitalize text-slate-400">{a.source === "demo" ? "simulated demo" : a.source}</td>
                <td className="px-4 py-3">
                  {a.hasSnapshot ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/api/alerts/${a.id}?image=1`} alt="snapshot" className="h-10 w-16 rounded object-cover ring-1 ring-slate-700" loading="lazy" />
                  ) : (
                    <ImageOff size={16} className="text-slate-600" />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!loading && items.length === 0 && <p className="py-12 text-center text-sm text-slate-500">No alerts match the current filters.</p>}
      </Card>

      <div className="mt-4 flex items-center justify-between text-sm text-slate-400">
        <button disabled={page === 0} onClick={() => setPage((p) => p - 1)} className="rounded-lg border border-slate-700 px-3 py-1.5 disabled:opacity-30">
          Previous
        </button>
        <span>
          Page {page + 1} / {pages}
        </span>
        <button disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)} className="rounded-lg border border-slate-700 px-3 py-1.5 disabled:opacity-30">
          Next
        </button>
      </div>

      {detail && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4" onClick={() => setDetail(null)}>
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-5" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <h2 className="text-lg font-bold text-white">Alert #{detail.id}</h2>
                <RiskBadge level={detail.riskLevel} />
              </div>
              <button onClick={() => setDetail(null)} className="text-slate-400 hover:text-white">
                <X size={20} />
              </button>
            </div>
            {detail.snapshot ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={detail.snapshot} alt="Event snapshot" className="mb-4 w-full rounded-lg ring-1 ring-slate-700" />
            ) : (
              <p className="mb-4 rounded-lg bg-slate-950 p-6 text-center text-sm text-slate-500">No snapshot stored for this event.</p>
            )}
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <Item k="Detected at" v={fmtDateTime(detail.createdAt)} />
              <Item k="Risk score (estimate)" v={detail.riskScore.toFixed(2)} />
              <Item k="Vehicle" v={`#${detail.vehicleTrackId} (${detail.vehicleClass})`} />
              <Item k="Pedestrian" v={`#${detail.pedestrianTrackId}`} />
              <Item k="Estimated TTC" v={detail.ttc != null ? `${detail.ttc.toFixed(2)} s` : "not reliable"} />
              <Item k="Gap (px)" v={detail.distance != null ? detail.distance.toFixed(0) : "n/a"} />
              <Item k="Source" v={detail.source === "demo" ? "Simulated demo (not real detections)" : detail.source} />
            </dl>
            <h3 className="mb-2 mt-5 text-sm font-semibold text-white">Detection details</h3>
            <pre className="max-h-64 overflow-auto rounded-lg bg-slate-950 p-3 text-xs text-slate-300">{JSON.stringify(detail.details, null, 2)}</pre>
            <p className="mt-3 text-xs text-slate-500">This is an estimated risk event, not a confirmed collision.</p>
          </div>
        </div>
      )}
    </>
  );
}

function Item({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-lg bg-slate-950/60 p-3">
      <dt className="text-xs text-slate-500">{k}</dt>
      <dd className="mt-0.5 font-medium text-slate-200">{v}</dd>
    </div>
  );
}
