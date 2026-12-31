// src/app/dashboard/expense/page.tsx
"use client";

import { useEffect, useState, type CSSProperties } from "react";
import toast from "react-hot-toast";
import { AlertTriangle, Loader2, Plus, X } from "lucide-react";
import ConfirmDialog from "./ConfirmDialog";
import Dashboard, { useAdvances } from "./ExpenseDashboard";
import { downloadProjectPdf } from "./claimPdf";

const CATEGORIES = [
  "Travel","Business Meals","Business Cards","Dues","Legal Fees","License Fees",
  "Mileage","Office Supplies","Passport Fee","Postage","Printer Cartridges",
  "Printer Paper","Software","Stationery","Subscriptions","Telephones","Tools",
  "Training Fees","Work Clothing","Gatepass Formalities","On Site Materials","Other",
];
const FILTERS = ["All","Pending","Approved","Rejected"] as const;

interface ExpenseRow { id: string; date: string; description: string; category: string; cost: string; }
interface Expense {
  id: string; date: string; description: string; category: string; amount: number;
  status: "Pending"|"Approved"|"Rejected"; projectCode?: string; remarks?: string; submittedOn: string;
}
interface Project { id: string; code: string; name: string; }

const uid = () => Math.random().toString(36).slice(2, 9);
const emptyRow = (): ExpenseRow => ({ id: uid(), date: "", description: "", category: "Travel", cost: "" });
const toAmount = (v: string) => Number(v.replace(/[₹,\s]/g, "")) || 0;
const isTouched = (r: ExpenseRow) => Boolean(r.date || r.description.trim() || r.cost.trim());
const isComplete = (r: ExpenseRow) => Boolean(r.date && r.description.trim() && toAmount(r.cost) > 0);
const money = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmt = (d: string) =>
  d ? new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(d)) : "—";

const tone = (c: string) => ({ color: `var(--${c})`, background: `var(--${c}-soft)`, borderColor: `var(--${c}-border)` });
const STATUS_TONE = { Pending: "yellow", Approved: "green", Rejected: "red" };

