import React, { useMemo, useState } from 'react';
import {
  ChevronRight,
  Clock,
  Dumbbell,
  Flame,
  HeartPulse,
  Home,
  Play,
  RotateCcw,
  ShieldCheck,
  Target,
  X,
} from 'lucide-react';
import {
  EXERCISE_CATALOG_60,
  resolveGenderedExerciseImageUrl,
  type ExerciseCatalogItem,
} from '../../data/exerciseCatalog60';
import type { AthleteGender, MuscleGroupKey } from '../workout3d/types';
import {
  GuidedWorkoutPlayerModal,
  type GuidedExerciseItem,
} from '../workout3d/GuidedWorkoutPlayerModal';
import { SemanticBanner, WellnessCard } from './ui';

type SpecialMuscleId =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'arms'
  | 'core'
  | 'glutes'
  | 'legs'
  | 'cardio';

interface SpecialMusclePreset {
  id: SpecialMuscleId;
  labelSo: string;
  labelEn: string;
  subSo: string;
  subEn: string;
  icon: 'target' | 'dumbbell' | 'flame' | 'heart';
  matchFn: (item: ExerciseCatalogItem) => number; // higher = stronger relevance, 0 = exclude
}

const SPECIAL_MUSCLE_PRESETS: SpecialMusclePreset[] = [
  {
    id: 'chest',
    labelSo: 'Xabadka',
    labelEn: 'Chest',
    subSo: 'Xoojinta & dhisidda xabadka',
    subEn: 'Chest strength & build',
    icon: 'dumbbell',
    matchFn: (item) => {
      if (item.category === 'recovery' || item.category === 'cardio') return 0;
      if (item.target_muscles[0] === 'chest') return 3;
      if (item.target_muscles.includes('chest')) return 1;
      return 0;
    },
  },
  {
    id: 'back',
    labelSo: 'Dhabarka',
    labelEn: 'Back',
    subSo: 'Dhabar adag & qaab toosan',
    subEn: 'Back strength & posture',
    icon: 'target',
    matchFn: (item) => {
      if (item.target_muscles[0] === 'back') return 3;
      if (item.category === 'upper_body' && item.target_muscles.includes('back')) return 2;
      if (item.category === 'recovery' && item.target_muscles.includes('back')) return 1;
      if (item.target_muscles.includes('back')) return 1;
      return 0;
    },
  },
  {
    id: 'shoulders',
    labelSo: 'Garbaha',
    labelEn: 'Shoulders',
    subSo: 'Garbo ballaaran & xasillan',
    subEn: 'Shoulder definition & control',
    icon: 'dumbbell',
    matchFn: (item) => {
      if (item.category === 'recovery' || item.category === 'cardio') return 0;
      if (item.target_muscles[0] === 'shoulders') return 3;
      if (item.category === 'upper_body' && item.target_muscles.includes('shoulders')) return 2;
      if (item.target_muscles.includes('shoulders')) return 1;
      return 0;
    },
  },
  {
    id: 'arms',
    labelSo: 'Gacmaha',
    labelEn: 'Arms',
    subSo: 'Biceps & Triceps xooggan',
    subEn: 'Biceps & triceps focus',
    icon: 'dumbbell',
    matchFn: (item) => {
      if (item.category !== 'upper_body') return 0;
      if (item.target_muscles[0] === 'arms') return 3;
      if (item.target_muscles.includes('arms')) return 1;
      return 0;
    },
  },
  {
    id: 'core',
    labelSo: 'Caloosha & Dhexda',
    labelEn: 'Core & Abs',
    subSo: 'Adkeynta caloosha & dhexda',
    subEn: 'Abs & core stability',
    icon: 'flame',
    matchFn: (item) => {
      if (item.category === 'core') return 3;
      if (item.target_muscles[0] === 'core') return 2;
      if (item.target_muscles.includes('core')) return 1;
      return 0;
    },
  },
  {
    id: 'glutes',
    labelSo: 'Miskaha & Glutes',
    labelEn: 'Glutes & Hips',
    subSo: 'Dhisidda & xoogga miskaha',
    subEn: 'Glute shaping & power',
    icon: 'target',
    matchFn: (item) => {
      if (item.target_muscles[0] === 'glutes') return 3;
      if (item.category === 'lower_body' && item.target_muscles.includes('glutes')) return 2;
      if (item.target_muscles.includes('glutes')) return 1;
      return 0;
    },
  },
  {
    id: 'legs',
    labelSo: 'Lugaha & Kubka',
    labelEn: 'Legs & Calves',
    subSo: 'Bowdyaha hore, dambe & kubka',
    subEn: 'Quads, hamstrings & calves',
    icon: 'dumbbell',
    matchFn: (item) => {
      const legsMuscles: MuscleGroupKey[] = ['quads', 'calves', 'legs'];
      if (item.category === 'lower_body' && legsMuscles.includes(item.target_muscles[0])) return 3;
      if (item.category === 'lower_body') return 2;
      if (item.category === 'football' && item.target_muscles.some((m) => legsMuscles.includes(m))) return 1;
      return 0;
    },
  },
  {
    id: 'cardio',
    labelSo: 'Cardio & Fat Burn',
    labelEn: 'Cardio & Fat Burn',
    subSo: 'Gubista dufanka & firfircooni',
    subEn: 'Fat burn & athletic stamina',
    icon: 'heart',
    matchFn: (item) => {
      if (item.category === 'cardio') return 3;
      if (item.category === 'football') return 2;
      return 0;
    },
  },
];

