import { memo, useEffect, useRef, useState } from 'react';

interface AnimatedNumberProps {
  value: number;
  formatter?: (n: number) => string;
  durationMs?: number;
}

const defaultFormatter = (n: number) => Math.round(n).toLocaleString('en-IN');

export const AnimatedNumber = memo(function AnimatedNumber({
  value,
  formatter = defaultFormatter,
  durationMs = 680,
}: AnimatedNumberProps) {
  const [displayValue, setDisplayValue] = useState(value);
  const prevRef = useRef(0);
  const lastFormattedRef = useRef<string>(formatter(value));

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      prevRef.current = value;
      lastFormattedRef.current = formatter(value);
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
      const current = progress >= 1 ? to : from + (to - from) * eased;
      const rounded = Math.round(current);
      const formatted = formatter(rounded);
      if (progress >= 1 || formatted !== lastFormattedRef.current) {
        lastFormattedRef.current = formatted;
        setDisplayValue(progress >= 1 ? to : rounded);
      }
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        prevRef.current = to;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, durationMs, formatter]);

  return <>{formatter(displayValue)}</>;
});
