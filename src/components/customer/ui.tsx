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
      className={`rounded-2xl bg-white border border-[#E4EAE6] shadow-[0_2px_10px_rgba(18,61,43,0.04)] p-5 sm:p-6 ${className}`}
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
            ? 'bg-[#123D2B]'
            : 'bg-[#16A36A]';
  return (
    <div className={`w-full ${heightClass} rounded-full bg-[#EDF2EE] overflow-hidden`}>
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
            ? '#123D2B'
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
          stroke="#EAF0EC"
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
      <span className="absolute text-[11px] font-extrabold font-mono-tabular text-[#202A25]">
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
      className={`relative overflow-hidden bg-[#F5F4EF] ${className}`}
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
        <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#F5F4EF] to-[#E6EFE9] text-[#123D2B]/40">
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
      ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
      : tone === 'amber'
        ? 'bg-[#FDF8EE] border-[#EED8A8] text-[#7C5315]'
        : tone === 'green'
          ? 'bg-[#EFFAF4] border-[#BCE6D1] text-[#123D2B]'
          : 'bg-[#F5F4EF] border-[#E4EAE6] text-[#202A25]';

  const Icon =
    tone === 'red' ? AlertCircle : tone === 'amber' ? AlertTriangle : CheckCircle2;
  const iconColor =
    tone === 'red'
      ? 'text-[#DC2626]'
      : tone === 'amber'
        ? 'text-[#C28629]'
        : tone === 'green'
          ? 'text-[#16A36A]'
          : 'text-[#5C6B63]';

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