function isBodyweightItem(item: ExerciseCatalogItem): boolean {
  const eq = item.equipment.toLowerCase();
  return (
    eq.includes('qalab la') ||
    eq.includes('mat') ||
    eq.includes('kursi') ||
    eq.includes('garoon') ||
    eq.includes('jaranjaro') ||
    eq.includes('cones')
  );
}

function defaultSetsRepsForItem(item: ExerciseCatalogItem): {
  sets: number;
  reps: string;
  restSec: number;
} {
  if (item.category === 'cardio') {
    return { sets: 3, reps: '40 ilbiriqsi', restSec: 30 };
  }
  if (item.category === 'core') {
    return {
      sets: 3,
      reps: item.animation_id.includes('plank') ? '40 ilbiriqsi' : '12–15 jeer',
      restSec: 35,
    };
  }
  if (item.category === 'football') {
    return { sets: 3, reps: '30–40 ilbiriqsi', restSec: 45 };
  }
  if (item.category === 'recovery') {
    return { sets: 2, reps: '45 ilbiriqsi', restSec: 20 };
  }
  if (item.difficulty === 'Advanced') {
    return { sets: 3, reps: '8–10 jeer', restSec: 60 };
  }
  return { sets: 3, reps: '10–12 jeer', restSec: 45 };
}

function difficultyBadge(difficulty: ExerciseCatalogItem['difficulty'], so: boolean) {
  if (difficulty === 'Beginner') {
    return {
      label: so ? 'Bilow' : 'Beginner',
      cls: 'bg-[#E6F7EE] dark:bg-[#133325] text-[#0D6B45] dark:text-[#7CE5B5]',
    };
  }
  if (difficulty === 'Intermediate') {
    return {
      label: so ? 'Dhexdhexaad' : 'Intermediate',
      cls: 'bg-[#FDF4E3] dark:bg-[#3A2B12] text-[#8A5A14] dark:text-[#F6C46D]',
    };
  }
  return {
    label: so ? 'Sare' : 'Advanced',
    cls: 'bg-[#FEECEC] dark:bg-[#3A1919] text-[#A82020] dark:text-[#FCA5A5]',
  };
}

function renderPresetIcon(icon: SpecialMusclePreset['icon'], active: boolean) {
  const cls = `w-4 h-4 shrink-0 ${active ? 'text-[#E8B86D]' : 'text-[#16A36A]'}`;
  if (icon === 'flame') return <Flame className={cls} />;
  if (icon === 'heart') return <HeartPulse className={cls} />;
  if (icon === 'target') return <Target className={cls} />;
  return <Dumbbell className={cls} />;
}

interface SpecialMuscleWorkoutSectionProps {
  lang: 'so' | 'en';
  trainerGender: AthleteGender;
}

