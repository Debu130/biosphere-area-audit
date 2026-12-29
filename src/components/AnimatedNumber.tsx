import { useEffect, useRef, useState } from 'react';

interface AnimatedNumberProps {
  value: number;
  formatter?: (n: number) => string;
  durationMs?: number;
}

export function AnimatedNumber({
  value,
  formatter = (n) => Math.round(n).toLocaleString('en-IN'),
  durationMs = 680,
}: AnimatedNumberProps) {
  const [displayValue, setDisplayValue] = useState(value);
  const prevRef = useRef(0);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      prevRef.current = value;
      const t = window.setTimeout(() => setDisplayValue(value), 0);
      return () => window.clearTimeout(t);
    }

    const from = prevRef.current;
    const to = value;
    if (from === to) return;

    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      // Smooth Material 3 emphasized decelerate curve approximation
      const eased = 1 - Math.pow(1 - progress, 3.2);
      const current = from + (to - from) * eased;
      setDisplayValue(progress >= 1 ? to : current);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        prevRef.current = to;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, durationMs]);

  return <>{formatter(displayValue)}</>;
}
