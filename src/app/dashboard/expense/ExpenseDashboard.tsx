// src/app/dashboard/expense/Dashboard.tsx
"use client";

import { useEffect, useState } from "react";
import ConfirmDialog from "./ConfirmDialog";

export interface Advance { id: string; projectCode: string; date: string; amount: number; }

// Saved in this browser only, until there is a database table and API for advances
export function useAdvances(employeeId: string) {
  const [advances, setAdvances] = useState<Advance[]>([]);
  const key = `advances:${employeeId}`;

  useEffect(() => {
    if (!employeeId) return;
    try { setAdvances(JSON.parse(localStorage.getItem(key) || "[]")); } catch { setAdvances([]); }
  }, [employeeId, key]);

  function save(next: Advance[]) {
    setAdvances(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch {}
  }
  return { advances, save };
}

const money = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

interface Props {
  expenses: { projectCode?: string; amount: number; status: string }[];
  projects: { code: string; name: string }[];
  advances: Advance[];
  save: (next: Advance[]) => void;
  ready: boolean;
}

export default function Dashboard({ expenses, projects, advances, save, ready }: Props) {
  const [project, setProject] = useState("");
  const [date, setDate] = useState("");
  const [amount, setAmount] = useState("");
  const [removeId, setRemoveId] = useState<string | null>(null);

  const live = expenses.filter(e => e.status !== "Rejected");
  const sum = (list: { amount: number }[]) => list.reduce((a, x) => a + x.amount, 0);
  const nameOf = (code: string) => projects.find(p => p.code === code)?.name || "";
  const label = (code: string) => code ? `${code} ${nameOf(code)}` : "No project";
  const codes = [...new Set([...live.map(e => e.projectCode || ""), ...advances.map(a => a.projectCode)])].sort();
  const balance = sum(advances) - sum(live);
  const valid = Boolean(date) && Number(amount) > 0;

  function add() {
    save([...advances, { id: Date.now().toString(36), projectCode: project, date, amount: Number(amount) }]);
    setAmount(""); setDate("");
  }

  return (
    <>
      <div className="ep-kpis">
        <div className="ep-kpi">Advance received<b>{money(sum(advances))}</b></div>
        <div className="ep-kpi">Spent<b>{money(sum(live))}</b></div>
        <div className="ep-kpi">{balance >= 0 ? "Advance in hand" : "Company owes you"}<b style={{ color: balance >= 0 ? "var(--green)" : "var(--red)" }}>{money(Math.abs(balance))}</b></div>
      </div>

      <div className="ep-card">
        <h2 className="ep-h">Project-wise details</h2>
        {codes.length === 0 ? <div className="ep-empty">Add an advance or submit a claim to see projects here.</div> : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", minWidth: 560, borderCollapse: "collapse", fontSize: ".86rem" }}>
              <thead>
                <tr>{["Project", "Advance", "Approved", "Pending", "Balance"].map(h => <th key={h} style={{ textAlign: "left", padding: 8 }}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {codes.map(code => {
                  const adv = sum(advances.filter(a => a.projectCode === code));
                  const spent = live.filter(e => (e.projectCode || "") === code);
                  const bal = adv - sum(spent);
                  const cells = [
                    label(code), money(adv),
                    money(sum(spent.filter(e => e.status === "Approved"))),
                    money(sum(spent.filter(e => e.status === "Pending"))),
                    `${money(Math.abs(bal))} ${bal > 0 ? "in hand" : bal < 0 ? "due to you" : ""}`,
                  ];
                  return <tr key={code}>{cells.map((c, i) => <td key={i} style={{ padding: 8, borderTop: "1px solid var(--border)" }}>{c}</td>)}</tr>;
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="ep-card">
        <h2 className="ep-h">Advances received from company</h2>
        <div className="ep-grid3">
          <label className="ep-field">Project
            <select className="ep-input" value={project} onChange={e => setProject(e.target.value)}>
              <option value="">No project</option>
              <option value="OTHER">Other / no project</option>
              {projects.map(p => <option key={p.code} value={p.code}>{p.code} {p.name}</option>)}
            </select>
          </label>
          <label className="ep-field">Date received
            <input type="date" className="ep-input" value={date} onChange={e => setDate(e.target.value)} />
          </label>
          <label className="ep-field">Amount (₹)
            <input type="number" min="0" className="ep-input" value={amount} onChange={e => setAmount(e.target.value)} />
          </label>
        </div>
        <button className="ep-btn primary" disabled={!valid || !ready} onClick={add}>Add advance</button>
        {advances.map(a => (
          <div className="ep-trow" key={a.id}>
            <span>{a.date}, {label(a.projectCode)}</span>
            <span><b>{money(a.amount)}</b> <button className="ep-chip" onClick={() => setRemoveId(a.id)}>Remove</button></span>
          </div>
        ))}
      </div>

      <ConfirmDialog open={removeId !== null} title="Remove this advance?" confirmLabel="Remove" danger
        onCancel={() => setRemoveId(null)}
        onConfirm={() => { save(advances.filter(a => a.id !== removeId)); setRemoveId(null); }}>
        <p>It will no longer count in your balance.</p>
      </ConfirmDialog>
    </>
  );
}
