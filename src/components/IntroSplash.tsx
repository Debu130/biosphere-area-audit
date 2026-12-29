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

    const exitTimer = window.setTimeout(() => setExiting(true), 2150);
    const doneTimer = window.setTimeout(() => onFinish(), 2620);

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onFinish]);

  const handleSkip = () => {
    if (exiting) return;
    setExiting(true);
    window.setTimeout(() => onFinish(), 360);
  };

  return (
    <div
      id="biosphere-intro-splash"
      className={`intro-splash no-print ${exiting ? 'exiting' : ''}`}
      role="presentation"
      onClick={handleSkip}
    >
      {/* Subtle drifting atmospheric radial glow */}
      <div className="intro-aurora intro-aurora-1" aria-hidden="true" />
      <div className="intro-aurora intro-aurora-2" aria-hidden="true" />

      <div className="intro-stage">
        <div className="intro-logo-wrap">
          <div className="intro-orbit-ring intro-orbit-outer" aria-hidden="true" />
          <div className="intro-orbit-ring intro-orbit-inner" aria-hidden="true" />
          <img
            src="./biosphere-logo.png"
            alt="Biosphere"
            className="intro-logo-img"
            width={92}
            height={92}
          />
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
              style={{ animationDelay: `${0.36 + idx * 0.1}s` }}
            >
              {label}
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
