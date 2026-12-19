import React, { useEffect, useState } from 'react';
import type { HeroBannerAssetSpec } from '../../lib/fitplanSmartExperience';
import type { AppLanguage } from '../../lib/customerStore';

interface SectionHeroBannerProps {
  lang: AppLanguage;
  asset: HeroBannerAssetSpec;
  eyebrow: string;
  amberBadge?: string;
  title: string;
  subtitle?: string;
  metaLine?: React.ReactNode;
  actions?: React.ReactNode;
}

/**
 * Cohesive FitPlan photographic section banner used across Maanta, Cuntada,
 * Jimicsiga, Horumarkayga, and Profile tabs. Features high-contrast navy scrim,
 * warm amber highlight badge, graceful gradient fallback, and FitPlan green footer bar.
 */
export function SectionHeroBanner({
  lang,
  asset,
  eyebrow,
  amberBadge,
  title,
  subtitle,
  metaLine,
  actions,
}: SectionHeroBannerProps) {
  const so = lang === 'so';
  const [imgFailed, setImgFailed] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);

  useEffect(() => {
    setImgFailed(false);
    setImgLoaded(false);
  }, [asset.url]);

  return (
    <section
      aria-label={title}
      className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0B1C2E] via-[#12314A] to-[#0E4A3E] text-white shadow-[0_14px_36px_-16px_rgba(15,36,56,0.38)]"
    >
      {/* Background Photograph + Loading Shimmer + Graceful Fallback */}
      {!imgFailed && asset.url && (
        <>
          {!imgLoaded && (
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-[#0B1C2E] via-[#153149] to-[#0F2438] animate-pulse"
            />
          )}
          <img
            src={asset.url}
            alt={so ? asset.altSo : asset.altEn}
            loading="eager"
            decoding="async"
            onLoad={() => setImgLoaded(true)}
            onError={() => setImgFailed(true)}
            className={`absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-500 ${
              imgLoaded ? 'opacity-100' : 'opacity-0'
            } ${asset.flipX ? '-scale-x-100' : ''}`}
          />
        </>
      )}

      {/* Dark Navy Translucent Overlay for High Contrast */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-[#0A192A]/90 via-[#0F2438]/82 to-[#0A192A]/92 md:bg-gradient-to-r md:from-[#0A192A]/95 md:via-[#0F2438]/82 md:to-[#0F2438]/32"
      />

      {/* Content */}
      <div className="relative z-10 px-5 py-5 sm:px-7 sm:py-6 lg:px-8 lg:py-7 min-h-[178px] sm:min-h-[205px] flex flex-col justify-between gap-4">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs">
          <span className="font-extrabold tracking-[0.13em] uppercase text-[#34D399]">
            {eyebrow}
          </span>
          {amberBadge && (
            <>
              <span aria-hidden="true" className="text-white/30">
                ·
              </span>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-[#F59E0B]/18 border border-[#F59E0B]/40 text-[#FCD34D] font-bold font-mono-tabular">
                {amberBadge}
              </span>
            </>
          )}
        </div>

        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight text-white [text-wrap:balance]">
              {title}
            </h1>
            {subtitle && (
              <p className="text-xs sm:text-sm text-slate-200 leading-relaxed max-w-xl">
                {subtitle}
              </p>
            )}
            {metaLine && (
              <div className="pt-1 text-xs font-semibold text-emerald-200">{metaLine}</div>
            )}
          </div>

          {actions && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>
          )}
        </div>
      </div>

      {/* Signature Thin FitPlan Green Bottom Accent Line */}
      <div
        aria-hidden="true"
        className="relative z-10 h-1 w-full bg-gradient-to-r from-[#0F9D6E] via-[#10B981] to-[#34D399]"
      />
    </section>
  );
}
