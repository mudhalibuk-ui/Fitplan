import React, { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Quote } from 'lucide-react';
import type { AppLanguage } from '../../lib/customerStore';
import { WellnessCard } from './ui';

interface MotivationalQuoteItem {
  id: string;
  categorySo: string;
  categoryEn: string;
  quoteSo: string;
  quoteEn: string;
  tipSo: string;
  tipEn: string;
}

const SOMALI_MOTIVATIONAL_QUOTES: MotivationalQuoteItem[] = [
  {
    id: 'consistency',
    categorySo: 'Joogtayn',
    categoryEn: 'Consistency',
    quoteSo: 'Isbeddelka weyn ma yimaado hal maalin — wuxuu ku dhismaa tallaabooyin yar oo aad maalin kasta joogteyso.',
    quoteEn: 'Big transformation never happens in one day — it is built by small steps you repeat every day.',
    tipSo: 'Xitaa 20 daqiiqo oo maanta ah way ka fiican tahay eber.',
    tipEn: 'Even 20 focused minutes today beats zero.',
  },
  {
    id: 'nutrition-fuel',
    categorySo: 'Nafaqo',
    categoryEn: 'Nutrition',
    quoteSo: 'Cuntada caafimaadka leh ma aha ciqaab — waa shidaalka ugu fiican ee jidhkaaga iyo maskaxdaada dhisa.',
    quoteEn: 'Healthy food is not a punishment — it is the best fuel for your body and mind.',
    tipSo: 'Qiyaasta garaamka iyo borotiinka ku filan ayaa natiijada dedejiya.',
    tipEn: 'Consistent portions and enough protein accelerate real results.',
  },
  {
    id: 'workout-strength',
    categorySo: 'Jimicsi',
    categoryEn: 'Training',
    quoteSo: 'Jidhkaagu wuxuu awoodaa wax ka badan inta maskaxdaadu kuu sheegto marka aad daasho — hal set oo dheeraad ah samee.',
    quoteEn: 'Your body can handle more than your mind tells you when tired — finish one more clean set.',
    tipSo: 'Qaabka saxda ah iyo neefsashada deggan ayaa murqaha koriya.',
    tipEn: 'Clean form and steady breathing build lasting strength.',
  },
  {
    id: 'hydration',
    categorySo: 'Biyo & Tamar',
    categoryEn: 'Hydration',
    quoteSo: 'Biyaha ku filan waxay kordhiyaan tamarta, waxay yareeyaan gaajada been-abuurka ah, waxayna caawiyaan gubista dufanka.',
    quoteEn: 'Proper hydration boosts energy, reduces false cravings, and supports fat metabolism.',
    tipSo: 'Ku bilow subaxdaada hal koob oo biyo ah ka hor quraacda.',
    tipEn: 'Start your morning with a glass of water before breakfast.',
  },
  {
    id: 'recovery-sleep',
    categorySo: 'Soo Kabasho',
    categoryEn: 'Recovery',
    quoteSo: 'Murqahaagu ma koraan inta aad jimicsanayso oo keliya — waxay ku dhismaan hurdada fiican iyo nasashada saxda ah.',
    quoteEn: 'Your body does not just transform during workouts — it rebuilds during deep, restful sleep.',
    tipSo: 'Isku day inaad hesho 7–8 saacadood oo hurdo tayo leh habeen kasta.',
    tipEn: 'Aim for 7–8 hours of quality sleep every night.',
  },
  {
    id: 'somali-plate',
    categorySo: 'Cunto Soomaali',
    categoryEn: 'Somali Nutrition',
    quoteSo: 'Cuntadeenna Soomaalida way kaa dhigi kartaa mid caafimaad qaba — sirta waa dheellitirka borotiinka, khudaarta, iyo qiyaasta saxda ah.',
    quoteEn: 'Traditional Somali meals can fuel any fitness goal — the secret is balancing protein, greens, and portions.',
    tipSo: 'Hilibka/kalluunka, digirta, iyo khudaarta ku xooji saxankaaga.',
    tipEn: 'Anchor your plate with lean protein, legumes, and fresh greens.',
  },
  {
    id: 'discipline',
    categorySo: 'Anshax',
    categoryEn: 'Discipline',
    quoteSo: 'Xamaasaddu way timaaddaa wayna tagtaa, laakiin jadwalka go’an ayaa ku gaarsiiya hadafkaaga dhabta ah.',
    quoteEn: 'Motivation comes and goes, but showing up for your plan is what reaches your real goal.',
    tipSo: 'Ha sugin dareen fiican — bilow, dareenka fiican baa ka dambeeya.',
    tipEn: 'Do not wait to feel ready — start, and momentum follows.',
  },
  {
    id: 'patience',
    categorySo: 'Sabir & Natiijo',
    categoryEn: 'Patience',
    quoteSo: 'Isbuuc kasta oo aad raacdo qorshahaaga waxaad ka dhow dahay jidhka iyo caafimaadka aad ku riyoonaysay.',
    quoteEn: 'Every week you follow your plan brings you closer to the strength and health you want.',
    tipSo: 'Isbarbar dhig naftaada shalay — ma aha dadka kale.',
    tipEn: 'Compare yourself to yesterday — never to anyone else.',
  },
];

