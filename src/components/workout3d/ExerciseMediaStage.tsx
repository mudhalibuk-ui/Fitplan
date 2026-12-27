import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Box,
  Film,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  getExerciseFrameSpec,
  is3DModelFormat,
  isVideoFormat,
  type AthleteGender,
  type Exercise3DAssetSpec,
} from './types';
import {
  resolveExerciseAnimationId,
  resolveGenderedExerciseImageUrl,
} from '../../data/exerciseCatalog60';
import { ThreeExerciseViewer } from './ThreeExerciseViewer';
import { ProceduralThreeExerciseViewer } from './ProceduralThreeExerciseViewer';
import { useExerciseVeoVideos } from './useExerciseVeoVideos';

interface ExerciseMediaStageProps {
  asset: Exercise3DAssetSpec;
  title: string;
  cue: string;
  phaseLabels: [string, string];
  activeFrame: 0 | 1;
  isPlaying: boolean;
  speedLabel: string;
  speedMultiplier?: number;
  isZoomed: boolean;
  imgFailed: boolean;
  onImgError: () => void;
  onTogglePlay: () => void;
  onCycleSpeed: () => void;
  onToggleZoom: () => void;
  onSelectPhase: (frameIdx: 0 | 1) => void;
}

export function ExerciseMediaStage({
  asset,
  title,
  cue,
  phaseLabels,
  activeFrame,
  isPlaying,
  speedLabel,
  speedMultiplier = 1,
  isZoomed,
  imgFailed,
  onImgError,
  onTogglePlay,
  onCycleSpeed,
  onToggleZoom,
  onSelectPhase,
}: ExerciseMediaStageProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [modelError, setModelError] = useState<string | null>(null);
  const [proceduralWebglFailed, setProceduralWebglFailed] = useState(false);
  const [show3DMode, setShow3DMode] = useState(false);
  const [retryToken, setRetryToken] = useState<number>(0);

  const trainerGender: AthleteGender =
    asset.trainerType === 'female_hijab_modest' ? 'dumar' : 'rag';
  const resolvedAnimId = resolveExerciseAnimationId(asset.poseKey, title);
  const { getVideo, isGenerating, getError, generateVideo } = useExerciseVeoVideos();
  const veoVideo = getVideo(resolvedAnimId, trainerGender) || getVideo(asset.poseKey, trainerGender);
  const isGeneratingVeo = isGenerating(resolvedAnimId, trainerGender);
  const veoError = getError(resolvedAnimId, trainerGender);
  const genderedPoster = resolveGenderedExerciseImageUrl(resolvedAnimId, trainerGender, title);

  const isExternalVideo = asset.assetStatus === 'ready' && isVideoFormat(asset.mediaType);
  const isVeoVideo = Boolean(veoVideo) && !show3DMode && !isExternalVideo;
  const activeVideoUrl = isExternalVideo ? asset.primaryAssetUrl : veoVideo?.url || '';
  const isAnyVideo = isExternalVideo || isVeoVideo;

  const isExternal3DModel =
    asset.assetStatus === 'ready' && is3DModelFormat(asset.mediaType) && !modelError;
  const showFemale3DFallback =
    trainerGender === 'dumar' && !isAnyVideo && !isExternal3DModel && !proceduralWebglFailed;
  const isLiveProcedural3D =
    (show3DMode || showFemale3DFallback) && !isExternal3DModel && !proceduralWebglFailed;
  const isInteractive3D = isExternal3DModel || isLiveProcedural3D;

  useEffect(() => {
    setModelError(null);
    setProceduralWebglFailed(false);
    setShow3DMode(false);
  }, [asset.primaryAssetUrl, asset.mediaType, asset.trainerType, asset.poseKey]);

  useEffect(() => {
    if (!isAnyVideo) return;
    const video = videoRef.current;
    if (!video) return;
    video.playbackRate = Math.max(0.25, Math.min(2.5, speedMultiplier || 1));
    if (isPlaying) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  }, [isAnyVideo, isPlaying, speedMultiplier, activeVideoUrl]);

  const fallbackFrames = getExerciseFrameSpec(asset.poseKey).frames;
  const placeholderPrimaryUrl =
    asset.assetStatus === 'pending_external_asset' ? asset.primaryAssetUrl : fallbackFrames[0];
  const placeholderSecondaryUrl =
    asset.assetStatus === 'pending_external_asset' ? asset.secondaryAssetUrl : fallbackFrames[1];

  const handleRetry3D = () => {
    setModelError(null);
    setProceduralWebglFailed(false);
    setRetryToken((n) => n + 1);
  };

  return (
    <div>
      {/* Honest media-status strip */}
      <div className="px-3 py-2 bg-[#123D2B] text-white text-[11px] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {modelError || veoError ? (
            <AlertTriangle className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          ) : isVeoVideo ? (
            <Film className="w-3.5 h-3.5 text-[#7CE5B5] shrink-0" />
          ) : isLiveProcedural3D ? (
            <Box className="w-3.5 h-3.5 text-[#7CE5B5] shrink-0" />
          ) : (
            <Sparkles className="w-3.5 h-3.5 text-[#E8B86D] shrink-0" />
          )}
          <span className="leading-snug truncate">
            {isVeoVideo ? (
              <>
                <strong className="text-[#7CE5B5]">Veo AI Video:</strong>{' '}
                {trainerGender === 'dumar' ? 'Dumar Xijaaban' : 'Rag Asturan'} (MP4).
              </>
            ) : isLiveProcedural3D ? (
              <>
                <strong className="text-[#7CE5B5]">
                  {trainerGender === 'dumar' ? '3D Xijaaban Live' : '3D Live (360°)'}:
                </strong>{' '}
                Jiid shaashadda si aad u rogto.
              </>
            ) : modelError ? (
              <>
                <strong className="text-red-300">Khalad 3D Loading:</strong> {modelError}
              </>
            ) : asset.assetStatus === 'pending_external_asset' ? (
              <>
                <strong className="text-[#E8B86D]">Sawirkii Hore:</strong>{' '}
                Riix Veo AI si aad fiidiyow ugu beddesho.
              </>
            ) : (
              asset.noticeSo
            )}
          </span>
        </div>

        {/* Compact Switcher between Video/Photo and 3D 360° */}
        {!isExternalVideo && !isExternal3DModel && !showFemale3DFallback && (
          <button
            type="button"
            onClick={() => setShow3DMode((v) => !v)}
            className="shrink-0 px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[10px] font-extrabold text-white inline-flex items-center gap-1 transition"
          >
            {show3DMode ? <Film className="w-3 h-3" /> : <Box className="w-3 h-3" />}
            <span>{show3DMode ? (veoVideo ? 'Veo' : 'Sawir') : '3D'}</span>
          </button>
        )}
      </div>

      {/* Stage Area */}
      <div
        className={`relative w-full aspect-[4/3] max-h-[295px] bg-[#EEF2F6] overflow-hidden select-none ${
          isInteractive3D ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
        }`}
        onClick={isInteractive3D || isAnyVideo ? undefined : onToggleZoom}
      >
        {isAnyVideo ? (
          <video
            ref={videoRef}
            key={activeVideoUrl}
            src={activeVideoUrl}
            poster={genderedPoster || asset.posterUrl || fallbackFrames[0]}
            autoPlay={isPlaying}
            loop
            muted
            playsInline
            aria-label={title}
            onError={() => setModelError('Faylka fiidiyowga lama soo dejin karin.')}
            className={`w-full h-full object-contain bg-[#EEF2F6] transition-transform duration-300 ${
              isZoomed ? 'scale-140' : 'scale-100'
            }`}
          />
        ) : isExternal3DModel && is3DModelFormat(asset.mediaType) ? (
          <ThreeExerciseViewer
            key={`${asset.poseKey}:${asset.trainerType}:${asset.primaryAssetUrl}:${retryToken}`}
            assetUrl={asset.primaryAssetUrl}
            format={asset.mediaType}
            trainerType={asset.trainerType}
            animationClipName={asset.animationClipName}
            targetMuscleGroups={asset.targetMuscleGroups}
            title={title}
            isPlaying={isPlaying}
            speedMultiplier={speedMultiplier}
            onLoadError={(message) => setModelError(message)}
          />
        ) : isLiveProcedural3D ? (
          <div className="relative w-full h-full">
            <ProceduralThreeExerciseViewer
              key={`proc:${asset.poseKey}:${asset.trainerType}:${retryToken}`}
              poseKey={asset.poseKey}
              gender={trainerGender}
              muscles={asset.targetMuscleGroups}
              isPlaying={isPlaying}
              speedMultiplier={speedMultiplier}
              title={title}
              showResetButton
              className="w-full h-full"
              onWebGLError={() => setProceduralWebglFailed(true)}
            />
            {showFemale3DFallback && (
              <div
                className="absolute bottom-2.5 right-2.5 z-10"
                onClick={(ev) => ev.stopPropagation()}
              >
                <button
                  type="button"
                  disabled={isGeneratingVeo}
                  onClick={() => void generateVideo(asset.poseKey, 'dumar')}
                  className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#16A36A] hover:bg-[#128A59] text-white text-[10px] font-extrabold inline-flex items-center gap-1 shadow-md disabled:opacity-60 transition"
                >
                  {isGeneratingVeo ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Sparkles className="w-3 h-3" />
                  )}
                  <span>Veo Dumar</span>
                </button>
              </div>
            )}
          </div>
        ) : imgFailed ? (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center gap-2 bg-slate-100 text-slate-600">
            <div className="text-sm font-bold text-[#13202E]">{title}</div>
            <p className="text-xs leading-relaxed max-w-xs">{cue}</p>
          </div>
        ) : (
          <>
            <img
              src={placeholderPrimaryUrl}
              alt={`${title} — ${phaseLabels[0]}`}
              referrerPolicy="no-referrer"
              onError={onImgError}
              className={`absolute inset-0 w-full h-full object-contain transition-all duration-300 ease-out ${
                isZoomed ? 'scale-140' : 'scale-100'
              } ${activeFrame === 0 ? 'opacity-100' : 'opacity-0'}`}
            />
            {placeholderSecondaryUrl && (
              <img
                src={placeholderSecondaryUrl}
                alt={`${title} — ${phaseLabels[1]}`}
                referrerPolicy="no-referrer"
                onError={onImgError}
                className={`absolute inset-0 w-full h-full object-contain transition-all duration-300 ease-out ${
                  isZoomed ? 'scale-140' : 'scale-100'
                } ${activeFrame === 1 ? 'opacity-100' : 'opacity-0'}`}
              />
            )}

            <div
              className="absolute inset-x-0 bottom-2.5 flex justify-center z-10 px-3"
              onClick={(ev) => ev.stopPropagation()}
            >
              {isGeneratingVeo ? (
                <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#123D2B] text-white text-xs font-extrabold shadow-md">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#7CE5B5]" />
                  <span>Veo AI wuu samaynayaa fiidiyowga...</span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void generateVideo(asset.poseKey, trainerGender)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#16A36A] hover:bg-[#128A59] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-lg transition"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Ku dhaqaaji Sawirkan Veo AI</span>
                </button>
              )}
            </div>
          </>
        )}

        {/* Playback & speed controls */}
        {(isInteractive3D || isAnyVideo || !imgFailed) && (
          <div
            className="absolute top-2.5 right-2.5 flex items-center gap-1.5 z-10"
            onClick={(ev) => ev.stopPropagation()}
          >
            {isVeoVideo && (
              <button
                type="button"
                disabled={isGeneratingVeo}
                onClick={() => void generateVideo(asset.poseKey, trainerGender, true)}
                className="min-h-[36px] min-w-[36px] rounded-xl bg-white border border-slate-200 text-[#123D2B] hover:border-[#0D9488] disabled:opacity-50 flex items-center justify-center shadow-xs transition"
                title="Dib u samee fiidiyowga Veo AI"
                aria-label="Dib u samee fiidiyowga Veo AI"
              >
                {isGeneratingVeo ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
              </button>
            )}
            {modelError && asset.assetStatus === 'ready' && (
              <button
                type="button"
                onClick={handleRetry3D}
                className="min-h-[36px] px-2.5 rounded-xl bg-red-600 border border-red-700 text-xs font-bold text-white hover:bg-red-700 flex items-center gap-1 whitespace-nowrap shadow-xs transition"
                title="Mar kale isku day faylka 3D"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Isku day
              </button>
            )}
            <button
              type="button"
              onClick={onCycleSpeed}
              className="min-h-[36px] px-2.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-[#13202E] hover:border-[#0D9488] whitespace-nowrap shadow-xs transition"
              title="Xawaaraha dhaqdhaqaaqa"
            >
              {speedLabel}
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Haki dhaqdhaqaaqa' : 'Sii wad dhaqdhaqaaqa'}
              className="min-h-[36px] min-w-[36px] rounded-xl bg-white border border-slate-200 text-[#13202E] hover:border-[#0D9488] flex items-center justify-center shadow-xs transition"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </button>
            {!isInteractive3D && (
              <button
                type="button"
                onClick={onToggleZoom}
                aria-label={isZoomed ? 'Yaree' : 'Weynee'}
                className="min-h-[36px] min-w-[36px] rounded-xl bg-white border border-slate-200 text-[#13202E] hover:border-[#0D9488] flex items-center justify-center shadow-xs transition"
              >
                {isZoomed ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
              </button>
            )}
          </div>
        )}
      </div>

      {veoError && (
        <div className="px-3 py-2 bg-red-50 border-t border-red-200 text-[11px] font-semibold text-red-800">
          {veoError}
        </div>
      )}

      {!isAnyVideo && !isInteractive3D && (
        <div className="p-2 bg-white border-t border-slate-200/80 grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onSelectPhase(0)}
            className={`min-h-[38px] px-2.5 py-1.5 rounded-xl text-xs font-extrabold truncate transition ${
              activeFrame === 0
                ? 'bg-[#13202E] text-white'
                : 'bg-slate-100 text-slate-600 hover:text-[#13202E]'
            }`}
          >
            {phaseLabels[0]}
          </button>
          <button
            type="button"
            onClick={() => onSelectPhase(1)}
            className={`min-h-[38px] px-2.5 py-1.5 rounded-xl text-xs font-extrabold truncate transition ${
              activeFrame === 1
                ? 'bg-[#B91C1C] text-white'
                : 'bg-slate-100 text-slate-600 hover:text-[#13202E]'
            }`}
          >
            {phaseLabels[1]}
          </button>
        </div>
      )}
    </div>
  );
}
