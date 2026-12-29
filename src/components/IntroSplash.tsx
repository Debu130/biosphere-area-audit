import { useEffect, useState } from 'react';

interface IntroSplashProps {
  onFinish: () => void;
}

const STEPS = ['A', 'A-C', 'B', 'B-C'];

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

    const exitTimer = window.setTimeout(() => setExiting(true), 2300);
    const doneTimer = window.setTimeout(() => onFinish(), 2780);

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onFinish]);

  const handleSkip = () => {
    if (exiting) return;
    setExiting(true);
    window.setTimeout(() => onFinish(), 320);
  };

  return (
    <div
      id="biosphere-intro-splash"
      className={`intro-splash no-print ${exiting ? 'exiting' : ''}`}
      role="presentation"
      onClick={handleSkip}
    >
      {/* Subtle architectural dot grid & dual drifting aurora orbs */}
      <div className="intro-dot-grid" aria-hidden="true" />
      <div className="intro-aurora intro-aurora-1" aria-hidden="true" />
      <div className="intro-aurora intro-aurora-2" aria-hidden="true" />
      <div className="intro-aurora intro-aurora-3" aria-hidden="true" />

      <div className="intro-stage">
        <div className="intro-logo-wrap">
          <div className="intro-radar-sweep" aria-hidden="true" />
          <svg
            className="intro-orbit-svg"
            viewBox="0 0 180 180"
            fill="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="introRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#60a5fa" stopOpacity="0.95" />
                <stop offset="52%" stopColor="#34d399" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#a8c7fa" stopOpacity="0.2" />
              </linearGradient>
              <linearGradient id="introRingGradInner" x1="100%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#a8c7fa" stopOpacity="0.55" />
                <stop offset="100%" stopColor="#34a853" stopOpacity="0.08" />
              </linearGradient>
            </defs>

            {/* Hairline outer track */}
            <circle
              cx="90"
              cy="90"
              r="82"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="1"
            />
            {/* Primary animated sweep arc + orbital node */}
            <g className="intro-orbit-outer-g">
              <circle
                cx="90"
                cy="90"
                r="82"
                stroke="url(#introRingGrad)"
                strokeWidth="2"
                strokeLinecap="round"
                strokeDasharray="165 350"
              />
              <circle cx="90" cy="8" r="3.6" fill="#93c5fd" className="intro-node-glow" />
            </g>

            {/* Counter-rotating inner dashed precision ring + node */}
            <g className="intro-orbit-inner-g">
              <circle
                cx="90"
                cy="90"
                r="66"
                stroke="url(#introRingGradInner)"
                strokeWidth="1.25"
                strokeDasharray="6 9"
                strokeLinecap="round"
              />
              <circle cx="90" cy="156" r="2.6" fill="#6ee7b7" className="intro-node-glow" />
            </g>
          </svg>

          <div className="intro-logo-tile">
            <img
              src="./biosphere-logo.png"
              alt="Biosphere"
              className="intro-logo-img"
              width={92}
              height={92}
            />
            <div className="intro-logo-sheen" aria-hidden="true" />
          </div>
        </div>

        <div className="intro-brand">
          <span className="intro-wordmark">Biosphere</span>
          <span className="intro-tagline">Area Audit &amp; AI Intelligence</span>
        </div>

        <div className="intro-steps-pill" aria-hidden="true">
          {STEPS.map((label, idx) => (
            <span
              key={label}
              className="intro-step-chip"
              style={{ animationDelay: `${0.34 + idx * 0.09}s` }}
            >
              <span className="intro-step-dot" />
              <span>{label}</span>
            </span>
          ))}
        </div>

        <div className="intro-bar-track" aria-hidden="true">
          <div className="intro-bar-fill" />
        </div>
      </div>

      <button
        id="btn-skip-intro"
        type="button"
        className="intro-skip-btn"
        onClick={(e) => {
          e.stopPropagation();
          handleSkip();
        }}
      >
        Skip
      </button>
    </div>
  );
}
