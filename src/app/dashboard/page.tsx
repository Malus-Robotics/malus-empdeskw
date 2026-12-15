// src/app/dashboard/page.tsx
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { ArrowRight, Check, Loader2, Play, Plus, Search, Square, X } from "lucide-react";
import LeaveCalendar from "@/components/LeaveCalendar";

interface HistoryItem {
  date: string; clockIn: string; clockOut: string;
  duration: string; projectName: string; projectCode: string; timesheet: string;
}
interface Project { id: string; code: string; name: string; client?: string; }
interface Announcement { id: string; title: string; body: string; date: string; type: string; }

const TYPE_CFG: Record<string, { color: string; bg: string; label: string }> = {
  holiday: { color: "var(--green)",  bg: "var(--green-soft)",  label: "Holiday" },
  alert:   { color: "var(--orange)", bg: "var(--orange-soft)", label: "Alert" },
  info:    { color: "var(--accent)", bg: "var(--accent-soft)", label: "Info" },
  urgent:  { color: "var(--red)",    bg: "var(--red-soft)",    label: "Urgent" },
};

const draftKey = (id: string) => `ws-draft:${id}`;

const formatClock = (sec: number) =>
  [Math.floor(sec / 3600), Math.floor((sec % 3600) / 60), sec % 60]
    .map(n => String(n).padStart(2, "0")).join(":");

const formatMins = (mins: number) => `${Math.floor(mins / 60)}h ${mins % 60}m`;