export default function ExpensesPage() {
  const [employeeId, setEmployeeId] = useState("");
  const [employeeName, setEmployeeName] = useState("");
  const [projects, setProjects] = useState<Project[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loadingExp, setLoadingExp] = useState(true);

  const [projectCode, setProjectCode] = useState("");
  const [businessPurpose, setBusinessPurpose] = useState("");
  const [periodFrom, setPeriodFrom] = useState("");
  const [periodTo, setPeriodTo] = useState("");
  const [cashAdvance, setCashAdvance] = useState("0");
  const [rows, setRows] = useState<ExpenseRow[]>([emptyRow()]);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [showErrors, setShowErrors] = useState(false);
  const [dialog, setDialog] = useState<"submit"|"clear"|null>(null);

  const [lastProject, setLastProject] = useState<string|null>(null);
  const [pdfOpen, setPdfOpen] = useState(false);
  const [hod, setHod] = useState("");
  const [supervisor, setSupervisor] = useState("");
  const [pdfError, setPdfError] = useState("");
  const [pdfAdvance, setPdfAdvance] = useState<string|null>(null);
  const { advances, save: saveAdvances } = useAdvances(employeeId);
  const [site, setSite] = useState("");
  const [customer, setCustomer] = useState("");
  const [startDate, setStartDate] = useState<string|null>(null);
  const [endDate, setEndDate] = useState<string|null>(null);

  // Advance for the project picked on the claim form, minus what is already claimed
  const received = projectCode ? advances.filter(a => a.projectCode === projectCode).reduce((t, a) => t + a.amount, 0) : 0;
  const used = projectCode ? expenses.filter(e => e.projectCode === projectCode && e.status !== "Rejected").reduce((t, e) => t + e.amount, 0) : 0;
  const left = Math.max(0, received - used);
  useEffect(() => { setCashAdvance(String(left)); }, [projectCode, left]);

  const [pdfProject, setPdfProject] = useState("");

  const [activeTab, setActiveTab] = useState<"overview"|"submit"|"history">("overview");
  const [histFilter, setHistFilter] = useState<(typeof FILTERS)[number]>("All");

  useEffect(() => {
    fetch("/api/me").then(r => r.json()).then(d => {
      if (d.employeeId) setEmployeeId(d.employeeId);
      if (d.name) setEmployeeName(d.name);
    }).catch(() => {});
    fetch("/api/projects").then(r => r.json()).then(d => setProjects(d.projects || [])).catch(() => {});
    loadExpenses();
  }, []);

  async function loadExpenses() {
    setLoadingExp(true);
    try {
      const d = await (await fetch("/api/expense")).json();
      setExpenses((d.expenses || []).map((e: any) => ({
        ...e, status: e.status.charAt(0) + e.status.slice(1).toLowerCase(),
      })));
    } catch {
      toast.error("Could not load your claims. Refresh to try again.");
    }
    setLoadingExp(false);
  }

  const readyRows = rows.filter(isComplete);
  const subtotal = rows.reduce((a, r) => a + toAmount(r.cost), 0);
  const readyTotal = readyRows.reduce((a, r) => a + toAmount(r.cost), 0);
  const reimbursement = subtotal - toAmount(cashAdvance);
  const itemWord = `item${readyRows.length !== 1 ? "s" : ""}`;

  const updateRow = (id: string, field: keyof ExpenseRow, value: string) =>
    setRows(prev => prev.map(r => r.id === id ? { ...r, [field]: value } : r));
  const removeRow = (id: string) =>
    setRows(prev => prev.length > 1 ? prev.filter(r => r.id !== id) : prev);

  function reviewClaim() {
    setSubmitError("");
    if (rows.some(r => isTouched(r) && !isComplete(r)) || readyRows.length === 0) {
      setShowErrors(true);
      setSubmitError("Each item needs a date, a description and an amount above 0.");
      return;
    }
    setShowErrors(false);
    setDialog("submit");
  }

  async function handleSubmit() {
    setDialog(null);
    setSubmitting(true);
    const failed: ExpenseRow[] = [];
    let firstError = "";

    for (const row of readyRows) {
      try {
        const res = await fetch("/api/expense", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            amount: toAmount(row.cost),
            category: row.category,
            description: row.description.trim(),
            projectCode: projectCode.trim() || null,
            date: row.date,
            billUrls: [],
          }),
        });
        const data = await res.json();
        if (!data.success) throw new Error(data.error || "Could not submit an item.");
      } catch (err) {
        failed.push(row);
        firstError ||= err instanceof Error ? err.message : "Could not reach the server.";
      }
    }

    setSubmitting(false);
    const sent = readyRows.length - failed.length;
    if (sent > 0) {
      toast.success(`${sent} expense${sent !== 1 ? "s" : ""} submitted. Pending approval.`);
      setLastProject(projectCode);
      await loadExpenses();
    }
    if (failed.length) {
      setRows(failed); // keep only what still needs sending
      setSubmitError(`${failed.length} item(s) not submitted: ${firstError}`);
      return;
    }
    setRows([emptyRow()]);
    setBusinessPurpose(""); setProjectCode("");
    setPeriodFrom(""); setPeriodTo(""); setCashAdvance("0");
    setActiveTab("history");
  }

  const filtered = histFilter === "All" ? expenses : expenses.filter(e => e.status === histFilter);
  const pendingCount = expenses.filter(e => e.status === "Pending").length;
  const claimable = expenses.filter(e => e.status !== "Rejected");
  const claimedCodes = [...new Set(claimable.map(e => e.projectCode || ""))].sort();
  const selectedCode = claimedCodes.includes(pdfProject) ? pdfProject : claimedCodes[0] ?? "";
  const nameOf = (code: string) => projects.find(p => p.code === code)?.name || "";

  const pdfItems = claimable.filter(e => (e.projectCode || "") === selectedCode);
  const pdfTotal = pdfItems.reduce((a, e) => a + e.amount, 0);
  const recorded = advances.filter(a => a.projectCode === selectedCode).reduce((t, a) => t + a.amount, 0);
  const advanceText = pdfAdvance ?? String(recorded);
  const pdfBalance = pdfTotal - toAmount(advanceText);

  const dates = pdfItems.map(e => e.date.slice(0, 10)).sort();
  const start = startDate ?? dates[0] ?? "";
  const end = endDate ?? dates[dates.length - 1] ?? "";

  function downloadPdf() {
    if (!customer.trim() || !site.trim() || !start || !end || end < start) {
      setPdfError("Enter the customer, site location and a valid expense period.");
      return;
    }
    if (!hod.trim() || !supervisor.trim()) {
      setPdfError("Enter both the HOD and supervisor names.");
      return;
    }
    setPdfOpen(false);
    downloadProjectPdf(pdfItems, {
      customer: customer.trim(), site: site.trim(), startDate: start, endDate: end,
      advance: toAmount(advanceText),
      projectCode: selectedCode, projectName: nameOf(selectedCode),
      employeeName, employeeId, hod: hod.trim(), supervisor: supervisor.trim(),
    }).catch(() => toast.error("Could not create the PDF. Try again."));
  }

  return (
    <>
      <style>{`
        .ep-root{min-height:100dvh;background:var(--bg);font-family:var(--font-jakarta),system-ui,sans-serif;color:var(--text-primary);padding:2.25rem 2rem 4rem;}
        .ep-root *{box-sizing:border-box;}
        .ep-inner{max-width:1060px;margin:0 auto;display:flex;flex-direction:column;gap:1.4rem;}
        [data-theme="dark"] .ep-root input[type="date"]{color-scheme:dark;}
        .ep-head{display:flex;align-items:flex-end;justify-content:space-between;gap:1rem;flex-wrap:wrap;}
        .ep-title{font-size:1.85rem;font-weight:800;letter-spacing:-.03em;}
        .ep-sub,.ep-muted{font-size:.85rem;color:var(--text-muted);}
        .ep-user{display:flex;align-items:center;gap:10px;background:var(--surface);border:1px solid var(--border);border-radius:100px;padding:6px 14px 6px 6px;font-size:.85rem;font-weight:700;}
        .ep-avatar{width:32px;height:32px;border-radius:50%;background:var(--accent);color:#fff;display:flex;align-items:center;justify-content:center;font-size:.78rem;}
        .ep-kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:.8rem;}
        .ep-kpi,.ep-card{background:var(--surface);border:1px solid var(--border);border-radius:18px;box-shadow:var(--shadow-card);}
        .ep-kpi{padding:1rem 1.2rem;font-size:.8rem;font-weight:600;color:var(--text-secondary);}
        .ep-kpi b{display:block;font-size:1.7rem;margin-top:6px;}
        .ep-card{padding:1.6rem;}
        .ep-done{display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap;background:var(--green-soft);border:1px solid var(--green-border);border-radius:14px;padding:.8rem 1.1rem;font-weight:700;}
        .ep-pdf{display:flex;gap:.7rem;flex-wrap:wrap;margin-bottom:1rem;}
        .ep-h{font-size:1.05rem;font-weight:800;margin-bottom:1.1rem;}
        .ep-tabs,.ep-chips{display:flex;gap:6px;flex-wrap:wrap;}
        .ep-chips{margin-bottom:1.2rem;}
        .ep-chip{padding:.55rem 1.2rem;border-radius:100px;border:1px solid var(--border);background:var(--surface);color:var(--text-secondary);font:inherit;font-size:.84rem;font-weight:700;cursor:pointer;}
        .ep-chip.on{background:var(--accent);border-color:var(--accent);color:#fff;}
        .ep-grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:1rem;margin-bottom:1rem;}
        .ep-field{display:flex;flex-direction:column;gap:6px;font-size:.78rem;font-weight:700;color:var(--text-secondary);}
        .ep-input{box-sizing:border-box;width:100%;height:44px;padding:0 .9rem;border-radius:12px;border:1px solid var(--border);background:var(--surface);color:var(--text-primary);font:inherit;font-size:.88rem;font-weight:400;outline:none;}
        textarea.ep-input{height:90px;padding:.8rem .95rem;resize:vertical;}
        .ep-input:focus{border-color:var(--accent-border);box-shadow:0 0 0 3px var(--accent-soft);}
        .ep-table{width:100%;border-collapse:collapse;}
        .ep-table th{padding:.4rem .4rem .6rem;text-align:left;font-size:.78rem;color:var(--text-muted);}
        .ep-table td{padding:.35rem .4rem;}
        .ep-table tr.bad .ep-input{border-color:var(--red-border);background:var(--red-soft);}
        .ep-del{display:flex;align-items:center;gap:6px;background:none;border:0;border-radius:10px;padding:8px;color:var(--text-muted);cursor:pointer;}
        .ep-del:hover:not(:disabled){background:var(--red-soft);color:var(--red);}
        .ep-del-t{display:none;}
        .ep-add{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;height:46px;margin-top:.9rem;border:1px dashed var(--border-hover);border-radius:12px;background:none;color:var(--text-secondary);font:inherit;font-weight:700;cursor:pointer;}
        .ep-totals{display:grid;grid-template-columns:1fr 320px;gap:1.5rem;}
        .ep-note{font-size:.84rem;line-height:1.8;background:var(--yellow-soft);border:1px solid var(--yellow-border);border-radius:14px;padding:1rem 1.2rem;}
        .ep-note ul{padding-left:1.1rem;}
        .ep-trow{display:flex;justify-content:space-between;align-items:center;gap:1rem;padding:.8rem 0;border-bottom:1px solid var(--border);font-size:.9rem;}
        .ep-trow .ep-input{width:130px;text-align:right;}
        .ep-error,.ep-remarks{background:var(--red-soft);border-radius:10px;padding:.7rem 1rem;font-size:.85rem;color:var(--red);font-weight:600;}
        .ep-bar{position:sticky;bottom:0;z-index:5;display:flex;justify-content:flex-end;align-items:center;gap:.8rem;background:var(--bg);padding:.9rem 0;border-top:1px solid var(--border);}
        .ep-count{margin-right:auto;font-size:.88rem;font-weight:700;color:var(--text-secondary);}
        .ep-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:46px;padding:0 1.5rem;border-radius:12px;border:1px solid var(--border);background:var(--surface);color:var(--text-secondary);font:inherit;font-weight:700;cursor:pointer;}
        .ep-btn.primary{background:var(--accent);border-color:var(--accent);color:#fff;}
        .ep-btn:disabled,.ep-del:disabled{opacity:.4;cursor:not-allowed;}
        .ep-root button:focus-visible{outline:2px solid var(--accent);outline-offset:2px;}
        .ep-spin{animation:ep-rot .8s linear infinite;}
        @keyframes ep-rot{to{transform:rotate(360deg)}}
        .ep-exp{display:flex;justify-content:space-between;gap:1rem;border:1px solid var(--border);border-left:4px solid;border-radius:14px;padding:1rem 1.2rem;margin-bottom:.7rem;}
        .ep-exp-r{text-align:right;font-weight:800;}
        .ep-pill{display:inline-block;margin-top:8px;padding:3px 10px;border-radius:100px;border:1px solid;font-size:.72rem;}
        .ep-empty{padding:3rem 1.5rem;text-align:center;border:1px dashed var(--border);border-radius:16px;color:var(--text-muted);}
        @media(max-width:760px){
          .ep-grid3,.ep-totals{grid-template-columns:1fr;}
          .ep-table,.ep-table tbody{display:block;}
          .ep-table thead{display:none;}
          .ep-table tr{display:grid;gap:.7rem;padding:1rem;margin-bottom:.8rem;border:1px solid var(--border);border-radius:16px;background:var(--surface-2);}
          .ep-table td{display:block;padding:0;min-width:0;}
          .ep-table td::before{content:attr(data-label);display:block;font-size:.76rem;font-weight:700;margin-bottom:5px;}
          .ep-del-t{display:inline;}
          .ep-input{font-size:16px;}
        }
        @media(max-width:640px){
          .ep-root{padding:1.25rem 1rem calc(3rem + env(safe-area-inset-bottom,0px));}
          .ep-kpis{grid-template-columns:1fr 1fr;}
          .ep-kpi:last-child{grid-column:1 / -1;}
          .ep-card{padding:1.2rem;}
          .ep-bar{flex-direction:column-reverse;align-items:stretch;}
          .ep-count{margin:0;text-align:center;}
        }
      `}</style>

      <div className="ep-root">
        <div className="ep-inner">
          <div className="ep-head">
            <div>
              <h1 className="ep-title">Expenses</h1>
              <p className="ep-sub">Claim advances and reimbursements, and follow their approval.</p>
            </div>
            {employeeName && (
              <div className="ep-user">
                <div className="ep-avatar">{employeeName.split(" ").map(w => w[0]).slice(0, 2).join("").toUpperCase()}</div>
                <div>{employeeName}<div className="ep-muted">#{employeeId || "…"}</div></div>
              </div>
            )}
          </div>

          {lastProject !== null && (
            <div className="ep-done" role="status">
              <span>Claim submitted.</span>
              <button className="ep-btn primary" onClick={() => { setPdfProject(lastProject); setActiveTab("history"); setPdfError(""); setPdfOpen(true); }}>Download PDF</button>
            </div>
          )}

          <div className="ep-tabs" role="tablist">
            <button role="tab" aria-selected={activeTab === "overview"} className={`ep-chip ${activeTab === "overview" ? "on" : ""}`} onClick={() => setActiveTab("overview")}>Dashboard</button>
            <button role="tab" aria-selected={activeTab === "submit"} className={`ep-chip ${activeTab === "submit" ? "on" : ""}`} onClick={() => setActiveTab("submit")}>New claim</button>
            <button role="tab" aria-selected={activeTab === "history"} className={`ep-chip ${activeTab === "history" ? "on" : ""}`} onClick={() => setActiveTab("history")}>
              My claims{pendingCount > 0 && ` (${pendingCount} pending)`}
            </button>
          </div>

          {activeTab === "overview" && (
            <Dashboard expenses={expenses} projects={projects} advances={advances} save={saveAdvances} ready={Boolean(employeeId)} />
          )}

          {activeTab === "submit" && (<>
            <div className="ep-card">
              <h2 className="ep-h">Claim details</h2>
              <div className="ep-grid3">
                <label className="ep-field">Project / PO number
                  <select className="ep-input" value={projectCode} onChange={e => setProjectCode(e.target.value)}>
                    <option value="">Select a project</option>
                    {projects.map(p => <option key={p.id} value={p.code}>{p.code} · {p.name}</option>)}
                    <option value="OTHER">Other / no project</option>
                  </select>
                </label>
                <label className="ep-field">Expense period from
                  <input type="date" className="ep-input" value={periodFrom} onChange={e => setPeriodFrom(e.target.value)} />
                </label>
                <label className="ep-field">Expense period to
                  <input type="date" className="ep-input" value={periodTo} min={periodFrom || undefined} onChange={e => setPeriodTo(e.target.value)} />
                </label>
              </div>
              {received > 0 && (
                <div className="ep-done" style={{ marginBottom: "1rem" }}>
                  <span>Advance received: {money(received)}</span>
                  <span>Already claimed: {money(used)}</span>
                  <span>Advance left: {money(left)}</span>
                </div>
              )}
              <label className="ep-field">Business purpose
                <textarea className="ep-input" value={businessPurpose} onChange={e => setBusinessPurpose(e.target.value)} placeholder="Describe the business purpose of these expenses" />
              </label>
            </div>

            <div className="ep-card">
              <h2 className="ep-h">Expense items</h2>
              <table className="ep-table">
                <thead>
                  <tr><th>Date</th><th>Description</th><th>Category</th><th>Amount (₹)</th><th /></tr>
                </thead>
                <tbody>
                  {rows.map(row => (
                    <tr key={row.id} className={showErrors && isTouched(row) && !isComplete(row) ? "bad" : ""}>
                      <td data-label="Date"><input type="date" className="ep-input" aria-label="Date" value={row.date} onChange={e => updateRow(row.id, "date", e.target.value)} /></td>
                      <td data-label="Description" style={{ width: "40%" }}><input className="ep-input" aria-label="Description" value={row.description} onChange={e => updateRow(row.id, "description", e.target.value)} placeholder="Route, vendor or purpose" /></td>
                      <td data-label="Category">
                        <select className="ep-input" aria-label="Category" value={row.category} onChange={e => updateRow(row.id, "category", e.target.value)}>
                          {CATEGORIES.map(c => <option key={c}>{c}</option>)}
                        </select>
                      </td>
                      <td data-label="Amount (₹)"><input className="ep-input" aria-label="Amount in rupees" inputMode="decimal" value={row.cost} onChange={e => updateRow(row.id, "cost", e.target.value)} placeholder="0.00" /></td>
                      <td>
                        <button className="ep-del" aria-label="Remove item" disabled={rows.length === 1} onClick={() => removeRow(row.id)}>
                          <X size={16} /><span className="ep-del-t">Remove item</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <button className="ep-add" onClick={() => setRows(prev => [...prev, emptyRow()])}><Plus size={16} /> Add another item</button>
            </div>

            <div className="ep-card">
              <h2 className="ep-h">Summary</h2>
              <div className="ep-totals">
                <div className="ep-note">
                  <b>Before you submit</b>
                  <ul>
                    <li>Attach all original receipts to the physical expense form.</li>
                    <li>Mileage reimbursement for a personal car is <strong>₹7.5 per km</strong>.</li>
                    <li>Claims submitted without bills may not be processed.</li>
                    <li>Submit within <strong>30 days</strong> of incurring the expense.</li>
                  </ul>
                </div>
                <div>
                  <div className="ep-trow"><span>Subtotal</span><b>{money(subtotal)}</b></div>
                  <label className="ep-trow">Less advance received (₹)
                    <input className="ep-input" inputMode="decimal" value={cashAdvance} onChange={e => setCashAdvance(e.target.value)} />
                  </label>
                  <div className="ep-trow"><b>{reimbursement < 0 ? "To return to company" : "Total reimbursement"}</b><b style={{ color: "var(--green)", fontSize: "1.3rem" }}>{money(Math.abs(reimbursement))}</b></div>
                </div>
              </div>
            </div>

            {submitError && <div className="ep-error" role="alert"><AlertTriangle size={16} /> {submitError}</div>}

            <div className="ep-bar">
              <span className="ep-count">{readyRows.length} {itemWord} ready · {money(readyTotal)}</span>
              <button className="ep-btn" onClick={() => setDialog("clear")} disabled={submitting || !rows.some(isTouched)}>Clear items</button>
              <button className="ep-btn primary" disabled={submitting} onClick={reviewClaim}>
                {submitting ? <><Loader2 size={16} className="ep-spin" /> Submitting…</> : "Review and submit"}
              </button>
            </div>
          </>)}

          {activeTab === "history" && (
            <div className="ep-card">
              <h2 className="ep-h">My claims</h2>
              {claimable.length > 0 && (
                <div className="ep-pdf">
                  <button className="ep-btn primary" onClick={() => { setPdfError(""); setPdfOpen(true); }}>Download PDF</button>
                </div>
              )}
              <div className="ep-chips">
                {FILTERS.map(f => (
                  <button key={f} className={`ep-chip ${histFilter === f ? "on" : ""}`} onClick={() => setHistFilter(f)}>{f}</button>
                ))}
              </div>
              {loadingExp ? <div className="ep-empty">Loading…</div>
                : filtered.length === 0 ? (
                  <div className="ep-empty">
                    {histFilter === "All" ? "No claims yet. Submit your first one from the New claim tab." : `No ${histFilter.toLowerCase()} claims.`}
                  </div>
                ) : filtered.map(e => {
                  const color = STATUS_TONE[e.status];
                  return (
                    <div className="ep-exp" key={e.id} style={{ borderLeftColor: `var(--${color})` } as CSSProperties}>
                      <div>
                        <b>{e.description}</b>
                        <div className="ep-muted">{fmt(e.date)} · {e.category}{e.projectCode && ` · ${e.projectCode}`}</div>
                        <div className="ep-muted">Submitted {fmt(e.submittedOn)}</div>
                        {e.remarks && <div className="ep-remarks">Remarks: {e.remarks}</div>}
                      </div>
                      <div className="ep-exp-r">
                        ₹{e.amount.toLocaleString("en-IN")}<br />
                        <span className="ep-pill" style={tone(color)}>{e.status}</span>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog open={pdfOpen} title="Download expense PDF" confirmLabel="Download PDF" cancelLabel="Cancel"
        onCancel={() => setPdfOpen(false)} onConfirm={downloadPdf}>
        <div style={{ display: "grid", gap: ".8rem" }}>
          <label className="ep-field">Project
            <select className="ep-input" value={selectedCode} onChange={e => { setPdfProject(e.target.value); setPdfAdvance(null); setStartDate(null); setEndDate(null); setSite(""); setCustomer(""); }}>
              {claimedCodes.map(c => <option key={c} value={c}>{c ? `${c} ${nameOf(c)}` : "No project"}</option>)}
            </select>
          </label>
          <label className="ep-field">Customer name
            <input className="ep-input" value={customer} onChange={e => setCustomer(e.target.value)} />
          </label>
          <label className="ep-field">Site location
            <input className="ep-input" value={site} onChange={e => setSite(e.target.value)} />
          </label>
          <label className="ep-field">Expenses from
            <input type="date" className="ep-input" value={start} onChange={e => setStartDate(e.target.value)} />
          </label>
          <label className="ep-field">Expenses to
            <input type="date" className="ep-input" value={end} min={start || undefined} onChange={e => setEndDate(e.target.value)} />
          </label>
          <label className="ep-field">HOD name
            <input className="ep-input" value={hod} onChange={e => setHod(e.target.value)} />
          </label>
          <label className="ep-field">Supervisor name
            <input className="ep-input" value={supervisor} onChange={e => setSupervisor(e.target.value)} />
          </label>
          <label className="ep-field">Advance received from company (₹)
            <input className="ep-input" inputMode="decimal" placeholder="0" value={advanceText} onChange={e => setPdfAdvance(e.target.value)} />
          </label>
          <div aria-live="polite">
            <div className="cd-total"><span>Total expenses</span><span>{money(pdfTotal)}</span></div>
            <div className="cd-total"><span>Less advance</span><span>{money(toAmount(advanceText))}</span></div>
            <div className="cd-total"><span>{pdfBalance < 0 ? "To return to company" : "Payable to you"}</span><span>{money(Math.abs(pdfBalance))}</span></div>
          </div>
          {pdfError && <div className="ep-error" role="alert">{pdfError}</div>}
        </div>
      </ConfirmDialog>

      <ConfirmDialog open={dialog === "submit"} title="Submit this claim?" confirmLabel="Submit claim"
        onCancel={() => setDialog(null)} onConfirm={handleSubmit}>
        <ul className="cd-list">
          {readyRows.map(r => (
            <li key={r.id}>
              <span>{r.description}<small>{fmt(r.date)}, {r.category}</small></span>
              <strong>{money(toAmount(r.cost))}</strong>
            </li>
          ))}
        </ul>
        <div className="cd-total"><span>Total for {projectCode || "no project"}</span><span>{money(readyTotal)}</span></div>
        <p>Please check that your original receipts are attached to the expense form.</p>
      </ConfirmDialog>

      <ConfirmDialog open={dialog === "clear"} title="Clear all items?" confirmLabel="Clear items" danger
        onCancel={() => setDialog(null)}
        onConfirm={() => { setRows([emptyRow()]); setShowErrors(false); setSubmitError(""); setDialog(null); }}>
        <p>The items you have typed will be removed.</p>
      </ConfirmDialog>
    </>
  );
}
