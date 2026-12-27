import React, { useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Utensils } from 'lucide-react';

/**
 * FitPlan Premium UI Primitives
 *
 * Palette:
 * - Deep Green: #123D2B
 * - Primary Green: #16A36A
 * - Warm White: #F5F4EF
 * - Gold Accent: #E8B86D
 * - Dark Text: #202A25
 * - Light Background: #F8FAF8
 */

export function WellnessCard({
  children,
  className = '',
  id,
}: {
  children: React.ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section
      id={id}
      className={`rounded-2xl bg-white dark:bg-[#11201A] border border-[#E4EAE6] dark:border-[#20362D] shadow-[0_2px_10px_rgba(18,61,43,0.04)] dark:shadow-none p-5 sm:p-6 ${className}`}
    >
      {children}
    </section>
  );
}

export function ProgressBar({
  percent,
  tone = 'green',
  heightClass = 'h-2',
}: {
  percent: number;
  tone?: 'green' | 'amber' | 'red' | 'deep' | 'gold' | 'navy';
  heightClass?: string;
}) {
  const safe = Math.max(0, Math.min(100, Math.round(percent)));
  const color =
    tone === 'red'
      ? 'bg-[#DC2626]'
      : tone === 'amber'
        ? 'bg-[#D97706]'
        : tone === 'gold'
          ? 'bg-[#E8B86D]'
          : tone === 'deep' || tone === 'navy'
            ? 'bg-[#123D2B] dark:bg-[#22C583]'
            : 'bg-[#16A36A]';
  return (
    <div className={`w-full ${heightClass} rounded-full bg-[#EDF2EE] dark:bg-[#1B3027] overflow-hidden`}>
      <div
        className={`h-full rounded-full transition-all duration-300 ${color}`}
        style={{ width: `${safe}%` }}
      />
    </div>
  );
}

export function ProgressRing({
  percent,
  size = 56,
  strokeWidth = 5,
  tone = 'green',
  label,
}: {
  percent: number;
  size?: number;
  strokeWidth?: number;
  tone?: 'green' | 'deep' | 'gold' | 'amber' | 'red';
  label?: string;
}) {
  const safe = Math.max(0, Math.min(100, Math.round(percent)));
  const r = (size - strokeWidth) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (safe / 100) * c;
  const strokeColor =
    tone === 'red'
      ? '#DC2626'
      : tone === 'amber'
        ? '#D97706'
        : tone === 'gold'
          ? '#D49A45'
          : tone === 'deep'
            ? '#16A36A'
            : '#16A36A';

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          className="stroke-[#EAF0EC] dark:stroke-[#1E342B]"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          className="transition-all duration-500"
        />
      </svg>
      <span className="absolute text-[11px] font-extrabold font-mono-tabular text-[#202A25] dark:text-[#ECF4EF]">
        {label ?? `${safe}%`}
      </span>
    </div>
  );
}

export function FoodPhotoFrame({
  src,
  alt,
  className = '',
  imgClassName = '',
}: {
  src: string;
  alt: string;
  className?: string;
  imgClassName?: string;
}) {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className={`relative overflow-hidden bg-[#F5F4EF] dark:bg-[#172720] ${className}`}
    >
      {!failed && src ? (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`w-full h-full object-cover object-center ${imgClassName}`}
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#F5F4EF] to-[#E6EFE9] dark:from-[#172720] dark:to-[#11201A] text-[#123D2B]/40 dark:text-[#98B2A6]/50">
          <Utensils className="w-7 h-7" />
        </div>
      )}
    </div>
  );
}

export function SemanticBanner({
  tone,
  title,
  body,
  children,
}: {
  tone: 'red' | 'amber' | 'green' | 'neutral';
  title: string;
  body?: string;
  children?: React.ReactNode;
}) {
  const styles =
    tone === 'red'
      ? 'bg-[#FEF2F2] dark:bg-[#2E1416] border-[#FECACA] dark:border-[#6B2127] text-[#991B1B] dark:text-[#FCA5A5]'
      : tone === 'amber'
        ? 'bg-[#FDF8EE] dark:bg-[#2A2212] border-[#EED8A8] dark:border-[#5C4518] text-[#7C5315] dark:text-[#F5D08A]'
        : tone === 'green'
          ? 'bg-[#EFFAF4] dark:bg-[#0F291E] border-[#BCE6D1] dark:border-[#1E523B] text-[#123D2B] dark:text-[#B9F0D4]'
          : 'bg-[#F5F4EF] dark:bg-[#172720] border-[#E4EAE6] dark:border-[#243B31] text-[#202A25] dark:text-[#ECF4EF]';

  const Icon =
    tone === 'red' ? AlertCircle : tone === 'amber' ? AlertTriangle : CheckCircle2;
  const iconColor =
    tone === 'red'
      ? 'text-[#DC2626] dark:text-[#F87171]'
      : tone === 'amber'
        ? 'text-[#C28629] dark:text-[#E8B86D]'
        : tone === 'green'
          ? 'text-[#16A36A] dark:text-[#34D399]'
          : 'text-[#5C6B63] dark:text-[#98B2A6]';

  return (
    <div className={`rounded-2xl border p-4 sm:p-5 ${styles}`} role={tone === 'red' ? 'alert' : 'status'}>
      <div className="flex items-start gap-3">
        <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${iconColor}`} />
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="font-bold text-sm sm:text-base leading-snug">{title}</div>
          {body && <p className="text-xs sm:text-sm leading-relaxed opacity-90">{body}</p>}
          {children}
        </div>
      </div>
    </div>
  );
}
