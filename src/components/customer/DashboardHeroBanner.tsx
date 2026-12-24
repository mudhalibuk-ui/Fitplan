import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  Crown,
  Dumbbell,
  FileDown,
  Utensils,
} from 'lucide-react';
import type { DashboardHeroAction, DashboardHeroContext } from '../../lib/fitplanSmartExperience';
import type { AppLanguage, CustomerNavTab } from '../../lib/customerStore';

interface DashboardHeroBannerProps {
  lang: AppLanguage;
  hero: DashboardHeroContext;
  customerName?: string;
  subscriptionLabel?: string;
  subscriptionActive?: boolean;
  onNavigate: (tab: CustomerNavTab, sectionId?: string) => void;
  onExportPdf: () => void;
}

function getInitials(name: string): string {
  const cleaned = name
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^A-Za-zÀ-ÖØ-öø-ÿ\s]/g, ' ')
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'FP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function DashboardHeroBanner({
  lang,
  hero,
  customerName,
  subscriptionLabel,
  subscriptionActive = true,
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
  const displayName = customerName?.trim() || (so ? 'Macmiil' : 'Member');
  const initials = getInitials(displayName);

  const triggerAction = (action: DashboardHeroAction) => {
    if (action.target === 'pdf') {
      onExportPdf();
    } else {
      onNavigate(action.target);
    }
  };

  return (
    <section
      aria-label={so ? 'Bogga hore ee FitPlan' : 'FitPlan Daily Welcome Banner'}
      className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0E3122] via-[#123D2B] to-[#1A543B] text-white shadow-[0_18px_40px_-18px_rgba(18,61,43,0.45)]"
    >
      {/* Background Photograph */}
      {showPhoto && hero.imageUrl && (
        <>
          {!imgLoaded && (
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-[#0E3122] via-[#154632] to-[#123D2B]"
            />
          )}
          <img
            src={hero.imageUrl}
            alt={so ? hero.imageAltSo : hero.imageAltEn}
            loading="eager"
            decoding="async"
            referrerPolicy="no-referrer"
            onLoad={() => setImgLoaded(true)}
            onError={() => setImgFailed(true)}
            className={`absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-500 ${
              imgLoaded ? 'opacity-100' : 'opacity-0'
            } ${hero.imageFlipX ? '-scale-x-100' : ''}`}
          />
        </>
      )}

      {/* Rich Deep Green Mobile Scrim */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-[#0E3122]/90 via-[#123D2B]/84 to-[#0E3122]/94"
      />

      {/* Foreground Content */}
      <div className="relative z-10 px-4 py-5 flex flex-col justify-between min-h-[218px] gap-4">
        {/* Top Row: Customer Avatar + Date + Subscription Status */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              aria-hidden="true"
              className="w-10 h-10 rounded-xl bg-[#E8B86D]/20 border border-[#E8B86D]/50 text-[#F5E1B9] font-extrabold text-xs flex items-center justify-center shrink-0"
            >
              {initials}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px]">
                <span className="font-extrabold tracking-[0.1em] uppercase text-[#E8B86D]">
                  FITPLAN
                </span>
                <span aria-hidden="true" className="text-white/30">
                  ·
                </span>
                <span className="font-bold font-mono-tabular text-[#F5F4EF] truncate">
                  {so ? hero.dayCounterLabelSo : hero.dayCounterLabelEn}
                </span>
              </div>
              <div className="flex items-center gap-1 text-[11px] text-[#D3E3DA] mt-0.5">
                <CalendarDays className="w-3 h-3 text-[#E8B86D] shrink-0" />
                <span className="truncate">
                  {so ? hero.formattedDateSo : hero.formattedDateEn}
                </span>
              </div>
            </div>
          </div>

          {/* Subscription Status */}
          {subscriptionLabel && (
            <div className="inline-flex items-center gap-1 text-[10px] font-bold text-[#F5E1B9] bg-white/10 border border-[#E8B86D]/35 px-2.5 py-1 rounded-lg backdrop-blur-xs shrink-0 max-w-[140px]">
              <Crown className={`w-3 h-3 shrink-0 ${subscriptionActive ? 'text-[#E8B86D]' : 'text-white/60'}`} />
              <span className="truncate">{subscriptionLabel}</span>
            </div>
          )}
        </div>

        {/* Personalized Somali Greeting & Focus Copy */}
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#9CE5C0]">
            {hero.focus === 'workout' ? (
              <Dumbbell className="w-3.5 h-3.5 text-[#E8B86D]" />
            ) : (
              <Utensils className="w-3.5 h-3.5 text-[#E8B86D]" />
            )}
            <span>{so ? hero.focusBadgeSo : hero.focusBadgeEn}</span>
          </div>

          <h1 className="text-xl font-extrabold tracking-tight leading-[1.2] text-white [text-wrap:balance]">
            {so ? hero.greetingSo : hero.greetingEn}
          </h1>

          <p className="text-xs text-[#DCE8E1] leading-relaxed">
            {so ? hero.motivationalMessageSo : hero.motivationalMessageEn}
          </p>
        </div>

        {/* Primary Action + Secondary Actions */}
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => triggerAction(hero.primaryAction)}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#16A36A] hover:bg-[#128A59] active:bg-[#0F764C] text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-sm transition whitespace-nowrap"
          >
            <span>{so ? hero.primaryAction.labelSo : hero.primaryAction.labelEn}</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
          </button>

          {hero.secondaryActions.map((act) => (
            <button
              key={act.id}
              type="button"
              onClick={() => triggerAction(act)}
              className="min-h-[40px] px-3 py-2 rounded-xl bg-white/10 hover:bg-white/18 border border-white/20 text-white font-semibold text-xs inline-flex items-center gap-1.5 backdrop-blur-xs transition whitespace-nowrap"
            >
              {act.id === 'pdf_book' && <FileDown className="w-3.5 h-3.5 shrink-0 text-[#E8B86D]" />}
              {act.id === 'view_workout' && <Dumbbell className="w-3.5 h-3.5 shrink-0 text-[#E8B86D]" />}
              <span>{so ? act.labelSo : act.labelEn}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Warm Gold -> Primary Green Accent Hairline */}
      <div
        aria-hidden="true"
        className="relative z-10 h-1 w-full bg-gradient-to-r from-[#E8B86D] via-[#16A36A] to-[#123D2B]"
      />
    </section>
  );
}
