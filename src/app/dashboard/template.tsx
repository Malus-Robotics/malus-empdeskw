"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import gsap from "gsap";

// Dark logo in /public: change this to your exact filename
const LOGO = "/malus-logo-dark.png";
const COLORS = ["#ffd166", "#ff5d8f", "#4cc9f0", "#80ffdb", "#c77dff"];
const ROBOTS = [
  { word: "DREAM IT", color: "#4cc9f0" },
  { word: "DESIGN IT", color: "#ffb347" },
  { word: "DEPLOY IT", color: "#c77dff" },
];

type Particle = {
  kind: "rocket" | "spark" | "confetti";
  x: number; y: number; vx: number; vy: number;
  life: number; color: string; spin: number; top: number;
};

function Robot({ word, color }: { word: string; color: string }) {
  return (
    <button type="button" className="ny-bot" aria-label={`${word} robot`}>
      <svg viewBox="0 0 180 250" aria-hidden="true">
        <g fill="#94a3b8">
          <rect x="64" y="175" width="18" height="52" rx="7" />
          <rect x="98" y="175" width="18" height="52" rx="7" />
        </g>
        <rect x="50" y="222" width="38" height="18" rx="9" fill={color} />
        <rect x="92" y="222" width="38" height="18" rx="9" fill={color} />
        <rect x="46" y="100" width="88" height="86" rx="22" fill={color} />
        <g className="head">
          <path d="M90 34V14" stroke="#cbd5e1" strokeWidth="5" />
          <circle className="bulb" cx="90" cy="12" r="8" fill="#ffd166" />
          <rect x="40" y="30" width="100" height="66" rx="26" fill="#e2e8f0" />
          <rect x="50" y="42" width="80" height="42" rx="18" fill="#0f172a" />
          <g className="eyes" fill="#4cc9f0">
            <circle cx="72" cy="62" r="7" />
            <circle cx="108" cy="62" r="7" />
          </g>
          {/* party hat */}
          <g transform="rotate(-20 62 34)">
            <path d="M46 36L62 2L78 36Z" fill={color} stroke="#fff" strokeWidth="3" strokeLinejoin="round" />
            <circle cx="62" cy="2" r="6" fill="#ffd166" />
          </g>
        </g>
        <g className="poster">
          <path d="M50 120Q8 125 16 160M130 120Q172 125 164 160" stroke="#cbd5e1" strokeWidth="12" fill="none" strokeLinecap="round" />
          <rect x="16" y="130" width="148" height="62" rx="12" fill="#fff" stroke={color} strokeWidth="5" />
          <text x="90" y="169" textAnchor="middle" fontSize="23" fontWeight="900" fill="#0046a6">{word}</text>
          <circle cx="16" cy="162" r="11" fill={color} />
          <circle cx="164" cy="162" r="11" fill={color} />
        </g>
      </svg>
    </button>
  );
}

