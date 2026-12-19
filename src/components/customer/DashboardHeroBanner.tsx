import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  Dumbbell,
  FileDown,
  Utensils,
} from 'lucide-react';
import type { DashboardHeroAction, DashboardHeroContext } from '../../lib/fitplanSmartExperience';
import type { AppLanguage, CustomerNavTab } from '../../lib/customerStore';

interface DashboardHeroBannerProps {
  lang: AppLanguage;
  hero: DashboardHeroContext;
  onNavigate: (tab: CustomerNavTab, sectionId?: string) => void;
  onExportPdf: () => void;
}

export function DashboardHeroBanner({
  lang,
  hero,
  onNavigate,
  onExportPdf,
}: DashboardHeroBannerProps) {
  const so = lang === 'so';
  const [imgFailed, setImgFailed] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);

  useEffect(() => {
    setImgFailed(false);
    setImgLoaded(false);
  }, [hero.imageUrl]);

  const showPhoto = Boolean(hero.imageUrl) && !imgFailed;

  const triggerAction = (action: DashboardHeroAction) => {
    if (action.target === 'pdf') {
      onExportPdf();
    } else {
      onNavigate(action.target);
    }
  };

  return (
    <section
      aria-label={so ? 'Bogga hore ee FitPlan' : 'FitPlan Daily Hero Banner'}
      className={`relative overflow-hidden rounded-3xl ${hero.fallbackGradientClass} text-white shadow-[0_16px_42px_-16px_rgba(15,36,56,0.42)]`}
    >
      {/* Background Photograph with Graceful Gradient Fallback & Loading Shimmer */}
      {showPhoto && hero.imageUrl && (
        <>
          {!imgLoaded && (
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-[#0B1C2E] via-[#143049] to-[#0E2438] animate-pulse"
            />
          )}
          <img
            src={hero.imageUrl}
            alt={so ? hero.imageAltSo : hero.imageAltEn}
            loading="eager"
            decoding="async"
            onLoad={() => setImgLoaded(true)}
            onError={() => setImgFailed(true)}
            className={`absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-500 ${
              imgLoaded ? 'opacity-100' : 'opacity-0'
            } ${hero.imageFlipX ? '-scale-x-100' : ''}`}
          />
        </>
      )}

      {/* Dark Navy Translucent Scrim for WCAG AAA Text Legibility Across All Devices */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-[#0A192A]/90 via-[#0F2438]/82 to-[#0A192A]/92 md:bg-gradient-to-r md:from-[#0A192A]/95 md:via-[#0F2438]/82 md:to-[#0F2438]/30"
      />

      {/* Subtle Ambient Emerald Highlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 w-72 h-72 rounded-full bg-[#0F9D6E]/15 blur-3xl"
      />

      {/* Foreground Hero Content */}
      <div className="relative z-10 px-5 py-6 sm:px-8 sm:py-8 lg:px-10 lg:py-9 flex flex-col justify-between min-h-[258px] sm:min-h-[296px] lg:min-h-[322px] gap-6">
        {/* Top Metadata Row: FITPLAN APP + Amber Day Counter + Date */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs">
          <span className="font-extrabold tracking-[0.14em] uppercase text-[#34D399]">
            FITPLAN APP
          </span>

          <span aria-hidden="true" className="text-white/30">
            ·
          </span>

          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F59E0B]/18 border border-[#F59E0B]/40 text-[#FCD34D] font-bold font-mono-tabular">
            <span>{so ? hero.dayCounterLabelSo : hero.dayCounterLabelEn}</span>
          </span>

          <span className="inline-flex items-center gap-1.5 text-slate-200 font-medium">
            <CalendarDays className="w-3.5 h-3.5 text-slate-300 shrink-0" />
            <span>{so ? hero.formattedDateSo : hero.formattedDateEn}</span>
          </span>
        </div>

        {/* Center Heading & Context-Aware Motivational Copy */}
        <div className="max-w-2xl space-y-2.5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-emerald-200/95">
            {hero.focus === 'workout' ? (
              <Dumbbell className="w-3.5 h-3.5 text-[#34D399]" />
            ) : (
              <Utensils className="w-3.5 h-3.5 text-[#34D399]" />
            )}
            <span>{so ? hero.focusBadgeSo : hero.focusBadgeEn}</span>
          </div>

          <h1 className="text-2xl sm:text-3xl lg:text-[38px] font-extrabold tracking-tight leading-[1.15] text-white [text-wrap:balance]">
            {so ? hero.greetingSo : hero.greetingEn}
          </h1>

          <p className="text-sm sm:text-base text-slate-200 leading-relaxed max-w-xl">
            {so ? hero.motivationalMessageSo : hero.motivationalMessageEn}
          </p>
        </div>

        {/* Action Row: Single Prominent Primary CTA + Clean Secondary Links */}
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 pt-1">
          <button
            type="button"
            onClick={() => triggerAction(hero.primaryAction)}
            className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#0F9D6E] hover:bg-[#0D8A60] active:bg-[#0B7753] text-white font-bold text-sm inline-flex items-center gap-2 shadow-sm transition whitespace-nowrap"
          >
            <span>{so ? hero.primaryAction.labelSo : hero.primaryAction.labelEn}</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>

          {hero.secondaryActions.map((act) => (
            <button
              key={act.id}
              type="button"
              onClick={() => triggerAction(act)}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-white/12 hover:bg-white/20 border border-white/20 text-white font-semibold text-xs sm:text-sm inline-flex items-center gap-1.5 backdrop-blur-xs transition whitespace-nowrap"
            >
              {act.id === 'pdf_book' && <FileDown className="w-4 h-4 shrink-0 text-emerald-300" />}
              {act.id === 'view_workout' && <Dumbbell className="w-4 h-4 shrink-0 text-emerald-300" />}
              <span>{so ? act.labelSo : act.labelEn}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Thin FitPlan Green Bottom Accent Line */}
      <div
        aria-hidden="true"
        className="relative z-10 h-1 w-full bg-gradient-to-r from-[#0F9D6E] via-[#10B981] to-[#34D399]"
      />
    </section>
  );
}
