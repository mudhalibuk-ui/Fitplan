import React, { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Check,
  Dumbbell,
  Home,
  Smartphone,
  TrendingUp,
  Utensils,
  X,
} from 'lucide-react';
import type { AppLanguage, CustomerNavTab } from '../../lib/customerStore';
import { usePWAInstall } from '../../pwa/usePWAInstall';

interface TourStepSpec {
  id: string;
  targetSelector: string;
  tab: CustomerNavTab;
  placement: 'above' | 'below';
  Icon: React.ComponentType<{ className?: string }>;
  titleSo: string;
  titleEn: string;
  bodySo: string;
  bodyEn: string;
}

const TOUR_STEPS: TourStepSpec[] = [
  {
    id: 'hoyga',
    targetSelector: '[data-tour-target="hoyga"]',
    tab: 'hoyga',
    placement: 'above',
    Icon: Home,
    titleSo: 'Bogga Hore (Maanta)',
    titleEn: 'Home (Today)',
    bodySo:
      'Halkan waxaad ka aragtaa qorshahaaga maanta, biyaha, alarm-ka hurdada iyo horumarkaaga.',
    bodyEn:
      'See today’s plan, water intake, sleep alarm, and your daily streak and progress in one place.',
  },
  {
    id: 'cuntada',
    targetSelector: '[data-tour-target="cuntada"]',
    tab: 'cuntada',
    placement: 'above',
    Icon: Utensils,
    titleSo: 'Cuntadayda',
    titleEn: 'My Meals',
    bodySo:
      'Halkan waxaa ku jira quraacda, qadada iyo cashada — cunto kasta oo aadan rabin hal taabasho ayaad ku beddeli kartaa.',
    bodyEn:
      'Your breakfast, lunch, and dinner plan — swap any meal you prefer to replace with a single tap.',
  },
  {
    id: 'jimicsiga',
    targetSelector: '[data-tour-target="jimicsiga"]',
    tab: 'jimicsiga',
    placement: 'above',
    Icon: Dumbbell,
    titleSo: 'Jimicsi',
    titleEn: 'Workout',
    bodySo:
      'Jadwalkaaga jimicsiga iyo muuqaallada ku tusaya sida saxda ah ee loo sameeyo.',
    bodyEn:
      'Your scheduled workouts with step-by-step exercise videos and rest timers.',
  },
  {
    id: 'horumarkayga',
    targetSelector: '[data-tour-target="horumarkayga"]',
    tab: 'horumarkayga',
    placement: 'above',
    Icon: TrendingUp,
    titleSo: 'Horumarkayga',
    titleEn: 'My Progress',
    bodySo:
      'Halkan waxaad kala socotaa miisaankaaga, hurdada iyo boqolkiiba joogtayntaada toddobaad walba.',
    bodyEn:
      'Track your weight change, sleep hours, and weekly consistency score.',
  },
  {
    id: 'settings',
    targetSelector: '[data-tour-target="settings"]',
    tab: 'settings',
    placement: 'below',
    Icon: Bell,
    titleSo: 'Dejinta & Alarm-ka',
    titleEn: 'Settings & Alarms',
    bodySo:
      'Halkan ka daar xusuusinta biyaha, cuntada, jimicsiga iyo alarm-ka hurdada — haddii aad caawimaad u baahatana WhatsApp-ka halkan ka hel.',
    bodyEn:
      'Enable water, meal, workout, and sleep alarms here — and reach FitPlan WhatsApp support anytime.',
  },
];

interface TargetRect {
  left: number;
  top: number;
  width: number;
  height: number;
  bottom: number;
  right: number;
}

interface CustomerSpotlightTourProps {
  open: boolean;
  lang: AppLanguage;
  onPreviewTab: (tab: CustomerNavTab) => void;
  onComplete: () => void;
  onSkip: () => void;
}

