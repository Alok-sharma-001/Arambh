import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { findVisibleTourTarget, useTour } from '../../context/TourContext';
import { CompanionWizard } from './CompanionWizard';

function isElementFixed(el: Element): boolean {
  let curr: Element | null = el;
  while (curr && curr !== document.body) {
    if (window.getComputedStyle(curr).position === 'fixed') {
      return true;
    }
    curr = curr.parentElement;
  }
  return false;
}

function getScrollParent(el: Element): Element | null {
  let curr: Element | null = el.parentElement;
  while (curr && curr !== document.body && curr !== document.documentElement) {
    const style = window.getComputedStyle(curr);
    if (/(auto|scroll)/.test(style.overflowY) && curr.scrollHeight > curr.clientHeight) {
      return curr;
    }
    curr = curr.parentElement;
  }
  return null;
}

export const TourOverlay: React.FC = () => {
  const {
    isActive,
    currentStepIndex,
    currentStep,
    steps,
    nextStep,
    prevStep,
    skipTour,
    highlightRect,
  } = useTour();

  const cardRef = useRef<HTMLDivElement>(null);
  const [cardSize, setCardSize] = useState({ width: 440, height: 240 });
  const [windowSize, setWindowSize] = useState({
    width: window.innerWidth,
    height: window.innerHeight,
  });

  useEffect(() => {
    const handleResizeOrScroll = () => {
      setWindowSize({ width: window.innerWidth, height: window.innerHeight });
    };
    window.addEventListener('resize', handleResizeOrScroll);
    window.addEventListener('scroll', handleResizeOrScroll, { capture: true, passive: true });
    return () => {
      window.removeEventListener('resize', handleResizeOrScroll);
      window.removeEventListener('scroll', handleResizeOrScroll, { capture: true });
    };
  }, []);

  // Measure actual card dimensions so viewport clamping never clips the character or buttons
  useLayoutEffect(() => {
    if (!isActive || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      setCardSize((prev) =>
        Math.abs(prev.height - rect.height) > 2 || Math.abs(prev.width - rect.width) > 2
          ? { width: rect.width, height: rect.height }
          : prev
      );
    }
  }, [isActive, currentStepIndex, windowSize.width, windowSize.height]);

  // Keyboard navigation for tour controls
  useEffect(() => {
    if (!isActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        skipTour();
      } else if (e.key === 'ArrowRight') {
        nextStep();
      } else if (e.key === 'ArrowLeft') {
        prevStep();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isActive, skipTour, nextStep, prevStep]);

  // Smoothly scroll off-screen targets into the visible viewport (accounting for navbar & card)
  useEffect(() => {
    if (!isActive || !currentStep?.target) return;

    let cancelled = false;
    let attempts = 0;

    const scrollTargetIntoView = () => {
      if (cancelled) return;
      const el = findVisibleTourTarget(currentStep.target);
      if (!el) {
        if (attempts < 10) {
          attempts += 1;
          window.setTimeout(scrollTargetIntoView, 60);
        }
        return;
      }

      if (isElementFixed(el)) return;

      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return;

      const topBarHeight = 84;
      const bottomMargin = window.innerWidth >= 768 ? 100 : 280;
      const isComfortablyVisible =
        rect.top >= topBarHeight &&
        rect.bottom <= window.innerHeight - bottomMargin;

      if (isComfortablyVisible) return;

      const scrollParent = getScrollParent(el);
      if (scrollParent) {
        el.scrollIntoView({
          behavior: 'smooth',
          block: rect.height > window.innerHeight * 0.55 ? 'start' : 'center',
        });
        return;
      }

      // Position tall elements just below the navbar; position shorter elements in upper-middle
      // so both the target and the Squire character card fit comfortably on screen.
      const desiredTop =
        rect.height > window.innerHeight * 0.5
          ? topBarHeight + 12
          : currentStep.placement === 'top'
            ? Math.max(topBarHeight + 180, window.innerHeight * 0.45)
            : Math.max(topBarHeight + 12, Math.min(window.innerHeight * 0.25, (window.innerHeight - rect.height) / 2 - 40));

      const targetScrollY = Math.max(0, window.scrollY + rect.top - desiredTop);
      window.scrollTo({ top: targetScrollY, behavior: 'smooth' });
    };

    const rafId = window.requestAnimationFrame(scrollTargetIntoView);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [isActive, currentStep?.target, currentStep?.placement, currentStepIndex]);

  if (!isActive || !currentStep) return null;

  // Calculate coordinates for highlighting cutout mask
  const padding = 8;
  const rect = highlightRect
    ? {
        x: highlightRect.left - padding,
        y: highlightRect.top - padding,
        w: highlightRect.width + padding * 2,
        h: highlightRect.height + padding * 2,
        r: 12,
      }
    : {
        x: windowSize.width / 2 - 50,
        y: windowSize.height / 2 - 50,
        w: 100,
        h: 100,
        r: 50,
      };

  // Determine speech card placement — always clamped within the visible viewport
  const cardStyles: React.CSSProperties = {
    maxHeight: 'calc(100vh - 96px)',
    overflowY: 'auto',
  };
  const isDesktop = windowSize.width >= 768;

  if (isDesktop) {
    const cardWidth = Math.min(440, windowSize.width - 32);
    const cardHeight = Math.min(cardSize.height || 240, windowSize.height - 96);
    const margin = 16;
    const minTop = 76; // Stay below fixed 60px top navbar
    const maxTop = Math.max(minTop, windowSize.height - cardHeight - 16);
    const minLeft = 16;
    const maxLeft = Math.max(minLeft, windowSize.width - cardWidth - 16);

    const clampTop = (val: number) => Math.max(minTop, Math.min(maxTop, val));
    const clampLeft = (val: number) => Math.max(minLeft, Math.min(maxLeft, val));

    cardStyles.width = `${cardWidth}px`;

    if (highlightRect) {
      const belowTop = rect.y + rect.h + margin;
      const aboveTop = rect.y - margin - cardHeight;
      const fitsBelow = belowTop + cardHeight <= windowSize.height - 16;
      const fitsAbove = aboveTop >= minTop;

      if (currentStep.placement === 'left' && rect.x - margin - cardWidth >= minLeft) {
        cardStyles.left = `${clampLeft(rect.x - margin - cardWidth)}px`;
        cardStyles.top = `${clampTop(rect.y + rect.h / 2 - cardHeight / 2)}px`;
      } else if (currentStep.placement === 'right' && rect.x + rect.w + margin + cardWidth <= windowSize.width - 16) {
        cardStyles.left = `${clampLeft(rect.x + rect.w + margin)}px`;
        cardStyles.top = `${clampTop(rect.y + rect.h / 2 - cardHeight / 2)}px`;
      } else if (currentStep.placement === 'top') {
        cardStyles.top = `${clampTop(fitsAbove ? aboveTop : fitsBelow ? belowTop : maxTop)}px`;
        cardStyles.left = `${clampLeft(rect.x + rect.w / 2 - cardWidth / 2)}px`;
      } else {
        // Default / 'bottom' — flip above if target sits near bottom of viewport
        cardStyles.top = `${clampTop(fitsBelow ? belowTop : fitsAbove ? aboveTop : maxTop)}px`;
        cardStyles.left = `${clampLeft(rect.x + rect.w / 2 - cardWidth / 2)}px`;
      }
    } else {
      cardStyles.bottom = '24px';
      cardStyles.right = '24px';
    }
  } else {
    // Mobile: fixed bottom banner card centered cleanly inside viewport
    cardStyles.bottom = '16px';
    cardStyles.left = '50%';
    cardStyles.transform = 'translateX(-50%)';
    cardStyles.width = 'calc(100% - 24px)';
    cardStyles.maxWidth = '420px';
  }

  return (
    <div className="fixed inset-0 z-[9999] pointer-events-none">
      {/* ─── Dimmed Backdrop with Cutout ─── */}
      <svg
        className="absolute inset-0 w-full h-full pointer-events-auto"
        style={{ mixBlendMode: 'multiply', touchAction: 'pan-y' }}
      >
        <defs>
          <mask id="tour-mask">
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            <rect
              x={rect.x}
              y={rect.y}
              width={rect.w}
              height={rect.h}
              rx={rect.r}
              ry={rect.r}
              fill="black"
            />
          </mask>
        </defs>

        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="#000"
          fillOpacity="0.75"
          mask="url(#tour-mask)"
        />
      </svg>

      {/* ─── Glow Border around highlighted target ─── */}
      <AnimatePresence>
        {highlightRect && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="absolute border-2 border-amber-500 rounded-xl shadow-[0_0_25px_rgba(245,158,11,0.5)] pointer-events-none"
            style={{
              left: `${rect.x}px`,
              top: `${rect.y}px`,
              width: `${rect.w}px`,
              height: `${rect.h}px`,
              transition: 'all 0.25s ease-out',
            }}
          />
        )}
      </AnimatePresence>

      {/* ─── Integrated Onboarding Card (always clamped inside viewport) ─── */}
      <motion.div
        ref={cardRef}
        initial={{ opacity: 0, y: 16, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.96 }}
        transition={{ type: 'spring', stiffness: 260, damping: 24 }}
        className="fixed z-50 pointer-events-auto rounded-2xl bg-zinc-950/95 backdrop-blur-xl border border-gold/25 shadow-[0_15px_40px_rgba(0,0,0,0.85),0_0_30px_rgba(212,183,110,0.08)] text-zinc-100"
        style={cardStyles}
      >
        <div className="flex gap-4 p-5 items-start">
          {/* Arambh Squire Avatar on the left */}
          <div className="flex-shrink-0 scale-75 md:scale-90 origin-top-left -mt-2 -ml-2">
            <CompanionWizard state="talking" />
          </div>

          {/* Step content & controls on the right */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[9px] text-gold font-bold uppercase tracking-widest font-mono">
                ARAMBH SQUIRE • Step {currentStepIndex + 1} of {steps.length}
              </span>
            </div>

            <h3 className="text-sm font-bold text-warm-white font-display mb-1.5">
              {currentStep.title}
            </h3>

            <p className="text-xs text-zinc-300 font-mono leading-relaxed mb-4">
              {currentStep.content}
            </p>

            {/* Navigation Controls inside the card */}
            <div className="flex items-center justify-between pt-3 border-t border-zinc-900">
              <button
                type="button"
                onClick={skipTour}
                className="text-[10px] font-mono text-zinc-500 hover:text-zinc-300 transition-colors uppercase tracking-wider cursor-pointer"
              >
                Skip Tour
              </button>

              <div className="flex items-center gap-2">
                {currentStepIndex > 0 && (
                  <button
                    type="button"
                    onClick={prevStep}
                    className="px-2.5 py-1 text-xs font-mono rounded-lg border border-zinc-800 hover:border-zinc-700 bg-zinc-900 text-zinc-300 transition-colors cursor-pointer"
                  >
                    Back
                  </button>
                )}
                <button
                  type="button"
                  onClick={nextStep}
                  className="px-3.5 py-1 text-xs font-mono font-bold rounded-lg bg-amber-500 hover:bg-amber-400 text-black transition-colors flex items-center gap-1 shadow-md cursor-pointer"
                >
                  {currentStepIndex === steps.length - 1 ? 'Finish' : 'Next'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