function computeDailyStartIndex(dateIso?: string): number {
  const seed = dateIso || new Date().toISOString().slice(0, 10);
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return hash % SOMALI_MOTIVATIONAL_QUOTES.length;
}

interface MotivationalQuoteCardProps {
  lang: AppLanguage;
  todayDateIso?: string;
}

export function MotivationalQuoteCard({ lang, todayDateIso }: MotivationalQuoteCardProps) {
  const so = lang === 'so';
  const initialIndex = useMemo(() => computeDailyStartIndex(todayDateIso), [todayDateIso]);
  const [activeIndex, setActiveIndex] = useState<number>(initialIndex);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    setActiveIndex(initialIndex);
  }, [initialIndex]);

  useEffect(() => {
    if (paused) return;
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % SOMALI_MOTIVATIONAL_QUOTES.length);
    }, 9000);
    return () => window.clearInterval(timer);
  }, [paused]);

  const current = SOMALI_MOTIVATIONAL_QUOTES[activeIndex] ?? SOMALI_MOTIVATIONAL_QUOTES[0];

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % SOMALI_MOTIVATIONAL_QUOTES.length);
  };

  return (
    <WellnessCard className="relative overflow-hidden border-l-4 border-l-[#16A36A] bg-[#F5FBF7] dark:bg-[#10221A] border-[#D8EAE0] dark:border-[#20382D] p-4 sm:p-5">
      <div
        className="flex items-start gap-3"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={() => setPaused(false)}
      >
        <div
          aria-hidden="true"
          className="w-9 h-9 rounded-xl bg-[#123D2B] dark:bg-[#163628] text-[#E8B86D] flex items-center justify-center shrink-0 mt-0.5"
        >
          <Quote className="w-4 h-4" />
        </div>

        <div className="min-w-0 flex-1 space-y-2" aria-live="polite">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#16A36A] dark:text-[#34D399] truncate">
                {so ? 'Dhiirrigelinta Maanta' : 'Daily Motivation'}
              </span>
              <span aria-hidden="true" className="text-[#94A3B8] dark:text-[#4B6B5C]">
                ·
              </span>
              <span className="text-[10px] font-bold text-[#7C5315] dark:text-[#E8B86D] truncate">
                {so ? current.categorySo : current.categoryEn}
              </span>
            </div>

            <button
              type="button"
              onClick={handleNext}
              aria-label={so ? 'Oraahda xigta' : 'Next motivational quote'}
              className="min-h-[34px] px-2.5 rounded-lg bg-white/80 dark:bg-[#172C24] border border-[#DCE8E1] dark:border-[#243B31] hover:border-[#16A36A] text-[11px] font-bold text-[#123D2B] dark:text-[#ECF4EF] inline-flex items-center gap-0.5 shrink-0 transition"
            >
              <span>{so ? 'Xigta' : 'Next'}</span>
              <ChevronRight className="w-3.5 h-3.5 text-[#16A36A] dark:text-[#34D399]" />
            </button>
          </div>

          <blockquote
            key={current.id}
            className="text-[13.5px] sm:text-sm font-bold text-[#123D2B] dark:text-[#ECF4EF] leading-relaxed"
          >
            “{so ? current.quoteSo : current.quoteEn}”
          </blockquote>

          <div className="flex items-center justify-between gap-3 pt-0.5">
            <p className="text-[11px] text-[#5C6B63] dark:text-[#98B2A6] leading-snug">
              {so ? current.tipSo : current.tipEn}
            </p>

            <div className="flex items-center gap-1 shrink-0" role="tablist" aria-label={so ? 'Xulo oraah' : 'Select quote'}>
              {SOMALI_MOTIVATIONAL_QUOTES.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={idx === activeIndex}
                  aria-label={`${so ? 'Oraah' : 'Quote'} ${idx + 1}`}
                  onClick={() => setActiveIndex(idx)}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === activeIndex
                      ? 'w-4 bg-[#16A36A]'
                      : 'w-1.5 bg-[#C5DDD0] dark:bg-[#2A473A] hover:bg-[#16A36A]/60'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </WellnessCard>
  );
}