export function CustomerSpotlightTour({
  open,
  lang,
  onPreviewTab,
  onComplete,
  onSkip,
}: CustomerSpotlightTourProps) {
  const so = lang === 'so';
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<TargetRect | null>(null);
  const [viewport, setViewport] = useState<{ w: number; h: number }>({
    w: typeof window !== 'undefined' ? window.innerWidth : 390,
    h: typeof window !== 'undefined' ? window.innerHeight : 844,
  });
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const currentStep = TOUR_STEPS[stepIndex] || TOUR_STEPS[0];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TOUR_STEPS.length - 1;

  // Reset to step 0 whenever tour opens
  useEffect(() => {
    if (open) {
      setStepIndex(0);
    }
  }, [open]);

  // Switch the underlying tab so the customer previews each real section live behind the spotlight
  useEffect(() => {
    if (!open) return;
    onPreviewTab(currentStep.tab);
  }, [open, currentStep.tab, onPreviewTab]);

  const measureTarget = useCallback(() => {
    if (typeof window === 'undefined') return;
    setViewport({ w: window.innerWidth, h: window.innerHeight });
    const el = document.querySelector(currentStep.targetSelector);
    if (!el) {
      setTargetRect(null);
      return;
    }
    const r = el.getBoundingClientRect();
    setTargetRect({
      left: r.left,
      top: r.top,
      width: r.width,
      height: r.height,
      bottom: r.bottom,
      right: r.right,
    });
  }, [currentStep.targetSelector]);

  useLayoutEffect(() => {
    if (!open) return;
    measureTarget();
    const raf = window.requestAnimationFrame(measureTarget);
    const t = window.setTimeout(measureTarget, 120);
    window.addEventListener('resize', measureTarget);
    window.addEventListener('scroll', measureTarget, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(t);
      window.removeEventListener('resize', measureTarget);
      window.removeEventListener('scroll', measureTarget, true);
    };
  }, [open, measureTarget]);

  const handleNext = useCallback(() => {
    if (isLast) {
      onComplete();
    } else {
      setStepIndex((prev) => Math.min(TOUR_STEPS.length - 1, prev + 1));
    }
  }, [isLast, onComplete]);

  const handlePrev = useCallback(() => {
    setStepIndex((prev) => Math.max(0, prev - 1));
  }, []);

  // Keyboard navigation (Escape, Left, Right)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onSkip();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft' && !isFirst) {
        e.preventDefault();
        handlePrev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, isFirst, handleNext, handlePrev, onSkip]);

  if (!open) return null;

  const pad = 6;
  const cardWidth = Math.min(372, viewport.w - 24);
  const centerX = targetRect ? targetRect.left + targetRect.width / 2 : viewport.w / 2;
  const cardLeft = Math.max(12, Math.min(viewport.w - cardWidth - 12, centerX - cardWidth / 2));
  const arrowLeft = Math.max(24, Math.min(cardWidth - 24, centerX - cardLeft));

  const tooltipStyle: React.CSSProperties = targetRect
    ? currentStep.placement === 'above'
      ? {
          width: `${cardWidth}px`,
          left: `${cardLeft}px`,
          bottom: `${Math.max(16, viewport.h - (targetRect.top - pad) + 14)}px`,
        }
      : {
          width: `${cardWidth}px`,
          left: `${cardLeft}px`,
          top: `${Math.min(viewport.h - 240, targetRect.bottom + pad + 14)}px`,
        }
    : {
        width: `${cardWidth}px`,
        left: `${(viewport.w - cardWidth) / 2}px`,
        top: '50%',
        transform: 'translateY(-50%)',
      };

  const StepIcon = currentStep.Icon;

  return (
    <div
      className="fixed inset-0 z-[80]"
      role="dialog"
      aria-modal="true"
      aria-label={so ? 'Tilmaanta App-ka FitPlan' : 'FitPlan App Walkthrough'}
    >
      {/* Click-blocker backdrop */}
      <div
        className="fixed inset-0"
        onClick={(e) => {
          e.stopPropagation();
        }}
        style={
          targetRect
            ? undefined
            : { backgroundColor: 'rgba(7, 17, 12, 0.78)' }
        }
      />

      {/* Illuminated Spotlight Cutout around real DOM target */}
      {targetRect && (
        <div
          aria-hidden="true"
          className="fixed pointer-events-none transition-all duration-200 ease-out"
          style={{
            left: `${Math.max(4, targetRect.left - pad)}px`,
            top: `${Math.max(4, targetRect.top - pad)}px`,
            width: `${targetRect.width + pad * 2}px`,
            height: `${targetRect.height + pad * 2}px`,
            borderRadius: '14px',
            border: '2px solid #E8B86D',
            boxShadow:
              '0 0 0 9999px rgba(7, 17, 12, 0.76), 0 0 0 4px rgba(232, 184, 109, 0.22)',
          }}
        />
      )}

      {/* Floating Guided Tooltip Card pointing directly at the highlighted target */}
      <div
        className="fixed z-[82] rounded-2xl bg-gradient-to-br from-[#0B2319] via-[#103224] to-[#123D2B] text-white border border-[#E8B86D]/50 shadow-[0_24px_48px_-14px_rgba(0,0,0,0.65)] transition-all duration-200 ease-out"
        style={tooltipStyle}
      >
        {/* Directional Pointer Arrow */}
        {targetRect && currentStep.placement === 'above' && (
          <div
            aria-hidden="true"
            className="absolute -bottom-[7px] w-3.5 h-3.5 rotate-45 bg-[#123D2B] border-r border-b border-[#E8B86D]/55"
            style={{ left: `${arrowLeft - 7}px` }}
          />
        )}
        {targetRect && currentStep.placement === 'below' && (
          <div
            aria-hidden="true"
            className="absolute -top-[7px] w-3.5 h-3.5 rotate-45 bg-[#0B2319] border-l border-t border-[#E8B86D]/55"
            style={{ left: `${arrowLeft - 7}px` }}
          />
        )}

        <div className="p-4 space-y-3.5">
          {/* Header Row: Step counter + Skip */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-[#E8B86D]/18 border border-[#E8B86D]/45 text-[#E8B86D] flex items-center justify-center shrink-0">
                <StepIcon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-[#E8B86D] tabular-nums leading-none">
                  {so
                    ? `Tallaabada ${stepIndex + 1} / ${TOUR_STEPS.length}`
                    : `Step ${stepIndex + 1} of ${TOUR_STEPS.length}`}
                </div>
                <h3 className="text-[15px] font-extrabold text-white leading-snug mt-0.5 truncate">
                  {so ? currentStep.titleSo : currentStep.titleEn}
                </h3>
              </div>
            </div>

            <button
              type="button"
              onClick={onSkip}
              className="min-h-[36px] px-2.5 rounded-lg text-[11px] font-bold text-[#C7DDD2] hover:text-white hover:bg-white/10 inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition"
            >
              <span>{so ? 'Ka bood' : 'Skip'}</span>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Step Description */}
          <p className="text-[13px] text-[#E6F1EB] leading-relaxed">
            {so ? currentStep.bodySo : currentStep.bodyEn}
          </p>

          {/* Optional Mobile Install Action on the final step (only if not yet installed) */}
          {isLast && !isInstalled && (isInstallable || isIOS) && (
            <div className="pt-2.5 border-t border-white/12">
              {isInstallable ? (
                <button
                  type="button"
                  onClick={() => {
                    void install();
                  }}
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-white/10 hover:bg-white/18 border border-[#E8B86D]/45 text-[#F6DFB0] text-xs font-extrabold inline-flex items-center justify-center gap-2 transition"
                >
                  <Smartphone className="w-4 h-4 shrink-0 text-[#E8B86D]" />
                  <span>
                    {so ? 'Ku shub App-ka Shaashadda Mobile-ka' : 'Add FitPlan to Home Screen'}
                  </span>
                </button>
              ) : (
                <div className="flex items-start gap-2 text-[11px] text-[#DCE8E1]">
                  <Smartphone className="w-3.5 h-3.5 text-[#E8B86D] shrink-0 mt-0.5" />
                  <span>
                    {so
                      ? 'iPhone: Riix Share ↑ ka dibna dooro “Add to Home Screen” si app-ku shaashadda ugu jiro.'
                      : 'iPhone: Tap Share ↑ then “Add to Home Screen” for quick access.'}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* 5-segment progress rail + Back / Next controls */}
          <div className="pt-1 space-y-3">
            <div className="grid grid-cols-5 gap-1.5" aria-hidden="true">
              {TOUR_STEPS.map((s, idx) => (
                <div
                  key={s.id}
                  className={`h-1 rounded-full transition-colors ${
                    idx <= stepIndex ? 'bg-[#E8B86D]' : 'bg-white/18'
                  }`}
                />
              ))}
            </div>

            <div className="flex items-center justify-between gap-2">
              {!isFirst ? (
                <button
                  type="button"
                  onClick={handlePrev}
                  className="min-h-[44px] px-3.5 rounded-xl bg-white/10 hover:bg-white/18 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{so ? 'Dib' : 'Back'}</span>
                </button>
              ) : (
                <div className="text-[11px] text-[#B8CFC4]">
                  {so ? 'Hagaha degdegga ah' : 'Quick tour'}
                </div>
              )}

              <button
                type="button"
                onClick={handleNext}
                className="min-h-[44px] px-5 rounded-xl bg-[#16A36A] hover:bg-[#19B878] active:bg-[#128A59] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-md whitespace-nowrap transition"
              >
                {isLast ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>{so ? 'Fahmay, Bilow' : 'Got It, Start'}</span>
                  </>
                ) : (
                  <>
                    <span>{so ? 'Xiga' : 'Next'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