export function SpecialMuscleWorkoutSection({
  lang,
  trainerGender,
}: SpecialMuscleWorkoutSectionProps) {
  const so = lang === 'so';
  const [selectedMuscleId, setSelectedMuscleId] = useState<SpecialMuscleId | null>(null);
  const [equipmentFilter, setEquipmentFilter] = useState<'all' | 'home'>('all');
  const [sessionSize, setSessionSize] = useState<4 | 5 | 6>(5);
  const [playerOpen, setPlayerOpen] = useState(false);
  const [playerStartIdx, setPlayerStartIdx] = useState(0);
  const [doneToast, setDoneToast] = useState<string>('');

  const selectedPreset = useMemo(
    () => SPECIAL_MUSCLE_PRESETS.find((p) => p.id === selectedMuscleId) || null,
    [selectedMuscleId],
  );

  const matchedExercises = useMemo(() => {
    if (!selectedPreset) return [];
    const ranked = EXERCISE_CATALOG_60.map((item) => ({
      item,
      score: selectedPreset.matchFn(item),
    }))
      .filter((entry) => entry.score > 0)
      .filter((entry) => (equipmentFilter === 'home' ? isBodyweightItem(entry.item) : true))
      .sort((a, b) => b.score - a.score || a.item.id - b.item.id)
      .map((entry) => entry.item);

    return ranked.slice(0, sessionSize);
  }, [selectedPreset, equipmentFilter, sessionSize]);

  const guidedExercises: GuidedExerciseItem[] = useMemo(
    () =>
      matchedExercises.map((item) => {
        const rx = defaultSetsRepsForItem(item);
        return {
          id: `special-${item.id}-${item.animation_id}`,
          name: so ? item.name_so : item.name_en,
          sets: rx.sets,
          reps: rx.reps,
          restSec: rx.restSec,
          poseKey: item.animation_id,
        };
      }),
    [matchedExercises, so],
  );

  const estMinutes = useMemo(() => {
    const totalSec = guidedExercises.reduce(
      (sum, ex) => sum + ex.sets * (40 + ex.restSec),
      0,
    );
    return Math.max(8, Math.round(totalSec / 60));
  }, [guidedExercises]);

  const handleOpenPlayer = (startIdx = 0) => {
    if (guidedExercises.length === 0) return;
    setPlayerStartIdx(startIdx);
    setPlayerOpen(true);
  };

  return (
    <WellnessCard className="p-4 sm:p-5 space-y-4">
      {/* Section Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#16A36A]">
            <Target className="w-3.5 h-3.5 shrink-0" />
            <span>{so ? 'JIMICSI GAAR AH · SPECIAL' : 'SPECIAL WORKOUT · TARGET MUSCLE'}</span>
          </div>
          <h3 className="text-base sm:text-lg font-extrabold text-[#123D2B] dark:text-[#ECF4EF] leading-tight">
            {so ? 'Dooro Muruq Gaar ah' : 'Train a Specific Muscle'}
          </h3>
          <p className="text-xs text-[#5C6B63] dark:text-[#98B2A6] leading-relaxed">
            {so
              ? 'Jimicsi dheeraad ah haddii aad rabto inaad muruq gaar ah tababarto. Ma beddelayo jadwalkaaga maalinlaha ah ee FitPlan.'
              : 'Quick bonus session focused on one muscle group. Keeps your prescribed FitPlan schedule untouched.'}
          </p>
        </div>
        {selectedPreset && (
          <button
            type="button"
            onClick={() => setSelectedMuscleId(null)}
            aria-label={so ? 'Xir muruqa' : 'Clear selection'}
            className="min-h-[36px] min-w-[36px] rounded-xl border border-[#DCE5DF] dark:border-[#243B31] bg-[#F8FAF8] dark:bg-[#172C24] text-[#5C6B63] dark:text-[#98B2A6] flex items-center justify-center shrink-0 hover:text-[#123D2B] dark:hover:text-[#ECF4EF]"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {doneToast && (
        <SemanticBanner
          tone="green"
          title={so ? 'Jimicsigii gaarka ahaa waad dhammeysay!' : 'Special workout completed!'}
          body={doneToast}
        />
      )}

      {/* 8 Clean Target Muscle Cards (2-column mobile grid) */}
      <div className="grid grid-cols-2 gap-2.5">
        {SPECIAL_MUSCLE_PRESETS.map((preset) => {
          const active = selectedMuscleId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setSelectedMuscleId(active ? null : preset.id);
                setDoneToast('');
              }}
              className={`min-h-[68px] p-3 rounded-2xl border text-left transition flex flex-col justify-between gap-1.5 ${
                active
                  ? 'bg-[#123D2B] border-[#123D2B] text-white shadow-sm'
                  : 'bg-[#F8FAF8] dark:bg-[#102019] border-[#E2EAE5] dark:border-[#243B31] text-[#123D2B] dark:text-[#ECF4EF] hover:border-[#16A36A]'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                {renderPresetIcon(preset.icon, active)}
                <ChevronRight
                  className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                    active ? 'text-[#E8B86D] rotate-90' : 'text-[#94A3B8] dark:text-[#6B8478]'
                  }`}
                />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-extrabold leading-tight truncate">
                  {so ? preset.labelSo : preset.labelEn}
                </div>
                <div
                  className={`text-[10px] leading-snug truncate mt-0.5 ${
                    active ? 'text-[#DCEAE2]' : 'text-[#5C6B63] dark:text-[#98B2A6]'
                  }`}
                >
                  {so ? preset.subSo : preset.subEn}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Muscle Session Drawer */}
      {selectedPreset && (
        <div className="pt-3 border-t border-[#E8ECEA] dark:border-[#243B31] space-y-3.5">
          {/* Controls: Location + Count */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-xl bg-[#F2F6F3] dark:bg-[#102019] border border-[#DCE5DF] dark:border-[#243B31] p-0.5 gap-0.5">
              <button
                type="button"
                onClick={() => setEquipmentFilter('all')}
                className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition ${
                  equipmentFilter === 'all'
                    ? 'bg-[#123D2B] dark:bg-[#16A36A] text-white'
                    : 'text-[#5C6B63] dark:text-[#98B2A6]'
                }`}
              >
                <Dumbbell className="w-3 h-3" />
                <span>{so ? 'Dhammaan' : 'All'}</span>
              </button>
              <button
                type="button"
                onClick={() => setEquipmentFilter('home')}
                className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition ${
                  equipmentFilter === 'home'
                    ? 'bg-[#16A36A] text-white'
                    : 'text-[#5C6B63] dark:text-[#98B2A6]'
                }`}
              >
                <Home className="w-3 h-3" />
                <span>{so ? 'Guriga' : 'Home'}</span>
              </button>
            </div>

            <div className="inline-flex items-center gap-1">
              {([4, 5, 6] as const).map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => setSessionSize(cnt)}
                  className={`min-h-[32px] px-2.5 rounded-lg border text-[11px] font-extrabold font-mono-tabular transition ${
                    sessionSize === cnt
                      ? 'bg-[#E8B86D] border-[#E8B86D] text-[#123D2B]'
                      : 'bg-white dark:bg-[#172C24] border-[#DCE5DF] dark:border-[#243B31] text-[#5C6B63] dark:text-[#98B2A6]'
                  }`}
                >
                  {cnt}
                </button>
              ))}
            </div>
          </div>

          {/* Summary Bar + Start Button */}
          {matchedExercises.length > 0 ? (
            <>
              <div className="rounded-2xl bg-[#EFFAF4] dark:bg-[#10281E] border border-[#BCE6D1] dark:border-[#1E4735] p-3 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="font-extrabold text-[#123D2B] dark:text-[#ECF4EF] truncate">
                    {so
                      ? `Tababarka Gaarka ah: ${selectedPreset.labelSo}`
                      : `Special Session: ${selectedPreset.labelEn}`}
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono-tabular font-bold text-[#0D6B45] dark:text-[#7CE5B5] shrink-0">
                    <Clock className="w-3.5 h-3.5" />
                    ~{estMinutes} {so ? 'daq' : 'min'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenPlayer(0)}
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#16A36A] hover:bg-[#128A59] text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 transition"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>
                    {so
                      ? `Bilow Jimicsiga ${selectedPreset.labelSo} (${matchedExercises.length} jimicsi)`
                      : `Start ${selectedPreset.labelEn} Session (${matchedExercises.length})`}
                  </span>
                </button>
              </div>

              {/* Curated Exercise List */}
              <div className="space-y-2">
                {matchedExercises.map((item, idx) => {
                  const rx = defaultSetsRepsForItem(item);
                  const diff = difficultyBadge(item.difficulty, so);
                  const thumbUrl = resolveGenderedExerciseImageUrl(
                    item.animation_id,
                    trainerGender,
                  );

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleOpenPlayer(idx)}
                      className="w-full text-left p-2.5 rounded-2xl bg-[#F8FAF8] dark:bg-[#102019] hover:bg-[#EFF6F2] dark:hover:bg-[#172C24] border border-[#E2EAE5] dark:border-[#243B31] hover:border-[#16A36A]/60 flex items-center gap-3 transition"
                    >
                      <img
                        src={thumbUrl}
                        alt={so ? item.name_so : item.name_en}
                        loading="lazy"
                        decoding="async"
                        className="w-16 h-12 rounded-xl object-cover bg-[#EEF2F6] dark:bg-[#172C24] border border-[#DCE5DF] dark:border-[#243B31] shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-extrabold text-[#123D2B] dark:text-[#ECF4EF] truncate">
                          {idx + 1}. {so ? item.name_so : item.name_en}
                        </div>
                        <div className="text-[11px] text-[#5C6B63] dark:text-[#98B2A6] truncate mt-0.5 font-mono-tabular">
                          {rx.sets} × {rx.reps} · {rx.restSec}s {so ? 'nasasho' : 'rest'}
                        </div>
                        <div className="flex items-center gap-1.5 mt-1">
                          <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${diff.cls}`}>
                            {diff.label}
                          </span>
                          <span className="text-[10px] text-[#5C6B63] dark:text-[#98B2A6] truncate">
                            {item.equipment}
                          </span>
                        </div>
                      </div>
                      <span className="w-9 h-9 rounded-xl bg-white dark:bg-[#172C24] border border-[#DCE5DF] dark:border-[#243B31] text-[#16A36A] flex items-center justify-center shrink-0">
                        <Play className="w-4 h-4 fill-current" />
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5 text-[11px] text-[#5C6B63] dark:text-[#98B2A6] pt-1">
                <ShieldCheck className="w-3.5 h-3.5 text-[#16A36A] shrink-0" />
                <span>
                  {so
                    ? 'Jimicsigan gaarka ahi ma taabanayo jadwalkaaga FitPlan ee maanta.'
                    : 'This bonus session does not alter your prescribed FitPlan workout.'}
                </span>
              </div>
            </>
          ) : (
            <div className="rounded-2xl bg-[#F8FAF8] dark:bg-[#102019] border border-[#E2EAE5] dark:border-[#243B31] p-4 text-center space-y-2">
              <p className="text-xs font-semibold text-[#5C6B63] dark:text-[#98B2A6]">
                {so
                  ? 'Muruqan ma laha jimicsi qalab la’aan ah — taabo "Dhammaan" si aad u aragto jimicsiyada qalabka leh.'
                  : 'No equipment-free exercises found for this muscle — switch to "All" to view options.'}
              </p>
              <button
                type="button"
                onClick={() => setEquipmentFilter('all')}
                className="min-h-[36px] px-3.5 rounded-xl bg-[#123D2B] text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{so ? 'Muuji Dhammaan' : 'Show All'}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Dedicated Guided Player for the Special Muscle Session (never mutates daily FitPlan schedule!) */}
      {playerOpen && selectedPreset && guidedExercises.length > 0 && (
        <GuidedWorkoutPlayerModal
          lang={lang}
          sessionTitle={
            so
              ? `Jimicsi Gaar ah: ${selectedPreset.labelSo}`
              : `Special Workout: ${selectedPreset.labelEn}`
          }
          trainerGender={trainerGender}
          exercises={guidedExercises}
          initialIndex={playerStartIdx}
          onMarkExerciseDone={() => {
            // Bonus session is intentionally independent from FitPlan's locked daily tracker
          }}
          onCompleteWorkout={(durSec) => {
            const mins = Math.max(1, Math.round(durSec / 60));
            setDoneToast(
              so
                ? `Waad dhammeysay tababarka gaarka ah ee ${selectedPreset.labelSo} (~${mins} daq). Jadwalkaaga FitPlan weli wuxuu ku jiraa booskiisii.`
                : `You completed your ${selectedPreset.labelEn} bonus session (~${mins} min). Your daily FitPlan schedule remains unchanged.`,
            );
            setPlayerOpen(false);
          }}
          onClose={() => setPlayerOpen(false)}
        />
      )}
    </WellnessCard>
  );
}
