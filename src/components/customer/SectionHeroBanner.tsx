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
 * FitPlan Premium photographic section header banner.
 * Uses Deep Green (#123D2B) editorial scrim, warm Gold (#E8B86D) highlight accent,
 * Primary Green (#16A36A) footer rule, and crisp high-contrast typography.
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
      className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0E3122] via-[#123D2B] to-[#1A543B] text-white shadow-[0_14px_34px_-16px_rgba(18,61,43,0.38)]"
    >
      {!imgFailed && asset.url && (
        <>
          {!imgLoaded && (
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-[#0E3122] via-[#154632] to-[#123D2B]"
            />
          )}
          <img
            src={asset.url}
            alt={so ? asset.altSo : asset.altEn}
            loading="eager"
            decoding="async"
            referrerPolicy="no-referrer"
            onLoad={() => setImgLoaded(true)}
            onError={() => setImgFailed(true)}
            className={`absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-500 ${
              imgLoaded ? 'opacity-100' : 'opacity-0'
            } ${asset.flipX ? '-scale-x-100' : ''}`}
          />
        </>
      )}

      {/* Deep Green editorial scrim for WCAG AAA readability */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-[#0E3122]/88 via-[#123D2B]/82 to-[#0E3122]/94"
      />

      <div className="relative z-10 px-4 py-4 min-h-[146px] flex flex-col justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
          <span className="font-extrabold tracking-[0.12em] uppercase text-[#E8B86D]">
            {eyebrow}
          </span>
          {amberBadge && (
            <>
              <span aria-hidden="true" className="text-white/30">
                ·
              </span>
              <span className="font-semibold text-[#F5F4EF] font-mono-tabular">
                {amberBadge}
              </span>
            </>
          )}
        </div>

        <div className="flex flex-col gap-3">
          <div className="space-y-1">
            <h1 className="text-xl font-extrabold tracking-tight leading-tight text-white [text-wrap:balance]">
              {title}
            </h1>
            {subtitle && (
              <p className="text-xs text-[#E4ECE7] leading-relaxed">
                {subtitle}
              </p>
            )}
            {metaLine && (
              <div className="pt-0.5 text-[11px] font-semibold text-[#A7E6C8]">{metaLine}</div>
            )}
          </div>

          {actions && (
            <div className="flex flex-wrap items-center gap-2">{actions}</div>
          )}
        </div>
      </div>

      {/* Subtle gold-to-green hairline accent */}
      <div
        aria-hidden="true"
        className="relative z-10 h-1 w-full bg-gradient-to-r from-[#E8B86D] via-[#16A36A] to-[#123D2B]"
      />
    </section>
  );
}