const shortTime = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export default function Dashboard() {
  const router = useRouter();

  const [employeeId,     setEmployeeId]     = useState("");
  const [employeeName,   setEmployeeName]   = useState("");
  const [status,         setStatus]         = useState<"IN" | "OUT" | "">("");
  const [clockInTime,    setClockInTime]    = useState<string | null>(null);
  const [seconds,        setSeconds]        = useState(0);
  const [loading,        setLoading]        = useState(false);
  const [loadError,      setLoadError]      = useState(false);

  const [projects,       setProjects]       = useState<Project[]>([]);
  const [picked,         setPicked]         = useState<Project[]>([]);
  const [notes,          setNotes]          = useState<Record<string, string>>({});
  const [generalNote,    setGeneralNote]    = useState("");
  const [pickerOpen,     setPickerOpen]     = useState(false);
  const [search,         setSearch]         = useState("");
  const [confirmOut,     setConfirmOut]     = useState(false);
  const [draftLoaded,    setDraftLoaded]    = useState(false);

  const [history,        setHistory]        = useState<HistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [announcements,  setAnnouncements]  = useState<Announcement[]>([]);
  const [now,            setNow]            = useState<Date | null>(null);

  const isActive = status === "IN";

  // set after mount so server and client markup match
  useEffect(() => { setNow(new Date()); }, []);

  useEffect(() => {
    async function init() {
      try {
        const me = await (await fetch("/api/me")).json();
        if (!me.employeeId) { setLoadError(true); return; }
        setEmployeeId(me.employeeId);
        if (me.name) setEmployeeName(me.name);

        const statusRes = await fetch("/api/attendance/status", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ employeeId: me.employeeId }),
        });
        if (!statusRes.ok) { setLoadError(true); return; }
        const statusData = await statusRes.json();
        setStatus(statusData.status);
        setClockInTime(statusData.clockInTime);

        // these three load independently: one failing does not block the others
        fetch("/api/projects")
          .then(r => r.json())
          .then(d => setProjects(d.projects || []))
          .catch(() => toast.error("Could not load projects"));
        fetch("/api/announcements")
          .then(r => (r.ok ? r.json() : null))
          .then(d => { if (Array.isArray(d?.announcements)) setAnnouncements(d.announcements); })
          .catch(() => {});
        fetchHistory(me.employeeId);
      } catch {
        setLoadError(true);
      }
    }
    init();
  }, []);

  async function fetchHistory(id: string) {
    setLoadingHistory(true);
    try {
      const data = await (await fetch(`/api/attendance/history?employeeId=${id}`)).json();
      if (Array.isArray(data)) setHistory(data);
    } catch { /* keep what is already on screen */ }
    finally { setLoadingHistory(false); }
  }

  // live timer
  useEffect(() => {
    if (!isActive || !clockInTime) return;
    const tick = () =>
      setSeconds(Math.max(0, Math.floor((Date.now() - new Date(clockInTime).getTime()) / 1000)));
    tick();
    const iv = setInterval(tick, 1000);
    return () => clearInterval(iv);
  }, [isActive, clockInTime]);

  // restore the unsaved projects and notes after a refresh
  useEffect(() => {
    if (!isActive || !employeeId || !clockInTime || draftLoaded) return;
    try {
      const d = JSON.parse(localStorage.getItem(draftKey(employeeId)) || "null");
      // only restore a draft that belongs to this session
      if (d && Math.abs(d.startedAt - new Date(clockInTime).getTime()) < 60_000) {
        setPicked(d.picked || []);
        setNotes(d.notes || {});
        setGeneralNote(d.generalNote || "");
      }
    } catch { /* storage unavailable */ }
    setDraftLoaded(true);
  }, [isActive, employeeId, clockInTime, draftLoaded]);

  useEffect(() => {
    if (!draftLoaded || !isActive || !employeeId || !clockInTime) return;
    try {
      localStorage.setItem(draftKey(employeeId), JSON.stringify({
        startedAt: new Date(clockInTime).getTime(), picked, notes, generalNote,
      }));
    } catch { /* storage unavailable */ }
  }, [draftLoaded, isActive, employeeId, clockInTime, picked, notes, generalNote]);

  function toggleProject(p: Project) {
    setConfirmOut(false);
    setPicked(list =>
      list.some(x => x.id === p.id) ? list.filter(x => x.id !== p.id) : [...list, p]
    );
  }

  // one project: plain note (same as before). Several: one "CODE: note" line each.
  function buildTimesheet() {
    const lines = picked
      .map(p => {
        const note = (notes[p.id] || "").trim();
        if (!note) return "";
        return picked.length > 1 ? `${p.code}: ${note}` : note;
      })
      .filter(Boolean);
    if (generalNote.trim()) lines.push(generalNote.trim());
    return lines.join("\n");
  }

  async function send(action: "CLOCK_IN" | "CLOCK_OUT") {
    if (action === "CLOCK_OUT" && picked.length === 0 && !confirmOut) {
      setConfirmOut(true);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeId,
          action,
          timesheet: buildTimesheet(),
          projectName: picked.map(p => p.name).join(", "),
          projectCode: picked.map(p => p.code).join(", "),
          // structured copy, for when the backend stores projects separately
          projects: picked.map(p => ({ id: p.id, code: p.code, note: (notes[p.id] || "").trim() })),
        }),
      });
      const data = await res.json();
      if (!data.success) { toast.error(data.error || "Something went wrong"); return; }

      setStatus(data.status);
      setConfirmOut(false);
      setPickerOpen(false);
      setPicked([]);
      setNotes({});
      setGeneralNote("");
      setSeconds(0);
      try { localStorage.removeItem(draftKey(employeeId)); } catch { /* ignore */ }

      if (action === "CLOCK_IN") {
        setClockInTime(data.clockInTime || new Date().toISOString());
        setDraftLoaded(true);
        toast.success("Session started");
      } else {
        setClockInTime(null);
        setDraftLoaded(false);
        toast.success("Session saved");
        fetchHistory(employeeId);
      }
    } catch {
      toast.error("Could not reach the server. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const q = search.trim().toLowerCase();
  const filtered = projects.filter(p =>
    [p.code, p.name, p.client || ""].some(v => v.toLowerCase().includes(q))
  );

  const todayItems = now ? history.filter(i => i.date === now.toLocaleDateString()) : [];
  const completedMins = todayItems.reduce((sum, i) => {
    const m = i.duration.match(/(\d+)h\s*(\d+)m/);
    return m ? sum + Number(m[1]) * 60 + Number(m[2]) : sum;
  }, 0);
  const todayMins = completedMins + (isActive ? Math.floor(seconds / 60) : 0);

  const hour = now?.getHours();
  const greeting =
    hour === undefined ? "Welcome" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const firstName = employeeName.split(" ")[0];
  const todayStr = now
    ? new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long" }).format(now)
    : "";

  return (
    <>
      <style>{`
        .ws-root{min-height:100vh;background:var(--bg);color:var(--text-primary);font-family:var(--font-jakarta),system-ui,sans-serif;padding:2rem 1.5rem 4rem;}
        .ws-root *,.ws-root *::before,.ws-root *::after{box-sizing:border-box;}
        .ws-root button,.ws-root input,.ws-root textarea{font-family:inherit;}
        .ws-root button:focus-visible{outline:2px solid var(--accent);outline-offset:2px;}
        .ws-inner{max-width:1140px;margin:0 auto;display:flex;flex-direction:column;gap:1.25rem;}

        .ws-title{margin:0;font-size:1.7rem;font-weight:800;letter-spacing:-0.03em;}
        .ws-sub{margin:4px 0 0;font-size:0.9rem;color:var(--text-muted);}

        .ws-main{display:grid;grid-template-columns:minmax(0,1fr) 360px;gap:1.25rem;align-items:start;}
        .ws-col{display:flex;flex-direction:column;gap:1.25rem;min-width:0;}
        .ws-card{background:var(--surface);border:1px solid var(--border);border-radius:20px;padding:1.4rem;box-shadow:var(--shadow-card);}
        .ws-h{display:flex;align-items:center;justify-content:space-between;gap:0.8rem;margin:0 0 1rem;font-size:1.02rem;font-weight:800;}
        .ws-muted{font-size:0.8rem;font-weight:600;color:var(--text-muted);}

        /* session */
        .ws-session{display:flex;align-items:center;justify-content:space-between;gap:1.25rem;flex-wrap:wrap;}
        .ws-session.on{background:var(--timer-bg);border-color:var(--timer-border);}
        .ws-state{display:flex;align-items:center;gap:8px;font-size:0.82rem;font-weight:700;color:var(--text-muted);}
        .ws-state i{width:8px;height:8px;border-radius:50%;background:currentColor;}
        .ws-session.on .ws-state{color:var(--green);}
        .ws-timer{font-size:3rem;font-weight:800;letter-spacing:-0.03em;line-height:1.1;margin:6px 0;font-variant-numeric:tabular-nums;}
        .ws-big{display:flex;align-items:center;justify-content:center;gap:10px;height:56px;min-width:190px;padding:0 1.6rem;border-radius:14px;border:1px solid transparent;font-size:0.95rem;font-weight:800;cursor:pointer;background:var(--accent);color:#fff;}
        .ws-big:hover:not(:disabled){background:var(--accent-hover);}
        .ws-big.out{background:var(--orange);}
        .ws-big.out:hover:not(:disabled){filter:brightness(1.07);}
        .ws-big:disabled{opacity:0.45;cursor:not-allowed;}
        .ws-warn{flex-basis:100%;display:flex;align-items:center;justify-content:space-between;gap:0.8rem;flex-wrap:wrap;padding:0.75rem 0.9rem;border-radius:12px;background:var(--orange-soft);border:1px solid var(--orange-border);font-size:0.85rem;font-weight:600;}

        .ws-link{background:none;border:none;padding:0;cursor:pointer;color:var(--accent);font-size:0.8rem;font-weight:700;display:inline-flex;align-items:center;gap:5px;}

        /* projects */
        .ws-proj-card{border:1px solid var(--border);border-radius:14px;padding:0.85rem;margin-bottom:0.7rem;background:var(--surface-2);}
        .ws-proj-top{display:flex;align-items:flex-start;gap:0.6rem;margin-bottom:0.6rem;}
        .ws-proj-name{font-size:0.9rem;font-weight:700;}
        .ws-proj-meta{font-size:0.74rem;font-weight:600;color:var(--accent);margin-top:2px;}
        .ws-x{margin-left:auto;display:flex;padding:6px;border-radius:8px;border:none;background:none;color:var(--text-muted);cursor:pointer;}
        .ws-x:hover{color:var(--red);background:var(--red-soft);}
        .ws-ta{width:100%;min-height:68px;resize:vertical;padding:0.7rem 0.85rem;border-radius:10px;border:1px solid var(--border);background:var(--surface);color:var(--text-primary);font-size:0.86rem;line-height:1.55;outline:none;}
        .ws-ta:focus,.ws-search:focus-within{border-color:var(--accent-border);box-shadow:0 0 0 3px var(--accent-soft);}
        .ws-add{width:100%;display:flex;align-items:center;justify-content:center;gap:8px;padding:0.8rem;border-radius:12px;border:1px dashed var(--border-hover);background:none;color:var(--accent);font-size:0.86rem;font-weight:700;cursor:pointer;}
        .ws-add:hover{background:var(--accent-soft);border-color:var(--accent-border);}
        .ws-picker{border:1px solid var(--border-hover);border-radius:14px;overflow:hidden;}
        .ws-search{display:flex;align-items:center;gap:8px;padding:0.7rem 0.85rem;border-bottom:1px solid var(--border);color:var(--text-muted);}
        .ws-search input{flex:1;min-width:0;border:none;outline:none;background:transparent;color:var(--text-primary);font-size:0.88rem;}
        .ws-options{max-height:260px;overflow-y:auto;}
        .ws-option{width:100%;display:flex;align-items:center;gap:0.75rem;padding:0.7rem 0.85rem;border:none;background:none;color:var(--text-primary);text-align:left;cursor:pointer;}
        .ws-option:hover{background:var(--surface-2);}
        .ws-option[aria-pressed="true"]{background:var(--accent-soft);}
        .ws-box{width:20px;height:20px;flex-shrink:0;border-radius:6px;border:2px solid var(--border-hover);display:flex;align-items:center;justify-content:center;}
        .ws-option[aria-pressed="true"] .ws-box{background:var(--accent);border-color:var(--accent);color:#fff;}
        .ws-picker-foot{display:flex;justify-content:space-between;align-items:center;padding:0.65rem 0.85rem;border-top:1px solid var(--border);}
        .ws-label{display:block;font-size:0.8rem;font-weight:700;color:var(--text-secondary);margin:1rem 0 6px;}

        /* activity */
        .ws-row{display:flex;justify-content:space-between;gap:1rem;padding:0.8rem 0;border-top:1px solid var(--border);}
        .ws-row-main{min-width:0;}
        .ws-row-name{font-size:0.88rem;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
        .ws-tags{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px;}
        .ws-tag{font-size:0.7rem;font-weight:700;color:var(--accent);background:var(--accent-soft);border-radius:100px;padding:2px 8px;}
        .ws-dur{font-size:0.88rem;font-weight:800;text-align:right;flex-shrink:0;}
        .ws-empty{padding:1.5rem;text-align:center;border:1px dashed var(--border);border-radius:14px;color:var(--text-muted);font-size:0.86rem;}

        /* announcements */
        .ws-ann{border-left:3px solid;padding:0.1rem 0 0.1rem 0.8rem;margin-top:0.9rem;}
        .ws-ann-title{font-size:0.86rem;font-weight:800;}
        .ws-ann-text{font-size:0.82rem;line-height:1.55;color:var(--text-secondary);margin:4px 0;}
        .ws-badge{display:inline-block;font-size:0.68rem;font-weight:700;border-radius:100px;padding:2px 8px;margin-right:8px;}

        .ws-spin{animation:ws-rot .8s linear infinite;}
        @keyframes ws-rot{to{transform:rotate(360deg)}}

        @media(max-width:900px){ .ws-main{grid-template-columns:minmax(0,1fr);} }
        @media(max-width:560px){
          .ws-root{padding:1.1rem 0.85rem 3rem;}
          .ws-card{padding:1.1rem;}
          .ws-big{width:100%;}
          .ws-timer{font-size:2.6rem;}
          .ws-ta,.ws-search input{font-size:16px;} /* stops iOS zoom on focus */
        }
      `}</style>

      <div className="ws-root">
        <div className="ws-inner">
          <header>
            <h1 className="ws-title">{greeting}{firstName ? `, ${firstName}` : ""}</h1>
            <p className="ws-sub">
              {todayStr || "Your workspace"}{employeeId ? ` · #${employeeId}` : ""}
            </p>
          </header>

          <div className="ws-main">
            <div className="ws-col">

              {/* SESSION: timer and the one main action */}
              <section className={`ws-card ws-session ${isActive ? "on" : ""}`}>
                <div>
                  <div className="ws-state">
                    <i />
                    {loadError ? "Could not load your status"
                      : !status ? "Loading…"
                      : isActive && clockInTime ? `Working since ${shortTime(clockInTime)}`
                      : "Not clocked in"}
                  </div>
                  <div className="ws-timer">{formatClock(isActive ? seconds : 0)}</div>
                  <div className="ws-muted">Today: {formatMins(todayMins)}</div>
                </div>

                {loadError ? (
                  <button className="ws-big" onClick={() => window.location.reload()}>Try again</button>
                ) : (
                  <button
                    className={`ws-big ${isActive ? "out" : ""}`}
                    disabled={loading || !status}
                    onClick={() => send(isActive ? "CLOCK_OUT" : "CLOCK_IN")}
                  >
                    {loading ? <Loader2 size={18} className="ws-spin" />
                      : isActive ? <Square size={16} /> : <Play size={18} />}
                    {isActive ? "Clock out" : "Clock in"}
                  </button>
                )}

                {isActive && confirmOut && (
                  <div className="ws-warn" role="alert">
                    <span>No project added. Add one below, or clock out without it.</span>
                    <button className="ws-link" disabled={loading} onClick={() => send("CLOCK_OUT")}>
                      Clock out anyway
                    </button>
                  </div>
                )}
              </section>

              {/* PROJECTS: add as many as needed */}
              {isActive && (
                <section className="ws-card">
                  <h2 className="ws-h">
                    Projects in this session
                    <span className="ws-muted">{picked.length} added</span>
                  </h2>

                  {picked.map(p => (
                    <div className="ws-proj-card" key={p.id}>
                      <div className="ws-proj-top">
                        <div>
                          <div className="ws-proj-name">{p.name}</div>
                          <div className="ws-proj-meta">{p.code}{p.client ? ` · ${p.client}` : ""}</div>
                        </div>
                        <button className="ws-x" aria-label={`Remove ${p.name}`} onClick={() => toggleProject(p)}>
                          <X size={16} />
                        </button>
                      </div>
                      <textarea
                        className="ws-ta"
                        aria-label={`Work done on ${p.name}`}
                        placeholder="What did you work on?"
                        value={notes[p.id] || ""}
                        onChange={e => setNotes(n => ({ ...n, [p.id]: e.target.value }))}
                      />
                    </div>
                  ))}

                  {pickerOpen ? (
                    <div className="ws-picker" onKeyDown={e => e.key === "Escape" && setPickerOpen(false)}>
                      <div className="ws-search">
                        <Search size={15} />
                        <input
                          autoFocus
                          aria-label="Search projects"
                          placeholder="Search by code, name or client"
                          value={search}
                          onChange={e => setSearch(e.target.value)}
                        />
                      </div>
                      <div className="ws-options">
                        {filtered.length === 0 ? (
                          <div className="ws-empty" style={{ border: "none" }}>
                            {projects.length === 0 ? "No active projects found." : "No project matches your search."}
                          </div>
                        ) : filtered.map(p => {
                          const on = picked.some(x => x.id === p.id);
                          return (
                            <button type="button" className="ws-option" key={p.id} aria-pressed={on} onClick={() => toggleProject(p)}>
                              <span className="ws-box">{on && <Check size={13} strokeWidth={3} />}</span>
                              <span>
                                <span className="ws-proj-name">{p.name}</span>
                                <span className="ws-proj-meta" style={{ display: "block" }}>
                                  {p.code}{p.client ? ` · ${p.client}` : ""}
                                </span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      <div className="ws-picker-foot">
                        <span className="ws-muted">Tick all that apply</span>
                        <button className="ws-link" onClick={() => setPickerOpen(false)}>Done</button>
                      </div>
                    </div>
                  ) : (
                    <button className="ws-add" onClick={() => { setSearch(""); setPickerOpen(true); }}>
                      <Plus size={16} /> {picked.length ? "Add another project" : "Add project"}
                    </button>
                  )}

                  <label className="ws-label" htmlFor="ws-general">
                    {picked.length ? "Other notes (optional)" : "What are you working on?"}
                  </label>
                  <textarea
                    id="ws-general"
                    className="ws-ta"
                    value={generalNote}
                    onChange={e => setGeneralNote(e.target.value)}
                  />
                  <p className="ws-muted" style={{ margin: "8px 0 0" }}>
                    Kept as a draft on this device and saved when you clock out.
                  </p>
                </section>
              )}

              {/* RECENT ACTIVITY */}
              <section className="ws-card">
                <h2 className="ws-h">
                  <span>
                    Recent activity{" "}
                    {loadingHistory && <Loader2 size={14} className="ws-spin" />}
                  </span>
                  {history.length > 0 && (
                    <button className="ws-link" onClick={() => router.push("/dashboard/history")}>
                      View all ({history.length}) <ArrowRight size={14} />
                    </button>
                  )}
                </h2>

                {history.length === 0 ? (
                  <div className="ws-empty">
                    {loadingHistory ? "Loading sessions…" : "No sessions yet. Your first clock-in will show up here."}
                  </div>
                ) : history.slice(0, 5).map((item, idx) => (
                  <div className="ws-row" key={idx}>
                    <div className="ws-row-main">
                      <div className="ws-row-name" title={item.projectName}>{item.projectName || "No project"}</div>
                      <div className="ws-muted">{item.date} · {item.clockIn} to {item.clockOut}</div>
                      {item.projectCode && (
                        <div className="ws-tags">
                          {item.projectCode.split(",").map(c => <span className="ws-tag" key={c}>{c.trim()}</span>)}
                        </div>
                      )}
                    </div>
                    <div className="ws-dur">{item.duration}</div>
                  </div>
                ))}
              </section>
            </div>

            <div className="ws-col">
              <LeaveCalendar />

              <section className="ws-card">
                <h2 className="ws-h" style={{ margin: 0 }}>Announcements</h2>
                {announcements.length === 0 ? (
                  <p className="ws-muted">No announcements right now.</p>
                ) : announcements.map(a => {
                  const cfg = TYPE_CFG[a.type] || TYPE_CFG.info;
                  return (
                    <article className="ws-ann" key={a.id} style={{ borderColor: cfg.color }}>
                      <div className="ws-ann-title">{a.title}</div>
                      <div className="ws-ann-text">{a.body}</div>
                      <span className="ws-badge" style={{ color: cfg.color, background: cfg.bg }}>{cfg.label}</span>
                      <span className="ws-muted">
                        {new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short" }).format(new Date(a.date))}
                      </span>
                    </article>
                  );
                })}
              </section>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
