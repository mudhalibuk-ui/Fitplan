import React, { useMemo, useState } from 'react';
import { Box, ChevronDown, ChevronUp, Film, Play, Search, X } from 'lucide-react';
import {
  EXERCISE_CATALOG_60,
  EXERCISE_CATEGORY_META,
  EXERCISE_GOAL_META,
  recommendExercisesForGoal,
  type ExerciseCategoryKey,
  type ExerciseGoalKey,
  type ExerciseCatalogItem,
} from '../../data/exerciseCatalog60';
import type { AthleteGender } from './types';
import { useExerciseVeoVideos } from './useExerciseVeoVideos';
import { ProceduralThreeExerciseViewer } from './ProceduralThreeExerciseViewer';

interface ExerciseCatalog60BrowserProps {
  lang: 'so' | 'en';
  defaultGender?: AthleteGender;
}

const DIFFICULTY_BADGE: Record<ExerciseCatalogItem['difficulty'], { labelSo: string; cls: string }> = {
  Beginner: { labelSo: 'Bilow', cls: 'bg-[#E6F7EE] text-[#0D6B45]' },
  Intermediate: { labelSo: 'Dhexdhexaad', cls: 'bg-[#FDF4E3] text-[#8A5A14]' },
  Advanced: { labelSo: 'Sare', cls: 'bg-[#FEECEC] text-[#A82020]' },
};

