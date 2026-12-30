import { useCallback, useEffect, useRef, useState } from 'react';

interface IntroSplashProps {
  onFinish: () => void;
}

export function IntroSplash({ onFinish }: IntroSplashProps) {
  const [exiting, setExiting] = useState(false);
  const exitingRef = useRef(false);
  const finishedRef = useRef(false);
  const exitTimerRef = useRef<number | null>(null);
  const doneTimerRef = useRef<number | null>(null);
  const dismissTimerRef = useRef<number | null>(null);

  const completeOnce = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onFinish();
  }, [onFinish]);

  const handleDismiss = useCallback(() => {
    if (exitingRef.current || finishedRef.current) return;
    exitingRef.current = true;
    setExiting(true);
    if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
    if (doneTimerRef.current !== null) window.clearTimeout(doneTimerRef.current);
    dismissTimerRef.current = window.setTimeout(() => completeOnce(), 280);
  }, [completeOnce]);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      completeOnce();
      return;
    }

    const onWindowKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
        e.preventDefault();
        handleDismiss();
      }
    };

    window.addEventListener('keydown', onWindowKeyDown);
    exitTimerRef.current = window.setTimeout(() => {
      exitingRef.current = true;
      setExiting(true);
    }, 1250);
    doneTimerRef.current = window.setTimeout(() => completeOnce(), 1650);

    return () => {
      window.removeEventListener('keydown', onWindowKeyDown);
      if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
      if (doneTimerRef.current !== null) window.clearTimeout(doneTimerRef.current);
      if (dismissTimerRef.current !== null) window.clearTimeout(dismissTimerRef.current);
    };
  }, [completeOnce, handleDismiss]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
      e.preventDefault();
      handleDismiss();
    }
  };

  return (
    <div
      id="biosphere-intro-splash"
      className={`intro-splash no-print ${exiting ? 'exiting' : ''}`}
      role="button"
      tabIndex={0}
      aria-label="Dismiss opening animation"
      onClick={handleDismiss}
      onKeyDown={handleKeyDown}
    >
      <div className="intro-dot-grid" aria-hidden="true" />
      <div className="intro-aurora intro-aurora-1" aria-hidden="true" />
      <div className="intro-aurora intro-aurora-2" aria-hidden="true" />

      <div className="intro-stage" aria-hidden="true">
        <div className="intro-logo-wrap">
          <div className="intro-pulse-ring" />
          <svg className="intro-orbit-svg" viewBox="0 0 200 200" fill="none">
            <defs>
              <linearGradient id="introRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#60a5fa" stopOpacity="0.98" />
                <stop offset="50%" stopColor="#34d399" stopOpacity="0.92" />
                <stop offset="100%" stopColor="#a8c7fa" stopOpacity="0.16" />
              </linearGradient>
              <linearGradient id="introRingGradInner" x1="100%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#a8c7fa" stopOpacity="0.6" />
                <stop offset="100%" stopColor="#34a853" stopOpacity="0.08" />
              </linearGradient>
            </defs>

            <circle cx="100" cy="100" r="90" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
            <g className="intro-orbit-outer-g">
              <circle
                cx="100"
                cy="100"
                r="90"
                stroke="url(#introRingGrad)"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeDasharray="185 380"
              />
              <circle cx="100" cy="10" r="8.5" fill="rgba(147, 197, 253, 0.24)" />
              <circle cx="100" cy="10" r="4" fill="#93c5fd" />
            </g>

            <g className="intro-orbit-inner-g">
              <circle
                cx="100"
                cy="100"
                r="72"
                stroke="url(#introRingGradInner)"
                strokeWidth="1.25"
                strokeDasharray="5 10"
                strokeLinecap="round"
              />
              <circle cx="100" cy="172" r="6.5" fill="rgba(110, 231, 183, 0.24)" />
              <circle cx="100" cy="172" r="2.8" fill="#6ee7b7" />
            </g>
          </svg>

          <div className="intro-logo-tile">
            <img
              src="./biosphere-logo.png"
              alt=""
              className="intro-logo-img"
              width={102}
              height={102}
            />
            <div className="intro-logo-sheen" />
          </div>
        </div>

        <div className="intro-bar-track">
          <div className="intro-bar-fill" />
        </div>
      </div>
    </div>
  );
}
