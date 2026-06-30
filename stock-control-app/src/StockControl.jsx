import React, { useState, useMemo, useRef } from "react";
import { Boxes, TriangleAlert, CalendarDays, CircleCheck, Search, Upload, Trash2, ClipboardCheck, LayoutGrid, ListChecks } from "lucide-react";
import * as XLSX from "xlsx";

import SEED from "./seed.json";
const DAY = 86400000;
const dnum = (s) => Date.parse(s + "T00:00:00Z") / DAY;
const addDays = (s, n) => { const d = new Date(s + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const fmt = (s) => { if (!s) return ""; const d = new Date(s + "T00:00:00Z"); return d.toLocaleDateString("en-AU", { day: "2-digit", month: "short" }); };
const catOf = (n) => { const i = n.indexOf(" - "); return i >= 0 ? n.slice(0, i).trim() : "Other"; };
const statusOk = (st, incT) => (incT ? st !== "Cancelled" : st === "Confirmed");
const cellTone = (v) => (v < 0 ? { bg: "#FCE3E3", fg: "#B42318" } : v === 0 ? { bg: "#FCEFCB", fg: "#9A6700" } : { bg: "#E4F6E7", fg: "#1F7A36" });

const STYLE = `
@import url("https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&display=swap");
.sc-root{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#16202B;}
.sc-display{font-family:"Space Grotesk",system-ui,sans-serif;}
.sc-num{font-variant-numeric:tabular-nums;}
.sc-bar{transition:left .3s ease,width .3s ease;}
.sc-scroll::-webkit-scrollbar{height:10px;width:10px}
.sc-scroll::-webkit-scrollbar-thumb{background:#cfd5dd;border-radius:6px}
.sc-cell{transition:background .25s ease,color .25s ease}
input[type=date].sc-date{font-family:system-ui;font-size:13px;border:1px solid #d8dce2;border-radius:7px;padding:5px 8px;background:#fff;color:#16202B}
input[type=date].sc-date:focus{outline:2px solid #F2B705;outline-offset:0}
.sc-tab:focus-visible,.sc-btn:focus-visible{outline:2px solid #F2B705;outline-offset:2px}
@media (prefers-reduced-motion: reduce){.sc-bar,.sc-cell{transition:none}}
`;

export default function StockControl() {
  const [products, setProducts] = useState(SEED.products);
  const [lines, setLines] = useState(SEED.lines);
  const [jobs, setJobs] = useState(SEED.jobs);
  const [incT, setIncT] = useState(false);
  const [asAt, setAsAt] = useState(SEED.asAt);
  const [calStart, setCalStart] = useState(SEED.calStart);
  const [tab, setTab] = useState("clashes");
  const [q, setQ] = useState("");
  const [catFilter, setCatFilter] = useState("All");
  const [showAll, setShowAll] = useState(false);
  const [fit, setFit] = useState({ out: SEED.asAt, in: addDays(SEED.asAt, 3), items: [{ name: "", qty: 0 }] });
  const [msg, setMsg] = useState(null);
  const fileRef = useRef(null);

  const ownedByName = useMemo(() => Object.fromEntries(products.map((p) => [p.name, p.total])), [products]);
  const linesByProduct = useMemo(() => { const m = {}; for (const l of lines) (m[l.name] ||= []).push(l); return m; }, [lines]);
  const jobsById = useMemo(() => Object.fromEntries(jobs.map((j) => [j.id, j])), [jobs]);

  const committedOn = (name, date) => {
    const ls = linesByProduct[name]; if (!ls) return 0; let s = 0;
    for (const l of ls) { const j = jobsById[l.job]; if (j && statusOk(j.status, incT) && j.out <= date && date <= j.in) s += l.qty; }
    return s;
  };

  const outDates = useMemo(() => [...new Set(jobs.filter((j) => statusOk(j.status, incT)).map((j) => j.out))], [jobs, incT]);
  const analysis = useMemo(() => products.map((p) => {
    let peak = 0, peakDate = null;
    for (const d of outDates) { const c = committedOn(p.name, d); if (c > peak) { peak = c; peakDate = d; } }
    return { ...p, peak, peakDate, short: Math.max(0, peak - p.total) };
  }), [products, outDates, lines, jobs, incT]);
  const clashes = useMemo(() => analysis.filter((a) => a.short > 0).sort((a, b) => b.short - a.short), [analysis]);

  const snapshot = useMemo(() => products.map((p) => ({ ...p, free: p.total - committedOn(p.name, asAt) })), [products, asAt, lines, jobs, incT]);
  const shortOnDate = useMemo(() => snapshot.filter((s) => s.free < 0).length, [snapshot]);

  const heatDates = useMemo(() => Array.from({ length: 28 }, (_, i) => addDays(calStart, i)), [calStart]);
  const committedProducts = useMemo(() => products.filter((p) => linesByProduct[p.name] && linesByProduct[p.name].length), [products, linesByProduct]);
  const heatRows = useMemo(() => (showAll ? products : committedProducts).map((p) => ({ name: p.name, total: p.total, cells: heatDates.map((d) => p.total - committedOn(p.name, d)) })), [showAll, products, committedProducts, heatDates, lines, jobs, incT]);

  const cats = useMemo(() => ["All", ...[...new Set(products.map((p) => p.cat))].sort()], [products]);
  const itemRows = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return snapshot.filter((p) => (catFilter === "All" || p.cat === catFilter) && (!ql || p.name.toLowerCase().includes(ql))).sort((a, b) => a.name.localeCompare(b.name));
  }, [snapshot, q, catFilter]);

  const span = useMemo(() => {
    if (!jobs.length) return { lo: 0, hi: 1 };
    let lo = Math.min(...jobs.map((j) => dnum(j.out))), hi = Math.max(...jobs.map((j) => dnum(j.in)));
    lo -= 1; hi += 1; if (hi <= lo) hi = lo + 1; return { lo, hi };
  }, [jobs]);
  const pct = (date) => ((dnum(date) - span.lo) / (span.hi - span.lo)) * 100;

  const updJob = (id, f, v) => setJobs((js) => js.map((j) => (j.id === id ? { ...j, [f]: v } : j)));
  const delJob = (id) => setJobs((js) => js.filter((j) => j.id !== id));

  const fitDays = useMemo(() => { const out = []; if (fit.out && fit.in && fit.out <= fit.in) { let d = fit.out; while (d <= fit.in) { out.push(d); d = addDays(d, 1); } } return out; }, [fit.out, fit.in]);
  const fitResults = useMemo(() => fit.items.map((it) => {
    if (!it.name) return { ...it, verdict: "Pick an item", tone: "muted" };
    const owned = ownedByName[it.name];
    if (owned === undefined) return { ...it, verdict: "Not in stock list", tone: "bad" };
    let peak = 0; for (const d of fitDays) { const c = committedOn(it.name, d); if (c > peak) peak = c; }
    const free = owned - peak, need = Number(it.qty) || 0;
    return { ...it, owned, peak, free, verdict: need <= free ? "Fits" : "Short by " + (need - free), tone: need <= free ? "ok" : "bad" };
  }), [fit.items, fitDays, ownedByName, lines, jobs, incT]);

  function onUpload(e) {
    const file = e.target.files && e.target.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const wb = XLSX.read(ev.target.result, { type: "array" });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true });
        const hi = aoa.findIndex((r) => Array.isArray(r) && r.some((c) => String(c).trim() === "Product"));
        if (hi < 0) throw new Error("no Product column found");
        const hdr = aoa[hi].map((c) => String(c == null ? "" : c).trim());
        const iProd = hdr.indexOf("Product"), iStock = hdr.indexOf("Total Stock"), iTotal = hdr.indexOf("Total");
        if (iProd < 0 || iStock < 0) throw new Error("missing Product or Total Stock column");
        const end = iTotal < 0 ? hdr.length : iTotal;
        const jobCols = []; for (let c = iStock + 1; c < end; c++) if (hdr[c]) jobCols.push({ c, head: hdr[c] });
        const np = [], nl = [];
        for (let r = hi + 1; r < aoa.length; r++) {
          const row = aoa[r]; if (!row) continue;
          const name = String(row[iProd] == null ? "" : row[iProd]).trim(); if (!name) continue;
          np.push({ name, cat: catOf(name), total: Number(row[iStock]) || 0, no: String(row[0] == null ? "" : row[0]) });
          for (const jc of jobCols) { const qty = Number(row[jc.c]) || 0; if (qty > 0) nl.push({ job: jc.head.split(" - ")[0].trim(), name, qty }); }
        }
        const nj = jobCols.map((jc) => { const p = jc.head.split(" - "); const id = p[0].trim(); const ex = jobs.find((j) => j.id === id); return ex || { id, name: p.slice(1).join(" - ").trim() || id, out: calStart, in: addDays(calStart, 7), status: "Confirmed" }; });
        setProducts(np); setLines(nl); if (nj.length) setJobs(nj);
        setMsg({ ok: true, text: "Loaded " + np.length + " items and " + nj.length + " job" + (nj.length === 1 ? "" : "s") + " from " + file.name + ". Set the dates below." });
      } catch (err) { setMsg({ ok: false, text: "Couldn't read that file: " + err.message }); }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = "";
  }

  const tabs = [["clashes", "Clashes", ListChecks], ["calendar", "Availability", LayoutGrid], ["fit", "Fit check", ClipboardCheck], ["items", "All items", Boxes]];

  return (
    <div className="sc-root" style={{ background: "#F6F7F9", minHeight: "100%", padding: "20px" }}>
      <style>{STYLE}</style>
      <div style={{ maxWidth: 1180, margin: "0 auto" }}>

        {/* header */}
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", flexWrap: "wrap", gap: 14 }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{ width: 34, height: 34, borderRadius: 9, background: "#16202B", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <Boxes size={19} color="#F2B705" />
              </div>
              <h1 className="sc-display" style={{ fontSize: 25, fontWeight: 700, margin: 0, letterSpacing: "-0.01em" }}>Stock Control</h1>
            </div>
            <p style={{ margin: "8px 0 0", color: "#5b6573", fontSize: 14, maxWidth: 560 }}>
              Stock is only short when jobs overlap. Drag the job dates below and the clashes update live.
            </p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <label style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 13, color: "#3a4450" }}>
              <input type="checkbox" checked={incT} onChange={(e) => setIncT(e.target.checked)} style={{ accentColor: "#16202B" }} />
              <span style={{ color: "#3a4450" }}>Include tentative jobs</span>
            </label>
            <button className="sc-btn" onClick={() => fileRef.current && fileRef.current.click()} style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 13, fontWeight: 600, border: "1px solid #16202B", background: "#16202B", color: "#fff", padding: "8px 13px", borderRadius: 9, cursor: "pointer" }}>
              <Upload size={15} /> Refresh from export
            </button>
            <input ref={fileRef} type="file" accept=".xlsx,.xls" onChange={onUpload} style={{ display: "none" }} />
          </div>
        </div>

        {msg && (
          <div style={{ marginTop: 12, padding: "10px 13px", borderRadius: 9, fontSize: 13, background: msg.ok ? "#E4F6E7" : "#FCE3E3", color: msg.ok ? "#1F7A36" : "#B42318", border: "1px solid " + (msg.ok ? "#bfe6c6" : "#f3c4c0") }}>{msg.text}</div>
        )}

        {/* timeline rail signature */}
        <div style={{ background: "#fff", border: "1px solid #E3E6EB", borderRadius: 14, padding: "16px 18px", marginTop: 16 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 12 }}>
            <h2 className="sc-display" style={{ fontSize: 14, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", color: "#16202B", margin: 0 }}>Job timeline</h2>
            <span style={{ fontSize: 12, color: "#8a94a1" }}>{fmt(jobs.length ? jobs.reduce((a, j) => (j.out < a ? j.out : a), jobs[0].out) : "")} &ndash; {fmt(jobs.length ? jobs.reduce((a, j) => (j.in > a ? j.in : a), jobs[0].in) : "")}</span>
          </div>
          <div>
            {jobs.map((j) => {
              const left = Math.max(0, pct(j.out)), w = Math.max(1.5, pct(j.in) - pct(j.out));
              const conf = j.status === "Confirmed", canc = j.status === "Cancelled";
              const bg = canc ? "#c3cad3" : conf ? "#16202B" : "#F2B705";
              return (
                <div key={j.id} style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 9 }}>
                  <div style={{ width: 150, flexShrink: 0, fontSize: 13 }}>
                    <div style={{ fontWeight: 600, color: "#16202B" }}>{j.id}</div>
                    <div style={{ color: "#8a94a1", fontSize: 12, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{j.name}</div>
                  </div>
                  <div style={{ position: "relative", flex: 1, height: 30, background: "#F2F4F7", borderRadius: 7 }}>
                    <div className="sc-bar" style={{ position: "absolute", top: 4, height: 22, left: left + "%", width: w + "%", background: bg, borderRadius: 6, color: canc ? "#5b6573" : conf ? "#F2B705" : "#16202B", fontSize: 11, fontWeight: 600, display: "flex", alignItems: "center", paddingLeft: 9, overflow: "hidden", border: conf ? "none" : "1px dashed " + (canc ? "#9aa3ae" : "#caa004") }}>
                      {fmt(j.out)} &rarr; {fmt(j.in)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* job editor */}
          <div style={{ marginTop: 14, overflowX: "auto" }} className="sc-scroll">
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ color: "#8a94a1", textAlign: "left" }}>
                  <th style={{ padding: "6px 8px", fontWeight: 500 }}>Job</th>
                  <th style={{ padding: "6px 8px", fontWeight: 500 }}>Out (leaves)</th>
                  <th style={{ padding: "6px 8px", fontWeight: 500 }}>Back (returns)</th>
                  <th style={{ padding: "6px 8px", fontWeight: 500 }}>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((j) => (
                  <tr key={j.id} style={{ borderTop: "1px solid #EEF0F3" }}>
                    <td style={{ padding: "7px 8px", fontWeight: 600 }}>{j.id} <span style={{ fontWeight: 400, color: "#8a94a1" }}>· {j.name}</span></td>
                    <td style={{ padding: "7px 8px" }}><input className="sc-date" type="date" value={j.out} onChange={(e) => updJob(j.id, "out", e.target.value)} /></td>
                    <td style={{ padding: "7px 8px" }}><input className="sc-date" type="date" value={j.in} onChange={(e) => updJob(j.id, "in", e.target.value)} /></td>
                    <td style={{ padding: "7px 8px" }}>
                      <select value={j.status} onChange={(e) => updJob(j.id, "status", e.target.value)} style={{ fontSize: 13, border: "1px solid #d8dce2", borderRadius: 7, padding: "5px 8px", background: "#fff" }}>
                        <option>Confirmed</option><option>Tentative</option><option>Cancelled</option>
                      </select>
                    </td>
                    <td style={{ padding: "7px 8px", textAlign: "right" }}>
                      <button className="sc-btn" onClick={() => delJob(j.id)} title="Remove job" style={{ border: "none", background: "transparent", color: "#aab2bd", cursor: "pointer", padding: 4 }}><Trash2 size={15} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* headline + tabs */}
        <div style={{ display: "flex", gap: 14, marginTop: 16, flexWrap: "wrap" }}>
          <Stat label="Items clashing" value={clashes.length} tone={clashes.length ? "bad" : "ok"} />
          <Stat label="Items tracked" value={products.length} />
          <Stat label="Active jobs" value={jobs.filter((j) => statusOk(j.status, incT)).length} />
        </div>

        <div style={{ display: "flex", gap: 4, marginTop: 18, borderBottom: "1px solid #E3E6EB" }}>
          {tabs.map(([id, label, Icon]) => (
            <button key={id} className="sc-tab" onClick={() => setTab(id)} style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 13.5, fontWeight: 600, padding: "10px 14px", border: "none", background: "transparent", cursor: "pointer", color: tab === id ? "#16202B" : "#8a94a1", borderBottom: tab === id ? "2px solid #F2B705" : "2px solid transparent", marginBottom: -1 }}>
              <Icon size={15} /> {label}
            </button>
          ))}
        </div>

        <div style={{ background: "#fff", border: "1px solid #E3E6EB", borderTop: "none", borderRadius: "0 0 14px 14px", padding: 18 }}>

          {tab === "clashes" && (
            <div>
              {clashes.length === 0 ? (
                <Empty icon={CircleCheck} title="No clashes on these dates" body="Every item has enough stock across all the job windows above. Change a date to test a different schedule." />
              ) : (
                <>
                  <p style={{ fontSize: 13.5, color: "#5b6573", margin: "0 0 14px" }}>
                    <b style={{ color: "#B42318" }}>{clashes.length} item{clashes.length === 1 ? "" : "s"}</b> need more than you own on the day demand peaks. Shorten or shift a job so its window clears the others, and these resolve.
                  </p>
                  <div style={{ overflowX: "auto" }} className="sc-scroll">
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
                      <thead><tr style={{ color: "#8a94a1", textAlign: "left", borderBottom: "1px solid #E3E6EB" }}>
                        <Th>Item</Th><Th right>Owned</Th><Th right>Peak demand</Th><Th>Peaks on</Th><Th right>Short by</Th>
                      </tr></thead>
                      <tbody>
                        {clashes.map((c) => (
                          <tr key={c.name} style={{ borderBottom: "1px solid #F1F3F5" }}>
                            <td style={{ padding: "9px 10px" }}>{c.name}<div style={{ fontSize: 11.5, color: "#aab2bd" }}>{c.cat}</div></td>
                            <td className="sc-num" style={{ padding: "9px 10px", textAlign: "right" }}>{c.total.toLocaleString()}</td>
                            <td className="sc-num" style={{ padding: "9px 10px", textAlign: "right" }}>{c.peak.toLocaleString()}</td>
                            <td style={{ padding: "9px 10px", color: "#5b6573" }}>{fmt(c.peakDate)}</td>
                            <td className="sc-num" style={{ padding: "9px 10px", textAlign: "right", color: "#B42318", fontWeight: 600 }}>{c.short.toLocaleString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}

          {tab === "calendar" && (
            <div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12, marginBottom: 14 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 9, fontSize: 13 }}>
                  <CalendarDays size={15} color="#8a94a1" /> Window from
                  <input className="sc-date" type="date" value={calStart} onChange={(e) => setCalStart(e.target.value)} />
                  <span style={{ color: "#8a94a1" }}>· 28 days</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 12.5 }}>
                  <label style={{ display: "flex", alignItems: "center", gap: 6, color: "#5b6573" }}>
                    <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} style={{ accentColor: "#16202B" }} /> Show all items
                  </label>
                  <Legend />
                </div>
              </div>
              <div style={{ overflowX: "auto", border: "1px solid #EEF0F3", borderRadius: 10 }} className="sc-scroll">
                <table style={{ borderCollapse: "collapse", fontSize: 12 }}>
                  <thead>
                    <tr>
                      <th style={{ position: "sticky", left: 0, background: "#fff", zIndex: 2, textAlign: "left", padding: "8px 10px", minWidth: 220, color: "#8a94a1", fontWeight: 500, borderBottom: "1px solid #EEF0F3" }}>Item</th>
                      {heatDates.map((d) => (<th key={d} style={{ padding: "6px 4px", color: "#8a94a1", fontWeight: 500, borderBottom: "1px solid #EEF0F3", minWidth: 34 }}>{fmt(d).split(" ")[0]}<div style={{ fontSize: 9, color: "#c2c9d2" }}>{fmt(d).split(" ")[1]}</div></th>))}
                    </tr>
                  </thead>
                  <tbody>
                    {heatRows.map((r) => (
                      <tr key={r.name}>
                        <td style={{ position: "sticky", left: 0, background: "#fff", zIndex: 1, padding: "6px 10px", whiteSpace: "nowrap", maxWidth: 240, overflow: "hidden", textOverflow: "ellipsis", borderBottom: "1px solid #F4F6F8" }} title={r.name}>{r.name}</td>
                        {r.cells.map((v, i) => { const t = cellTone(v); return (<td key={i} className="sc-cell sc-num" style={{ textAlign: "center", padding: "6px 2px", background: t.bg, color: t.fg, borderBottom: "1px solid #fff", fontSize: 11 }}>{v}</td>); })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === "fit" && (
            <div>
              <p style={{ fontSize: 13.5, color: "#5b6573", margin: "0 0 14px" }}>Test a prospective job against what's already committed. Set its dates, add the items it needs, and each line tells you if it fits.</p>
              <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 16 }}>
                <Field label="Out (leaves)"><input className="sc-date" type="date" value={fit.out} onChange={(e) => setFit((f) => ({ ...f, out: e.target.value }))} /></Field>
                <Field label="Back (returns)"><input className="sc-date" type="date" value={fit.in} onChange={(e) => setFit((f) => ({ ...f, in: e.target.value }))} /></Field>
              </div>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
                <thead><tr style={{ color: "#8a94a1", textAlign: "left", borderBottom: "1px solid #E3E6EB" }}>
                  <Th>Item needed</Th><Th right>Qty</Th><Th right>Owned</Th><Th right>Spare in window</Th><Th>Verdict</Th><Th></Th>
                </tr></thead>
                <tbody>
                  {fit.items.map((it, i) => {
                    const res = fitResults[i];
                    return (
                      <tr key={i} style={{ borderBottom: "1px solid #F1F3F5" }}>
                        <td style={{ padding: "8px 10px" }}>
                          <input list="sc-products" value={it.name} placeholder="Type to search" onChange={(e) => setFit((f) => ({ ...f, items: f.items.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) }))} style={{ width: "100%", minWidth: 220, fontSize: 13.5, border: "1px solid #d8dce2", borderRadius: 7, padding: "6px 9px" }} />
                        </td>
                        <td style={{ padding: "8px 10px", textAlign: "right" }}>
                          <input type="number" value={it.qty} onChange={(e) => setFit((f) => ({ ...f, items: f.items.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)) }))} style={{ width: 78, fontSize: 13.5, border: "1px solid #d8dce2", borderRadius: 7, padding: "6px 9px", textAlign: "right" }} />
                        </td>
                        <td className="sc-num" style={{ padding: "8px 10px", textAlign: "right", color: "#5b6573" }}>{res.owned != null ? res.owned.toLocaleString() : "—"}</td>
                        <td className="sc-num" style={{ padding: "8px 10px", textAlign: "right", color: "#5b6573" }}>{res.free != null ? res.free.toLocaleString() : "—"}</td>
                        <td style={{ padding: "8px 10px" }}><Badge tone={res.tone}>{res.verdict}</Badge></td>
                        <td style={{ padding: "8px 10px", textAlign: "right" }}><button className="sc-btn" onClick={() => setFit((f) => ({ ...f, items: f.items.filter((_, j) => j !== i) }))} style={{ border: "none", background: "transparent", color: "#aab2bd", cursor: "pointer", padding: 4 }}><Trash2 size={15} /></button></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <datalist id="sc-products">{products.map((p) => (<option key={p.name} value={p.name} />))}</datalist>
              <button className="sc-btn" onClick={() => setFit((f) => ({ ...f, items: [...f.items, { name: "", qty: 0 }] }))} style={{ marginTop: 12, fontSize: 13, fontWeight: 600, border: "1px solid #d8dce2", background: "#fff", color: "#16202B", padding: "7px 12px", borderRadius: 8, cursor: "pointer" }}>+ Add item</button>
            </div>
          )}

          {tab === "items" && (
            <div>
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center", marginBottom: 14 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, border: "1px solid #d8dce2", borderRadius: 9, padding: "6px 11px", flex: "1 1 220px", maxWidth: 320 }}>
                  <Search size={15} color="#aab2bd" />
                  <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search items" style={{ border: "none", outline: "none", fontSize: 13.5, width: "100%", background: "transparent" }} />
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                  <span style={{ color: "#8a94a1" }}>Snapshot on</span>
                  <input className="sc-date" type="date" value={asAt} onChange={(e) => setAsAt(e.target.value)} />
                  <span style={{ color: shortOnDate ? "#B42318" : "#1F7A36", fontWeight: 600 }}>{shortOnDate} short</span>
                </div>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
                {cats.map((c) => (<button key={c} onClick={() => setCatFilter(c)} className="sc-btn" style={{ fontSize: 12, padding: "4px 10px", borderRadius: 999, cursor: "pointer", border: "1px solid " + (catFilter === c ? "#16202B" : "#d8dce2"), background: catFilter === c ? "#16202B" : "#fff", color: catFilter === c ? "#fff" : "#5b6573" }}>{c}</button>))}
              </div>
              <div style={{ overflowX: "auto" }} className="sc-scroll">
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
                  <thead><tr style={{ color: "#8a94a1", textAlign: "left", borderBottom: "1px solid #E3E6EB" }}>
                    <Th>Item</Th><Th>Category</Th><Th right>Owned</Th><Th right>Free on {fmt(asAt)}</Th>
                  </tr></thead>
                  <tbody>
                    {itemRows.map((p) => { const t = cellTone(p.free); return (
                      <tr key={p.name} style={{ borderBottom: "1px solid #F4F6F8" }}>
                        <td style={{ padding: "8px 10px" }}>{p.name}</td>
                        <td style={{ padding: "8px 10px", color: "#8a94a1" }}>{p.cat}</td>
                        <td className="sc-num" style={{ padding: "8px 10px", textAlign: "right" }}>{p.total.toLocaleString()}</td>
                        <td className="sc-num" style={{ padding: "8px 10px", textAlign: "right" }}><span style={{ background: t.bg, color: t.fg, padding: "2px 8px", borderRadius: 6, fontWeight: 600 }}>{p.free.toLocaleString()}</span></td>
                      </tr>
                    ); })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <p style={{ fontSize: 11.5, color: "#aab2bd", textAlign: "center", marginTop: 16 }}>A job holds its stock from the Out date through the Back date inclusive. Tentative jobs are excluded unless the toggle is on.</p>
      </div>
    </div>
  );
}

function Stat({ label, value, tone }) {
  const color = tone === "bad" ? "#B42318" : tone === "ok" ? "#1F7A36" : "#16202B";
  return (
    <div style={{ background: "#fff", border: "1px solid #E3E6EB", borderRadius: 12, padding: "13px 18px", minWidth: 130 }}>
      <div className="sc-display sc-num" style={{ fontSize: 28, fontWeight: 700, color, lineHeight: 1 }}>{value}</div>
      <div style={{ fontSize: 12, color: "#8a94a1", marginTop: 5 }}>{label}</div>
    </div>
  );
}
function Th({ children, right }) { return <th style={{ padding: "9px 10px", fontWeight: 500, textAlign: right ? "right" : "left" }}>{children}</th>; }
function Field({ label, children }) { return (<div><div style={{ fontSize: 12, color: "#8a94a1", marginBottom: 5 }}>{label}</div>{children}</div>); }
function Legend() {
  const items = [["#E4F6E7", "spare"], ["#FCEFCB", "none free"], ["#FCE3E3", "short"]];
  return (<div style={{ display: "flex", gap: 10 }}>{items.map(([c, l]) => (<span key={l} style={{ display: "flex", alignItems: "center", gap: 5, color: "#8a94a1" }}><span style={{ width: 11, height: 11, borderRadius: 3, background: c, display: "inline-block" }} />{l}</span>))}</div>);
}
function Badge({ tone, children }) {
  const t = tone === "ok" ? { bg: "#E4F6E7", fg: "#1F7A36" } : tone === "bad" ? { bg: "#FCE3E3", fg: "#B42318" } : { bg: "#EEF0F3", fg: "#8a94a1" };
  return <span style={{ background: t.bg, color: t.fg, padding: "3px 9px", borderRadius: 6, fontSize: 12.5, fontWeight: 600 }}>{children}</span>;
}
function Empty({ icon: Icon, title, body }) {
  return (<div style={{ textAlign: "center", padding: "44px 20px" }}><div style={{ width: 46, height: 46, borderRadius: 12, background: "#E4F6E7", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><Icon size={24} color="#1F7A36" /></div><h3 className="sc-display" style={{ fontSize: 17, fontWeight: 600, margin: "14px 0 5px" }}>{title}</h3><p style={{ fontSize: 13.5, color: "#8a94a1", maxWidth: 420, margin: "0 auto" }}>{body}</p></div>);
}