export function ExerciseCatalog60Browser({
  lang,
  defaultGender = 'rag',
}: ExerciseCatalog60BrowserProps) {
  const so = lang === 'so';
  const [expanded, setExpanded] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<ExerciseCategoryKey | 'all'>('all');
  const [selectedGoal, setSelectedGoal] = useState<ExerciseGoalKey | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [previewGender, setPreviewGender] = useState<AthleteGender>(defaultGender);
  const [activeItem, setActiveItem] = useState<ExerciseCatalogItem | null>(null);
  const [previewMode, setPreviewMode] = useState<'auto' | '3d'>('auto');

  const { getVideo, counts } = useExerciseVeoVideos();

  React.useEffect(() => {
    setPreviewGender(defaultGender);
  }, [defaultGender]);

  const filteredExercises = useMemo(() => {
    const base =
      selectedGoal === 'all'
        ? EXERCISE_CATALOG_60
        : recommendExercisesForGoal(selectedGoal, previewGender);
    const q = searchQuery.trim().toLowerCase();
    return base.filter((item) => {
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        item.name_so.toLowerCase().includes(q) ||
        item.name_en.toLowerCase().includes(q) ||
        item.animation_id.toLowerCase().includes(q) ||
        item.equipment.toLowerCase().includes(q)
      );
    });
  }, [selectedCategory, selectedGoal, previewGender, searchQuery]);

  const activeVideo = activeItem ? getVideo(activeItem.animation_id, previewGender) : null;
  const showActiveVideo = Boolean(activeVideo) && previewMode !== '3d';

  return (
    <section
      aria-label={so ? 'Kaydka 60-ka Jimicsi ee FitPlan' : 'FitPlan 60-Exercise Library'}
      className="rounded-2xl bg-white border border-[#D4DFD8] shadow-[0_8px_28px_rgba(18,61,43,0.06)] overflow-hidden"
    >
      {/* Header Toggle */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-4 py-3.5 bg-[#123D2B] text-white flex items-center justify-between gap-3 text-left"
      >
        <div className="min-w-0">
          <div className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#7CE5B5]">
            {so ? 'KAYDKA BUUXA · 60 JIMICSI (120 BOOS)' : 'MASTER LIBRARY · 60 EXERCISES (120 SLOTS)'}
          </div>
          <h3 className="text-sm sm:text-base font-extrabold truncate mt-0.5">
            {so
              ? 'Dhammaan 60-ka Jimicsi ee FitPlan'
              : 'All 60 FitPlan Exercises'}
          </h3>
          <p className="text-[11px] text-[#DCEAE2] mt-0.5">
            {so
              ? `${counts.rag}/60 Veo Rag · ${counts.dumar}/60 Veo Dumar · 60/60 3D Live`
              : `${counts.rag}/60 Male Veo · ${counts.dumar}/60 Female Veo · 60/60 3D Live`}
          </p>
        </div>
        {expanded ? (
          <ChevronUp className="w-5 h-5 text-[#7CE5B5] shrink-0" />
        ) : (
          <ChevronDown className="w-5 h-5 text-[#7CE5B5] shrink-0" />
        )}
      </button>

      {expanded && (
        <div className="p-3.5 sm:p-4 space-y-3.5">
          {/* Gender Preview Switch + Search */}
          <div className="flex flex-col sm:flex-row gap-2 sm:items-center justify-between">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#5C6B63] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={so ? 'Raadi jimicsi (t. Squat, Burpee, Plank)...' : 'Search exercises...'}
                className="w-full min-h-[40px] pl-9 pr-3 rounded-xl bg-[#F8FAF8] border border-[#DCE5DF] text-xs font-medium text-[#123D2B] placeholder:text-[#78887F] focus:outline-none focus:border-[#16A36A]"
              />
            </div>

            <div className="inline-flex rounded-xl bg-[#F2F6F3] border border-[#DCE5DF] p-0.5 gap-0.5 shrink-0 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setPreviewGender('rag')}
                className={`min-h-[34px] px-3 rounded-lg text-[11px] font-extrabold transition ${
                  previewGender === 'rag'
                    ? 'bg-[#123D2B] text-white'
                    : 'text-[#5C6B63] hover:text-[#123D2B]'
                }`}
              >
                {so ? 'Rag' : 'Male'}
              </button>
              <button
                type="button"
                onClick={() => setPreviewGender('dumar')}
                className={`min-h-[34px] px-3 rounded-lg text-[11px] font-extrabold transition ${
                  previewGender === 'dumar'
                    ? 'bg-[#16A36A] text-white'
                    : 'text-[#5C6B63] hover:text-[#123D2B]'
                }`}
              >
                {so ? 'Dumar Xijaaban' : 'Modest Female'}
              </button>
            </div>
          </div>

          {/* Goal Filter */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            <button
              type="button"
              onClick={() => setSelectedGoal('all')}
              className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 transition ${
                selectedGoal === 'all'
                  ? 'bg-[#123D2B] text-white'
                  : 'bg-[#F2F6F3] text-[#5C6B63] hover:text-[#123D2B]'
              }`}
            >
              {so ? 'Dhammaan Yoolalka' : 'All Goals'}
            </button>
            {EXERCISE_GOAL_META.map((goal) => (
              <button
                key={goal.key}
                type="button"
                onClick={() => setSelectedGoal(goal.key)}
                className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 transition ${
                  selectedGoal === goal.key
                    ? 'bg-[#E8B86D] text-[#123D2B]'
                    : 'bg-[#F2F6F3] text-[#5C6B63] hover:text-[#123D2B]'
                }`}
              >
                {so ? goal.labelSo : goal.labelEn}
              </button>
            ))}
          </div>

          {/* Category Filter Pills (6 exact sections) */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`min-h-[32px] px-3 rounded-xl text-[11px] font-extrabold whitespace-nowrap shrink-0 transition ${
                selectedCategory === 'all'
                  ? 'bg-[#16A36A] text-white'
                  : 'bg-white border border-[#DCE5DF] text-[#123D2B] hover:border-[#16A36A]'
              }`}
            >
              {so ? 'Dhammaan (60)' : 'All (60)'}
            </button>
            {EXERCISE_CATEGORY_META.map((cat) => (
              <button
                key={cat.key}
                type="button"
                onClick={() => setSelectedCategory(cat.key)}
                className={`min-h-[32px] px-3 rounded-xl text-[11px] font-extrabold whitespace-nowrap shrink-0 transition ${
                  selectedCategory === cat.key
                    ? 'bg-[#16A36A] text-white'
                    : 'bg-white border border-[#DCE5DF] text-[#123D2B] hover:border-[#16A36A]'
                }`}
              >
                {so ? cat.labelSo : cat.labelEn} ({cat.count})
              </button>
            ))}
          </div>

          {/* Count line */}
          <div className="text-[11px] font-bold text-[#5C6B63]">
            {so
              ? `Waxaa muuqda ${filteredExercises.length} / 60 jimicsi`
              : `Showing ${filteredExercises.length} / 60 exercises`}
          </div>

          {/* Scrollable Compact Grid of 60 Exercises */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[360px] overflow-y-auto pr-0.5">
            {filteredExercises.map((item) => {
              const hasVeo = Boolean(getVideo(item.animation_id, previewGender));
              const diff = DIFFICULTY_BADGE[item.difficulty];
              const thumbUrl = `/api/exercise-images/${previewGender}/${item.animation_id}.jpg`;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveItem(item);
                    setPreviewMode(hasVeo ? 'auto' : '3d');
                  }}
                  className="text-left p-2 rounded-xl bg-[#F8FAF8] hover:bg-[#EFF6F2] border border-[#E2EAE5] hover:border-[#16A36A]/60 flex items-center justify-between gap-2.5 transition"
                >
                  <img
                    src={thumbUrl}
                    alt={so ? item.name_so : item.name_en}
                    loading="lazy"
                    decoding="async"
                    className="w-14 h-11 rounded-lg object-cover bg-[#EEF2F6] border border-[#DCE5DF] shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-mono-tabular font-extrabold text-[#16A36A] shrink-0">
                        #{item.id}
                      </span>
                      <span className="text-xs font-extrabold text-[#123D2B] truncate">
                        {so ? item.name_so : item.name_en}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#5C6B63] truncate mt-0.5">
                      {item.name_en} · {item.equipment}
                    </div>
                    <div className="flex items-center gap-1.5 mt-1">
                      <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${diff.cls}`}>
                        {so ? diff.labelSo : item.difficulty}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-extrabold ${
                          hasVeo ? 'text-[#0D6B45]' : 'text-[#5C6B63]'
                        }`}
                      >
                        {hasVeo ? (
                          <>
                            <Film className="w-3 h-3 text-[#16A36A]" />
                            Veo MP4
                          </>
                        ) : (
                          <>
                            <Box className="w-3 h-3 text-[#123D2B]" />
                            3D Live
                          </>
                        )}
                      </span>
                    </div>
                  </div>
                  <span className="w-8 h-8 rounded-lg bg-white border border-[#DCE5DF] text-[#123D2B] flex items-center justify-center shrink-0">
                    <Play className="w-3.5 h-3.5" />
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Lightweight Live Preview Modal for any of the 60 exercises */}
      {activeItem && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveItem(null);
          }}
        >
          <div className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl">
            <div className="px-4 py-3 bg-[#123D2B] text-white flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#7CE5B5] truncate">
                  #{activeItem.id} · {activeItem.animation_id} ·{' '}
                  {previewGender === 'dumar' ? 'Dumar Xijaaban' : 'Rag'}
                </div>
                <div className="text-sm font-extrabold truncate">
                  {so ? activeItem.name_so : activeItem.name_en} ({activeItem.name_en})
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveItem(null)}
                aria-label={so ? 'Xir' : 'Close'}
                className="min-h-[36px] min-w-[36px] rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative aspect-[4/3] w-full bg-[#EEF2F6]">
              {showActiveVideo && activeVideo ? (
                <video
                  key={activeVideo.url}
                  src={activeVideo.url}
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="w-full h-full object-contain bg-[#EEF2F6]"
                />
              ) : (
                <ProceduralThreeExerciseViewer
                  poseKey={activeItem.animation_id}
                  gender={previewGender}
                  muscles={activeItem.target_muscles}
                  isPlaying
                  speedMultiplier={1}
                  title={activeItem.name_so}
                  showResetButton
                  className="w-full h-full"
                />
              )}
            </div>

            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="inline-flex rounded-xl bg-[#F2F6F3] border border-[#DCE5DF] p-0.5 gap-0.5">
                  <button
                    type="button"
                    onClick={() => setPreviewGender('rag')}
                    className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-extrabold ${
                      previewGender === 'rag' ? 'bg-[#123D2B] text-white' : 'text-[#5C6B63]'
                    }`}
                  >
                    Rag
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewGender('dumar')}
                    className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-extrabold ${
                      previewGender === 'dumar' ? 'bg-[#16A36A] text-white' : 'text-[#5C6B63]'
                    }`}
                  >
                    Dumar Xijaaban
                  </button>
                </div>

                {activeVideo && (
                  <button
                    type="button"
                    onClick={() => setPreviewMode((m) => (m === '3d' ? 'auto' : '3d'))}
                    className="min-h-[30px] px-2.5 rounded-lg border border-[#DCE5DF] text-[11px] font-bold text-[#123D2B]"
                  >
                    {previewMode === '3d' ? 'Daawo Veo MP4' : 'Daawo 3D 360°'}
                  </button>
                )}
              </div>

              <p className="text-xs text-[#33443C] leading-relaxed">{activeItem.instruction_so}</p>

              <div className="flex flex-wrap gap-1.5 text-[10px] font-bold text-[#5C6B63]">
                <span className="px-2 py-1 rounded-md bg-[#F2F6F3]">
                  Qalab: {activeItem.equipment}
                </span>
                <span className="px-2 py-1 rounded-md bg-[#F2F6F3]">
                  Heerka: {activeItem.difficulty}
                </span>
                <span className="px-2 py-1 rounded-md bg-[#FEECEC] text-[#A82020]">
                  Murqaha: {activeItem.target_muscles.join(', ')}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
