import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2 } from 'lucide-react';

/**
 * Clean, single-elevation card following FitPlan Somalia's calm wellness system:
 * warm light neutral canvas (#F7F8F5), crisp white surface (#FFFFFF),
 * subtle hairline border (#E2E8F0), generous padding, zero thick left accents.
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
      className={`rounded-2xl bg-white border border-[#E2E8F0] p-5 sm:p-6 ${className}`}
    >
      {children}
    </section>
  );
}

/**
 * Minimal restrained progress bar with tabular label.
 */
export function ProgressBar({
  percent,
  tone = 'green',
}: {
  percent: number;
  tone?: 'green' | 'navy' | 'amber' | 'red';
}) {
  const safePct = Math.max(0, Math.min(100, Math.round(percent || 0)));
  const fillClass =
    tone === 'red'
      ? 'bg-[#DC2626]'
      : tone === 'amber'
        ? 'bg-[#D97706]'
        : tone === 'navy'
          ? 'bg-[#0F2438]'
          : 'bg-[#0F9D6E]';
  return (
    <div
      className="w-full h-2 rounded-full bg-[#E8ECEA] overflow-hidden"
      role="progressbar"
      aria-valuenow={safePct}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={`h-full rounded-full transition-all duration-300 ${fillClass}`}
        style={{ width: `${safePct}%` }}
      />
    </div>
  );
}

/**
 * Compact SVG progress ring for primary dashboard KPIs.
 */
export function ProgressRing({
  percent,
  size = 48,
  stroke = 4.5,
  color = '#0F9D6E',
}: {
  percent: number;
  size?: number;
  stroke?: number;
  color?: string;
}) {
  const safePct = Math.max(0, Math.min(100, Math.round(percent || 0)));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (safePct / 100) * circumference;

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" className="shrink-0">
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="#E8ECEA"
        strokeWidth={stroke}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke={color}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <text
        x="50%"
        y="52%"
        textAnchor="middle"
        dominantBaseline="middle"
        className="fill-[#0F2438] text-[11px] font-bold"
        style={{ fontVariantNumeric: 'tabular-nums' }}
      >
        {safePct}%
      </text>
    </svg>
  );
}

/**
 * Semantic alert box (color always paired with icon and explicit text).
 * Red is used strictly for genuine missing required data or errors;
 * Amber is used for cautions/warnings; Green for confirmations.
 */
export function SemanticBanner({
  tone,
  title,
  body,
  children,
}: {
  tone: 'red' | 'amber' | 'green';
  title: string;
  body?: string;
  children?: React.ReactNode;
}) {
  const styles =
    tone === 'red'
      ? {
          wrap: 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]',
          icon: <AlertCircle className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />,
        }
      : tone === 'amber'
        ? {
            wrap: 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]',
            icon: <AlertTriangle className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5" />,
          }
        : {
            wrap: 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]',
            icon: <CheckCircle2 className="w-5 h-5 text-[#0F9D6E] shrink-0 mt-0.5" />,
          };

  return (
    <div
      role={tone === 'red' ? 'alert' : 'status'}
      className={`rounded-2xl border p-4 sm:p-5 flex items-start gap-3 ${styles.wrap}`}
    >
      {styles.icon}
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="text-sm font-bold leading-snug">{title}</div>
        {body && <p className="text-xs sm:text-sm leading-relaxed opacity-90">{body}</p>}
        {children}
      </div>
    </div>
  );
}
