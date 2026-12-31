"use client";

import { useEffect, useRef, type ReactNode } from "react";

interface Props {
  open: boolean;
  title: string;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children: ReactNode;
}

export default function ConfirmDialog({
  open, title, confirmLabel, cancelLabel = "Go back",
  danger, onConfirm, onCancel, children,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  // Native <dialog> gives focus trapping and Esc to close
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="cd"
      aria-labelledby="cd-title"
      onCancel={(e) => { e.preventDefault(); onCancel(); }}
      onClick={(e) => { if (e.target === e.currentTarget) onCancel(); }}
    >
      <style>{`
        .cd{margin:auto;padding:0;width:min(480px,calc(100vw - 2rem));max-height:85dvh;border:1px solid var(--border);border-radius:20px;background:var(--surface);color:var(--text-primary);font-family:inherit;}
        .cd[open]{animation:cd-in .18s ease-out;}
        .cd::backdrop{background:rgba(10,12,20,.55);backdrop-filter:blur(3px);}
        .cd-body{padding:1.5rem;}
        .cd h2{margin:0 0 .9rem;font-size:1.15rem;font-weight:800;}
        .cd-bar{display:flex;justify-content:flex-end;gap:.7rem;margin-top:1.3rem;}
        .cd-btn{height:44px;padding:0 1.3rem;border-radius:12px;border:1px solid var(--border);background:var(--surface);color:var(--text-primary);font:700 .88rem inherit;font-family:inherit;cursor:pointer;}
        .cd-btn.go{background:var(--accent);border-color:var(--accent);color:#fff;}
        .cd-btn.danger{background:var(--red);border-color:var(--red);color:#fff;}
        .cd-list{list-style:none;margin:0;padding:0;max-height:38dvh;overflow:auto;}
        .cd-list li,.cd-total{display:flex;justify-content:space-between;gap:1rem;padding:.65rem 0;border-bottom:1px solid var(--border);font-size:.88rem;}
        .cd-list small{display:block;color:var(--text-muted);}
        .cd-total{border:0;font-weight:800;font-size:1rem;}
        @keyframes cd-in{from{opacity:0;transform:translateY(10px)}}
        @media(prefers-reduced-motion:reduce){.cd[open]{animation:none;}}
        @media(max-width:480px){.cd-bar{flex-direction:column-reverse;}}
      `}</style>
      <div className="cd-body">
        <h2 id="cd-title">{title}</h2>
        {children}
        <div className="cd-bar">
          <button type="button" className="cd-btn" onClick={onCancel}>{cancelLabel}</button>
          <button type="button" className={`cd-btn ${danger ? "danger" : "go"}`} onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </dialog>
  );
}
