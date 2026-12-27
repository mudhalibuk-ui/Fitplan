import React, { useEffect, useRef, useState } from 'react';
import {
  Box,
  ChevronDown,
  ChevronUp,
  Film,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { ProceduralThreeExerciseViewer } from './ProceduralThreeExerciseViewer';
import { QUICK_SHOWCASE_POSES, getPresetMetaForPose } from './proceduralPoseEngine';
import { getExerciseFrameSpec, type AthleteGender } from './types';
import { useExerciseVeoVideos } from './useExerciseVeoVideos';

type SpeedKey = 'slow' | 'normal' | 'fast';
type ViewMode = 'veo' | '3d';

const SPEED_CONFIG: Record<SpeedKey, { multiplier: number; label: string; next: SpeedKey }> = {
  slow: { multiplier: 0.6, label: '0.6x', next: 'normal' },
  normal: { multiplier: 1.0, label: '1.0x', next: 'fast' },
  fast: { multiplier: 1.5, label: '1.5x', next: 'slow' },
};

interface ExerciseVideoDemoExampleProps {
  lang: 'so' | 'en';
  defaultGender?: AthleteGender;
}

export function ExerciseVideoDemoExample({
  lang,
  defaultGender = 'rag',
}: ExerciseVideoDemoExampleProps) {
  const so = lang === 'so';
  const [expanded, setExpanded] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>('veo');
  const [playing, setPlaying] = useState(true);
  const [speedKey, setSpeedKey] = useState<SpeedKey>('normal');
  const [activePose, setActivePose] = useState<string>('squat');
  const [gender, setGender] = useState<AthleteGender>(defaultGender);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    setGender(defaultGender);
  }, [defaultGender]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const { byGender, counts, getVideo, isGenerating, getError, generateVideo } =
    useExerciseVeoVideos();

  const meta = getPresetMetaForPose(activePose);
  const frameSpec = getExerciseFrameSpec(activePose);
  const speed = SPEED_CONFIG[speedKey];
  const savedVideo = getVideo(activePose, gender);
  const generatingNow = isGenerating(activePose, gender);
  const genError = getError(activePose, gender);
  const activeGenderMap = byGender[gender];
  const activeGenderPoster = `/api/exercise-images/${gender}/${activePose}.jpg`;

  useEffect(() => {
    if (viewMode !== 'veo' || !savedVideo) return;
    const video = videoRef.current;
    if (!video) return;
    video.playbackRate = speed.multiplier;
    if (playing) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  }, [viewMode, savedVideo, playing, speed.multiplier]);

  if (!expanded) {
    return (
      <button
        type="button"
        onClick={() => setExpanded(true)}
        className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl bg-[#F0F7F3] hover:bg-[#E4F1EA] border border-[#16A36A]/40 text-[#123D2B] text-xs font-extrabold flex items-center justify-between gap-2 transition"
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          <Film className="w-4 h-4 text-[#16A36A] shrink-0" />
          <span className="truncate">
            {so ? 'Fur Muuqaalka Jimicsiga (Veo AI Video)' : 'Open Exercise Video (Veo AI)'}
          </span>
        </span>
        <ChevronDown className="w-4 h-4 text-[#16A36A] shrink-0" />
      </button>
    );
  }

  return (
    <section
      aria-label={so ? 'Fiidiyowga Veo AI ee Jimicsiga' : 'Veo AI Exercise Video'}
      className="rounded-2xl bg-white border border-[#D4DFD8] shadow-[0_8px_28px_rgba(18,61,43,0.08)] overflow-hidden"
    >
      {/* Header Bar */}
      <div className="px-3.5 py-2.5 bg-[#123D2B] text-white flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#16A36A]/25 border border-[#16A36A]/50 flex items-center justify-center shrink-0">
            {viewMode === 'veo' ? (
              <Film className="w-4 h-4 text-[#7CE5B5]" />
            ) : (
              <Box className="w-4 h-4 text-[#7CE5B5]" />
            )}
          </div>
          <div className="min-w-0">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#7CE5B5] flex items-center gap-1.5 truncate">
              <span
                className={`inline-block w-1.5 h-1.5 rounded-full ${
                  savedVideo ? 'bg-[#4ADE80]' : 'bg-[#E8B86D]'
                }`}
              />
              <span>
                {viewMode === '3d'
                  ? '3D LIVE · 360°'
                  : savedVideo
                    ? so
                      ? `VEO AI · ${gender === 'dumar' ? 'DUMAR XIJAABAN' : 'RAG ASTURAN'}`
                      : `VEO AI · ${gender === 'dumar' ? 'MODEST FEMALE' : 'MALE'}`
                    : so
                      ? `${gender === 'dumar' ? 'DUMAR XIJAABAN' : 'RAG'} → VEO AI`
                      : `${gender === 'dumar' ? 'MODEST FEMALE' : 'MALE'} → VEO AI`}
              </span>
            </div>
            <div className="text-xs font-bold truncate">
              {so ? meta.labelSo : meta.labelEn} · {counts.totalReady}/{counts.totalSlots}{' '}
              {so ? 'diyaar' : 'ready'}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setExpanded(false)}
          aria-label={so ? 'Qari muuqaalka' : 'Collapse video'}
          className="min-h-[32px] min-w-[32px] rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0 transition"
        >
          <ChevronUp className="w-4 h-4" />
        </button>
      </div>

      {/* Main Stage */}
      <div className="relative aspect-[16/10] max-h-[300px] w-full bg-[#EEF2F6] overflow-hidden">
        {viewMode === '3d' ? (
          webglFailed ? (
            <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center gap-2 text-[#5C6B63]">
              <div className="text-sm font-extrabold text-[#123D2B]">
                {so ? meta.labelSo : meta.labelEn}
              </div>
              <p className="text-xs leading-relaxed max-w-xs">
                {so
                  ? '3D WebGL ma furna qalabkan. Ku laabo qaybta Veo AI Video.'
                  : '3D WebGL is unavailable on this device. Switch back to Veo AI Video.'}
              </p>
            </div>
          ) : (
            <ProceduralThreeExerciseViewer
              poseKey={activePose}
              gender={gender}
              muscles={meta.muscles}
              isPlaying={playing}
              speedMultiplier={speed.multiplier}
              title={so ? meta.labelSo : meta.labelEn}
              showResetButton
              className="w-full h-full"
              onWebGLError={() => setWebglFailed(true)}
            />
          )
        ) : savedVideo ? (
          <video
            ref={videoRef}
            key={savedVideo.url}
            src={savedVideo.url}
            poster={activeGenderPoster}
            autoPlay={playing}
            loop
            muted
            playsInline
            className="w-full h-full object-contain bg-[#EEF2F6]"
          />
        ) : gender === 'dumar' ? (
          <div className="relative w-full h-full">
            <ProceduralThreeExerciseViewer
              poseKey={activePose}
              gender="dumar"
              muscles={meta.muscles}
              isPlaying={playing}
              speedMultiplier={speed.multiplier}
              title={so ? meta.labelSo : meta.labelEn}
              showResetButton={false}
              className="w-full h-full"
              onWebGLError={() => setWebglFailed(true)}
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#123D2B]/90 via-[#123D2B]/45 to-transparent pt-10 pb-3 px-3 flex flex-col items-center gap-2 z-10">
              {generatingNow ? (
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#123D2B] text-white text-xs font-extrabold shadow-md">
                  <Loader2 className="w-4 h-4 animate-spin text-[#7CE5B5]" />
                  <span>
                    {so
                      ? 'Waxaa la samaynayaa sawirka & fiidiyowga dumarka...'
                      : 'Generating modest female photo & video...'}
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void generateVideo(activePose, 'dumar')}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#16A36A] hover:bg-[#128A59] text-white text-xs font-extrabold inline-flex items-center gap-2 shadow-lg transition"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>
                    {so
                      ? 'Samee Fiidiyow Dumar Xijaaban (Veo AI)'
                      : 'Generate Modest Female Video (Veo AI)'}
                  </span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="relative w-full h-full">
            <img
              src={frameSpec.frames[0]}
              alt={so ? meta.labelSo : meta.labelEn}
              className={`w-full h-full object-contain bg-[#EEF2F6] transition duration-300 ${
                generatingNow ? 'opacity-65 scale-[1.01]' : 'opacity-100'
              }`}
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#123D2B]/90 via-[#123D2B]/45 to-transparent pt-10 pb-3 px-3 flex flex-col items-center gap-2">
              {generatingNow ? (
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#123D2B] text-white text-xs font-extrabold shadow-md">
                  <Loader2 className="w-4 h-4 animate-spin text-[#7CE5B5]" />
                  <span>
                    {so
                      ? 'Veo AI wuu dhaqaajinayaa sawirkan (~30–60s)...'
                      : 'Veo AI is animating this photo (~30–60s)...'}
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void generateVideo(activePose, 'rag')}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#16A36A] hover:bg-[#128A59] text-white text-xs font-extrabold inline-flex items-center gap-2 shadow-lg transition"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>
                    {so
                      ? 'Ku dhaqaaji Sawirkan Veo AI (MP4)'
                      : 'Animate This Photo with Veo AI'}
                  </span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Top-Right Compact Controls */}
        {(viewMode === '3d' || savedVideo || gender === 'dumar') && (
          <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5 z-10">
            {viewMode === 'veo' && savedVideo && (
              <button
                type="button"
                disabled={generatingNow}
                onClick={() => void generateVideo(activePose, gender, true)}
                className="min-h-[34px] min-w-[34px] rounded-xl bg-white border border-[#D4DFD8] text-[#123D2B] shadow-xs hover:border-[#16A36A] disabled:opacity-50 flex items-center justify-center transition"
                title={so ? 'Dib u samee fiidiyowga' : 'Regenerate video'}
                aria-label={so ? 'Dib u samee fiidiyowga' : 'Regenerate video'}
              >
                {generatingNow ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => setSpeedKey((k) => SPEED_CONFIG[k].next)}
              className="min-h-[34px] px-2.5 rounded-xl bg-white border border-[#D4DFD8] text-[11px] font-extrabold text-[#123D2B] shadow-xs hover:border-[#16A36A] transition"
              title={so ? 'Beddel xawaaraha' : 'Change speed'}
            >
              {speed.label}
            </button>
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              aria-label={playing ? (so ? 'Haki' : 'Pause') : so ? 'Daar' : 'Play'}
              className="min-h-[34px] min-w-[34px] rounded-xl bg-[#123D2B] hover:bg-[#16A36A] text-white flex items-center justify-center shadow-xs transition"
            >
              {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </button>
          </div>
        )}
      </div>

      {/* Controls Footer: Gender Switcher (24 Rag / 24 Dumar) + Mode + Quick Chips */}
      <div className="p-3 bg-[#F8FAF8] border-t border-[#E4EAE6] space-y-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="inline-flex rounded-xl bg-white border border-[#E4EAE6] p-0.5 gap-0.5">
            <button
              type="button"
              onClick={() => setGender('rag')}
              className={`min-h-[28px] px-2.5 rounded-lg text-[10px] font-extrabold transition ${
                gender === 'rag'
                  ? 'bg-[#123D2B] text-white'
                  : 'text-[#5C6B63] hover:text-[#123D2B]'
              }`}
            >
              {so ? `Rag (${counts.rag}/60)` : `Male (${counts.rag}/60)`}
            </button>
            <button
              type="button"
              onClick={() => setGender('dumar')}
              className={`min-h-[28px] px-2.5 rounded-lg text-[10px] font-extrabold transition ${
                gender === 'dumar'
                  ? 'bg-[#16A36A] text-white'
                  : 'text-[#5C6B63] hover:text-[#123D2B]'
              }`}
            >
              {so ? `Dumar (${counts.dumar}/60)` : `Female (${counts.dumar}/60)`}
            </button>
          </div>

          <div className="inline-flex rounded-xl bg-white border border-[#E4EAE6] p-0.5 gap-0.5">
            <button
              type="button"
              onClick={() => setViewMode('veo')}
              className={`min-h-[28px] px-2.5 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 transition ${
                viewMode === 'veo'
                  ? 'bg-[#123D2B] text-white'
                  : 'text-[#5C6B63] hover:text-[#123D2B]'
              }`}
            >
              <Film className="w-3 h-3" />
              <span>Veo AI</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('3d')}
              className={`min-h-[28px] px-2.5 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 transition ${
                viewMode === '3d'
                  ? 'bg-[#123D2B] text-white'
                  : 'text-[#5C6B63] hover:text-[#123D2B]'
              }`}
            >
              <Box className="w-3 h-3" />
              <span>3D 360°</span>
            </button>
          </div>
        </div>

        {/* Quick Exercise Selector Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
          {QUICK_SHOWCASE_POSES.map((preset) => {
            const isSelected = activePose === preset.poseKey;
            const hasVideo = Boolean(activeGenderMap[preset.poseKey]);
            return (
              <button
                key={preset.poseKey}
                type="button"
                onClick={() => {
                  setActivePose(preset.poseKey);
                  setPlaying(true);
                }}
                className={`min-h-[32px] px-3 rounded-xl text-[11px] font-extrabold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition ${
                  isSelected
                    ? 'bg-[#16A36A] text-white shadow-xs'
                    : 'bg-white border border-[#E4EAE6] text-[#123D2B] hover:border-[#16A36A]'
                }`}
              >
                {hasVideo && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      isSelected ? 'bg-white' : 'bg-[#16A36A]'
                    }`}
                  />
                )}
                <span>{so ? preset.labelSo : preset.labelEn}</span>
              </button>
            );
          })}
        </div>

        {genError && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-[11px] font-semibold text-red-800">
            {genError}
          </div>
        )}

        <p className="text-[11px] text-[#5C6B63] leading-relaxed">
          {savedVideo
            ? so
              ? 'Fiidiyowgan waxaa toos looga sameeyay Veo AI, waana la kaydiyay si uu isla markiiba ugu ciyaaro.'
              : 'This looping MP4 was generated using Veo AI and cached for instant replay.'
            : gender === 'dumar'
              ? so
                ? 'Hadda dumarku waxay si toos ah u arkayaan 3D Xijaaban oo dhaqaaqaya; marka API credits-ka lagu shubo waxaan isla halkan ka samayn doonnaa 60-ka fiidiyow ee dumarka (120/120).'
                : 'Modest female 3D live preview is active now; once AI Studio billing credits are topped up, generate the 60 modest female Veo AI MP4 videos here.'
              : so
                ? 'Riix "Ku dhaqaaji Sawirkan Veo AI" si aad fiidiyow dhab ah (MP4) ugu samayso.'
                : 'Tap "Animate This Photo with Veo AI" to generate a real looping MP4 video.'}
        </p>
      </div>
    </section>
  );
}