function NewYearCelebration() {
  const [year, setYear] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const [left, setLeft] = useState(0); // seconds to midnight
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const finaleRef = useRef<(() => void) | null>(null);
  const live = left <= 0;

  // The countdown and the greeting are remembered separately,
  // so closing the countdown does not hide the midnight celebration
  const key = (y: number, isLive: boolean) => `ny-${y}${isLive ? "" : "-eve"}`;
  const seen = (k: string) => {
    try { return !!sessionStorage.getItem(k); } catch { return false; }
  };

  // Shows from 31 Dec to 7 Jan
  useEffect(() => {
    const d = new Date();
    const eve = d.getMonth() === 11 && d.getDate() === 31;
    if (!eve && !(d.getMonth() === 0 && d.getDate() <= 7)) return;
    const y = d.getFullYear() + (eve ? 1 : 0);
    const midnight = new Date(y, 0, 1).getTime();
    const secondsLeft = () => Math.max(0, Math.ceil((midnight - Date.now()) / 1000));

    const first = secondsLeft();
    setYear(y);
    setLeft(first);
    setOpen(!seen(key(y, first === 0)));
    if (first === 0) return;

    // Reads the clock each time, so a sleeping or background tab stays accurate
    const id = setInterval(() => {
      const s = secondsLeft();
      setLeft(s);
      if (s === 0) {
        clearInterval(id);
        setOpen(!seen(key(y, true)));
      }
    }, 250);
    return () => clearInterval(id);
  }, []);

  function close() {
    if (!year) return;
    const k = key(year, live);
    gsap.to(rootRef.current, {
      autoAlpha: 0, scale: 1.08, duration: 0.6, ease: "power2.inOut",
      onComplete: () => {
        try { sessionStorage.setItem(k, "1"); } catch {}
        setOpen(false);
      },
    });
  }

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!open || !root || !canvas || !ctx) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let parts: Particle[] = [];
    let w = 0;
    let h = 0;

    const add = (p: Partial<Particle> & Pick<Particle, "kind" | "x" | "y">) =>
      parts.push({ vx: 0, vy: 0, life: 1, color: gsap.utils.random(COLORS), spin: Math.random() * 6, top: 0, ...p });

    // three firework shapes: scatter, ring and heart
    const burst = (x: number, y: number, color: string = gsap.utils.random(COLORS)) => {
      const shape = gsap.utils.random(["scatter", "scatter", "ring", "heart"]);
      for (let i = 0; i < 80; i++) {
        const a = (i / 80) * Math.PI * 2;
        let vx: number, vy: number;
        if (shape === "heart") {
          vx = (16 * Math.sin(a) ** 3) / 3.5;
          vy = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 3.5;
        } else {
          const s = shape === "ring" ? 5 : gsap.utils.random(1, 7);
          vx = Math.cos(a) * s;
          vy = Math.sin(a) * s;
        }
        add({ kind: "spark", x, y, vx, vy, color });
      }
    };

    // a rocket climbs from the bottom, then bursts
    const launch = (x = gsap.utils.random(w * 0.1, w * 0.9)) =>
      add({ kind: "rocket", x, y: h, vx: gsap.utils.random(-1, 1), vy: -h / 60, top: gsap.utils.random(h * 0.1, h * 0.45) });

    const confetti = () => {
      for (let i = 0; i < 220; i++) {
        const fromLeft = i % 2 === 0;
        add({
          kind: "confetti", x: fromLeft ? 0 : w, y: h * 0.8,
          vx: (fromLeft ? 1 : -1) * gsap.utils.random(2, w / 60),
          vy: -gsap.utils.random(6, 20), life: 3,
        });
      }
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2); // sharp on retina screens
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    // gsap.ticker keeps the fireworks in step with the other animations
    const draw = (_t: number, delta: number) => {
      const k = Math.min(delta / 16.7, 3);
      ctx.globalCompositeOperation = "destination-out";
      ctx.globalAlpha = 1;
      ctx.fillStyle = "rgba(0,0,0,.25)";
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = "source-over";

      const exploded: Particle[] = [];
      parts = parts.filter(p => {
        p.x += p.vx * k;
        p.y += p.vy * k;
        if (p.kind === "rocket") {
          if (p.y <= p.top) { exploded.push(p); return false; }
        } else if (p.kind === "spark") {
          p.vx *= 0.96 ** k;
          p.vy = p.vy * 0.96 ** k + 0.05 * k;
          p.life -= 0.014 * k;
        } else {
          p.vx *= 0.97 ** k;
          p.vy = Math.min(p.vy + 0.25 * k, 3);
          p.spin += 0.15 * k;
          p.life -= 0.012 * k;
        }
        return p.life > 0 && p.y < h + 20;
      });

      for (const p of parts) {
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
        ctx.fillStyle = p.color;
        if (p.kind === "confetti") {
          ctx.fillRect(p.x, p.y, 9, 9 * Math.abs(Math.cos(p.spin)) + 1);
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.kind === "rocket" ? 3 : 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      exploded.forEach(p => burst(p.x, p.y, p.color));
    };

    const offs: (() => void)[] = [];
    const on = (el: EventTarget, type: string, fn: (e: any) => void) => {
      el.addEventListener(type, fn);
      offs.push(() => el.removeEventListener(type, fn));
    };

    const show = gsap.timeline({ paused: true });

    const gs = gsap.context(self => {
      const q = self.selector!;

      gsap.timeline({ defaults: { ease: "power4.out", duration: 0.9 } })
        .from(q(".ny-logo"), { y: -90, autoAlpha: 0 })
        .from(q(".ny-hello"), { y: 30, autoAlpha: 0 }, "-=.55")
        .from(q(".ny-year"), { scale: 0.3, autoAlpha: 0, ease: "elastic.out(1,.55)", duration: 1.4 }, "-=.6")
        .from(q(".ny-count, .ny-text, .ny-wrap"), { y: 30, autoAlpha: 0, stagger: 0.12 }, "-=1")
        .from(q(".ny-bot"), { y: 260, stagger: 0.18, ease: "back.out(1.5)" }, "-=.9");

      gsap.to(q(".ny-year"), { backgroundPosition: "300% 0", duration: 5, repeat: -1, ease: "none" });
      gsap.to(q(".head"), { rotation: 5, svgOrigin: "90 96", duration: 1.3, repeat: -1, yoyo: true, ease: "sine.inOut", stagger: 0.3 });
      gsap.to(q(".poster"), { y: -6, duration: 1, repeat: -1, yoyo: true, ease: "sine.inOut", stagger: 0.25 });
      gsap.to(q(".bulb"), { opacity: 0.25, duration: 0.6, repeat: -1, yoyo: true, stagger: 0.2 });
      gsap.to(q(".ny-shine"), { xPercent: 450, duration: 1.1, repeat: -1, repeatDelay: 1.6, ease: "power2.inOut" });
      gsap.to(q(".ny-stars"), { opacity: 0.3, duration: 1.8, repeat: -1, yoyo: true, ease: "sine.inOut" });

      // midnight: confetti, a volley of rockets and dancing robots
      show
        .call(confetti)
        .to(q(".ny-bot svg"), { y: -45, duration: 0.3, repeat: 7, yoyo: true, stagger: 0.12, ease: "power2.out" }, 0)
        .fromTo(q(".ny-year"), { scale: 1.35 }, { scale: 1, duration: 1.2, ease: "elastic.out(1,.4)", immediateRender: false }, 0);
      for (let i = 0; i < 12; i++) show.call(() => launch(), [], i * 0.2);
      show.call(confetti, [], 2);

      (q(".ny-bot") as HTMLElement[]).forEach(bot => {
        const svg = bot.querySelector("svg")!;
        const poster = bot.querySelector(".poster");
        const eyes = bot.querySelector(".eyes");
        const lookX = gsap.quickTo(eyes, "x", { duration: 0.4 });
        const lookY = gsap.quickTo(eyes, "y", { duration: 0.4 });

        on(root, "pointermove", (e: PointerEvent) => {
          const r = bot.getBoundingClientRect();
          lookX(gsap.utils.clamp(-7, 7, (e.clientX - r.left - r.width / 2) / 25));
          lookY(gsap.utils.clamp(-5, 5, (e.clientY - r.top - r.height / 3) / 30));
        });
        on(bot, "pointerenter", () => gsap.to(poster, { scale: 1.12, svgOrigin: "90 160", duration: 0.5, ease: "back.out(3)" }));
        on(bot, "pointerleave", () => gsap.to(poster, { scale: 1, duration: 0.4 }));
        on(bot, "click", () => {
          if (gsap.isTweening(svg)) return;
          const r = bot.getBoundingClientRect();
          gsap.timeline()
            .to(svg, { y: -70, rotationY: 360, duration: 0.55, ease: "power2.out" })
            .to(svg, { y: 0, duration: 0.7, ease: "bounce.out" })
            .set(svg, { rotationY: 0 });
          burst(r.left + r.width / 2, r.top - 40);
        });
      });

      // button leans towards the cursor
      const wrap = q(".ny-wrap")[0] as HTMLElement;
      const btn = q(".ny-btn")[0];
      const bx = gsap.quickTo(btn, "x", { duration: 0.35, ease: "power3" });
      const by = gsap.quickTo(btn, "y", { duration: 0.35, ease: "power3" });
      on(wrap, "pointermove", (e: PointerEvent) => {
        const r = wrap.getBoundingClientRect();
        bx((e.clientX - r.left - r.width / 2) * 0.25);
        by((e.clientY - r.top - r.height / 2) * 0.35);
      });
      on(wrap, "pointerleave", () => { bx(0); by(0); });

      // tap the sky to fire your own
      on(root, "pointerdown", (e: PointerEvent) => {
        if (!(e.target as Element).closest("button")) burst(e.clientX, e.clientY);
      });

      // a repeating tween (unlike a chain of delayedCalls) is stopped by revert()
      launch();
      gsap.to({}, { duration: 0.9, repeat: -1, onRepeat: () => { launch(); } });
    }, root);

    finaleRef.current = () => show.restart();
    on(window, "resize", resize);
    gsap.ticker.add(draw);

    return () => {
      finaleRef.current = null;
      gsap.ticker.remove(draw);
      offs.forEach(off => off());
      show.kill();
      gs.revert();
    };
  }, [open]);

  // Fires at midnight, or on opening after it
  useEffect(() => {
    if (open && live) finaleRef.current?.();
  }, [open, live]);

  // Each of the last ten seconds gives the clock a thump
  useEffect(() => {
    if (!open || left < 1 || left > 10) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const clock = rootRef.current?.querySelector(".ny-count");
    if (clock) gsap.fromTo(clock, { scale: 1.35 }, { scale: 1, duration: 0.6, ease: "power3.out" });
  }, [open, left]);

  if (!year || !open) return null;

  const time = [
    { label: "Hours", value: Math.floor(left / 3600) },
    { label: "Minutes", value: Math.floor(left / 60) % 60 },
    { label: "Seconds", value: left % 60 },
  ];

  return (
    <div ref={rootRef} className="ny" role="dialog" aria-modal="true" aria-labelledby="ny-title"
      onKeyDown={e => e.key === "Escape" && close()}>
      <style>{`
        .ny{position:fixed;inset:0;z-index:1000;overflow:hidden;background:radial-gradient(circle at 50% 20%,#1d2f75,#0a1033 55%,#03050f);color:#fff;}
        .ny canvas{position:fixed;inset:0;width:100%;height:100%;pointer-events:none;}
        .ny-stars{position:fixed;inset:0;pointer-events:none;background-image:radial-gradient(1.5px 1.5px at 20px 30px,#fff,transparent),radial-gradient(1px 1px at 90px 110px,#c7d2fe,transparent),radial-gradient(1px 1px at 150px 60px,#fff,transparent);background-size:190px 170px;}
        .ny-stage{position:relative;box-sizing:border-box;height:100%;display:flex;flex-direction:column;align-items:center;text-align:center;padding:clamp(56px,10dvh,90px) 12px 0;}
        .ny-logo{position:absolute;top:max(14px,env(safe-area-inset-top));left:max(14px,env(safe-area-inset-left));width:auto;height:auto;max-width:min(180px,40vw);max-height:clamp(36px,8dvh,64px);filter:drop-shadow(0 0 2px #fff) drop-shadow(0 0 8px rgba(255,255,255,.85)) drop-shadow(0 0 22px rgba(199,210,254,.7));}
        .ny-hello{display:block;font-size:clamp(1.1rem,min(7vw,4.5dvh),2.6rem);font-weight:700;letter-spacing:.04em;}
        .ny-year{display:block;font-size:clamp(3rem,min(24vw,17dvh),10rem);font-weight:900;line-height:1.05;background:linear-gradient(90deg,#ffd166,#ff5d8f,#c77dff,#4cc9f0,#ffd166);background-size:300% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;}
        .ny-count{display:flex;justify-content:center;gap:8px;margin-top:1dvh;}
        .ny-count span{min-width:clamp(72px,22vw,84px);padding:min(10px,1dvh) 6px;border:1px solid rgba(255,255,255,.2);border-radius:14px;background:rgba(255,255,255,.08);font-size:.65rem;letter-spacing:.1em;text-transform:uppercase;color:#c7d2fe;}
        .ny-count b{display:block;font-size:clamp(1.3rem,4.5dvh,2.2rem);letter-spacing:0;color:#fff;font-variant-numeric:tabular-nums;}
        .ny-text{max-width:560px;margin:1.5dvh auto;line-height:1.55;font-size:clamp(.82rem,2.2dvh,1rem);color:#c7d2fe;}
        .ny-wrap{display:inline-block;padding:min(14px,1dvh) 24px;}
        .ny-btn{position:relative;overflow:hidden;display:inline-flex;align-items:center;gap:14px;height:clamp(46px,8dvh,60px);padding:0 8px 0 24px;border:1px solid rgba(255,255,255,.45);border-radius:100px;background:linear-gradient(120deg,#0046a6,#4f46e5 55%,#9333ea);color:#fff;font:inherit;font-size:1rem;font-weight:800;cursor:pointer;box-shadow:0 10px 40px rgba(99,102,241,.65),inset 0 1px 0 rgba(255,255,255,.4);}
        .ny-btn b{display:grid;place-items:center;width:clamp(32px,5.6dvh,42px);height:clamp(32px,5.6dvh,42px);border-radius:50%;background:#fff;color:#0046a6;}
        .ny-btn:focus-visible,.ny-bot:focus-visible{outline:3px solid #ffd166;outline-offset:4px;}
        .ny-shine{position:absolute;top:0;bottom:0;left:-30%;width:25%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.55),transparent);transform:skewX(-20deg);}
        .ny-bots{display:flex;flex-shrink:0;margin-top:auto;justify-content:center;align-items:flex-end;gap:clamp(4px,4vw,56px);width:100%;}
        .ny-bot{width:min(29vw,20dvh,210px);padding:0;border:0;background:none;cursor:pointer;perspective:700px;touch-action:manipulation;}
        .ny-bot svg{display:block;width:100%;overflow:visible;}
        /* phones held sideways */
        @media (max-height:500px){
          .ny-stage{padding-top:8px;}
          .ny-hello{font-size:1.1rem;}
          .ny-year{font-size:17dvh;}
          .ny-count span{display:flex;align-items:baseline;justify-content:center;gap:4px;padding:2px 8px;}
          .ny-text{display:none;}
          .ny-logo{max-width:20vw;}
        }
      `}</style>

      <div className="ny-stars" aria-hidden="true" />
      <canvas ref={canvasRef} aria-hidden="true" />

      <div className="ny-stage">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="ny-logo" src={LOGO} alt="MalÜs"
          // falls back to the old logo if the filename above is wrong
          onError={e => { e.currentTarget.onerror = null; e.currentTarget.src = "/malus-logo1.png"; }} />
        <div>
          <h2 id="ny-title" style={{ margin: 0 }}>
            <span className="ny-hello">{live ? "Happy New Year" : "Counting down to"}</span>
            <span className="ny-year">{year}</span>
          </h2>
          {!live && (
            <div className="ny-count" role="timer">
              {time.map(t => (
                <span key={t.label}><b>{String(t.value).padStart(2, "0")}</b>{t.label}</span>
              ))}
            </div>
          )}
          <p className="ny-text">To our whole MalÜs family: may the year ahead bring you and your loved ones good health, happiness and success.</p>
          <span className="ny-wrap">
            <button type="button" className="ny-btn" autoFocus onClick={close}>
              <span className="ny-shine" />
              Enter my workspace
              <b>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </b>
            </button>
          </span>
        </div>
        <div className="ny-bots">
          {ROBOTS.map(r => <Robot key={r.word} {...r} />)}
        </div>
      </div>
    </div>
  );
}

export default function DashboardTemplate({ children }: { children: ReactNode }) {
  return (
    <>
      <NewYearCelebration />
      {children}
    </>
  );
}
