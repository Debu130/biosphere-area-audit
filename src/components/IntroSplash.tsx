import { useEffect, useState } from 'react';

interface IntroSplashProps {
  onFinish: () => void;
}

export function IntroSplash({ onFinish }: IntroSplashProps) {
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      onFinish();
      return;
    }

    const exitTimer = window.setTimeout(() => setExiting(true), 2100);
    const doneTimer = window.setTimeout(() => onFinish(), 2580);

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onFinish]);

  const handleDismiss = () => {
    if (exiting) return;
    setExiting(true);
    window.setTimeout(() => onFinish(), 300);
  };

  return (
    <div
      id="biosphere-intro-splash"
      className={`intro-splash no-print ${exiting ? 'exiting' : ''}`}
      role="presentation"
      aria-label="Dismiss opening animation"
      onClick={handleDismiss}
    >
      <div className="intro-dot-grid" aria-hidden="true" />
      <div className="intro-aurora intro-aurora-1" aria-hidden="true" />
      <div className="intro-aurora intro-aurora-2" aria-hidden="true" />
      <div className="intro-aurora intro-aurora-3" aria-hidden="true" />

      <div className="intro-stage" aria-hidden="true">
        <div className="intro-logo-wrap">
          <div className="intro-pulse-ring" />
          <div className="intro-radar-sweep" />
          <svg
            className="intro-orbit-svg"
            viewBox="0 0 200 200"
            fill="none"
          >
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

            <circle
              cx="100"
              cy="100"
              r="90"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="1"
            />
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
              <circle cx="100" cy="10" r="4" fill="#93c5fd" className="intro-node-glow" />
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
              <circle cx="100" cy="172" r="2.8" fill="#6ee7b7" className="intro-node-glow" />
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
