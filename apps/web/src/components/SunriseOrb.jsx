import { lazy, Suspense, useEffect, useRef, useState } from "react";

const SunriseOrbCanvas = lazy(() => import("./SunriseOrbCanvas.jsx"));

export default function SunriseOrb({ animate = true }) {
  const [render, setRender] = useState(false);
  const [fallback, setFallback] = useState(false);
  const [inView, setInView] = useState(false);
  const root = useRef(null);
  const frames = useRef({ count: 0, started: 0 });

  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const lowPower = (navigator.hardwareConcurrency || 8) <= 4;
    let context;
    try {
      context = document.createElement("canvas").getContext("webgl", { powerPreference: "low-power" });
    } catch {
      context = null;
    }
    context?.getExtension("WEBGL_lose_context")?.loseContext();
    if (reducedMotion || lowPower || !context || !animate || typeof IntersectionObserver === "undefined") {
      setFallback(true);
      return undefined;
    }
    const observer = new IntersectionObserver(([entry]) => {
      const visible = entry.isIntersecting && !document.hidden;
      setInView(visible);
      if (visible) setRender(true);
    });
    if (root.current) observer.observe(root.current);
    const syncVisibility = () => {
      const bounds = root.current?.getBoundingClientRect();
      const visible = bounds && bounds.bottom > 0 && bounds.top < window.innerHeight;
      setInView(!document.hidden && Boolean(visible));
      if (!document.hidden && visible) setRender(true);
    };
    document.addEventListener("visibilitychange", syncVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", syncVisibility);
    };
  }, []);

  useEffect(() => {
    if (!render || !inView || fallback || !animate) return undefined;
    frames.current = { count: 0, started: performance.now() };
    const probe = window.setInterval(() => {
      const now = performance.now();
      const elapsed = now - frames.current.started;
      const fps = elapsed > 0 ? Math.round((frames.current.count * 1000) / elapsed) : 0;
      window.__studyLoopHomeOrbFps = fps;
      frames.current = { count: 0, started: now };
      if (fps < 40) {
        setFallback(true);
        setRender(false);
      }
    }, 1500);
    return () => window.clearInterval(probe);
  }, [render, inView, fallback, animate]);

  return (
    <div ref={root} className={`home-orb-scene${fallback ? " orb-static-only" : ""}`} aria-hidden="true">
      <div className="home-orb-fallback"><span /><i /><b /></div>
      {render && <Suspense fallback={null}><SunriseOrbCanvas animate={animate} inView={inView} fallback={fallback} frames={frames} /></Suspense>}
    </div>
  );
}
