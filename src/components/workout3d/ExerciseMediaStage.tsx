import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Info, Pause, Play, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import {
  getExerciseFrameSpec,
  is3DModelFormat,
  isVideoFormat,
  type Exercise3DAssetSpec,
} from './types';
import { ThreeExerciseViewer } from './ThreeExerciseViewer';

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
  const [retryToken, setRetryToken] = useState<number>(0);

  const isVideo = asset.assetStatus === 'ready' && isVideoFormat(asset.mediaType);
  const is3DModel =
    asset.assetStatus === 'ready' && is3DModelFormat(asset.mediaType) && !modelError;

  // Reset error state whenever asset changes
  useEffect(() => {
    setModelError(null);
  }, [asset.primaryAssetUrl, asset.mediaType, asset.trainerType, asset.poseKey]);

  // Keep silent looping MP4/WebM fallback synchronized with play/pause and speed controls
  useEffect(() => {
    if (!isVideo) return;
    const video = videoRef.current;
    if (!video) return;
    video.playbackRate = Math.max(0.25, Math.min(2.5, speedMultiplier || 1));
    if (isPlaying) {
      video.play().catch(() => {
        // Autoplay may be blocked in some browsers; keep UI state safe without throwing
      });
    } else {
      video.pause();
    }
  }, [isVideo, isPlaying, speedMultiplier, asset.primaryAssetUrl]);

  const fallbackFrames = getExerciseFrameSpec(asset.poseKey).frames;
  const placeholderPrimaryUrl =
    asset.assetStatus === 'pending_external_asset' ? asset.primaryAssetUrl : fallbackFrames[0];
  const placeholderSecondaryUrl =
    asset.assetStatus === 'pending_external_asset' ? asset.secondaryAssetUrl : fallbackFrames[1];

  const handleRetry3D = () => {
    setModelError(null);
    setRetryToken((n) => n + 1);
  };

  return (
    <div>
      {/* Honest media-status strip (never mislabels 2-JPG loops as genuine 3D) */}
      <div className="px-3 py-2 bg-slate-800 text-slate-100 text-[11px] flex items-center gap-2">
        {modelError ? (
          <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0" />
        ) : (
          <Info className="w-3.5 h-3.5 text-amber-400 shrink-0" />
        )}
        <span className="leading-snug">
          {modelError ? (
            <>
              <strong className="text-red-300">Khalad 3D Loading:</strong>{' '}
              {modelError} — waxaa si ku-meel-gaar ah loo muujiyay sawirrada JPG.
            </>
          ) : asset.assetStatus === 'pending_external_asset' ? (
            <>
              <strong className="text-amber-300">Sawirro Ku-Meel-Gaar ah (2-Sawir JPG):</strong>{' '}
              Faylasha 3D dhabta ah weli ma jiraan (
              {asset.trainerType === 'female_hijab_modest' ? 'Dumar Xijaaban' : 'Rag Asturan'}).
            </>
          ) : (
            asset.noticeSo
          )}
        </span>
      </div>

      {/* Stage Area */}
      <div
        className={`relative w-full aspect-[4/3] max-h-[295px] bg-[#EEF2F6] overflow-hidden select-none ${
          is3DModel ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
        }`}
        onClick={is3DModel ? undefined : onToggleZoom}
      >
        {isVideo ? (
          <video
            ref={videoRef}
            src={asset.primaryAssetUrl}
            poster={asset.posterUrl}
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
        ) : is3DModel && is3DModelFormat(asset.mediaType) ? (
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
        ) : imgFailed ? (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center gap-2 bg-slate-100 text-slate-600">
            <div className="text-sm font-bold text-[#13202E]">{title}</div>
            <p className="text-xs leading-relaxed max-w-xs">{cue}</p>
          </div>
        ) : (
          <>
            <img
              src={placeholderPrimaryUrl}
              alt={`${title} — ${phaseLabels[0]} (sawir ku-meel-gaar ah)`}
              referrerPolicy="no-referrer"
              onError={onImgError}
              className={`absolute inset-0 w-full h-full object-contain transition-all duration-300 ease-out ${
                isZoomed ? 'scale-140' : 'scale-100'
              } ${activeFrame === 0 ? 'opacity-100' : 'opacity-0'}`}
            />
            {placeholderSecondaryUrl && (
              <img
                src={placeholderSecondaryUrl}
                alt={`${title} — ${phaseLabels[1]} (sawir ku-meel-gaar ah)`}
                referrerPolicy="no-referrer"
                onError={onImgError}
                className={`absolute inset-0 w-full h-full object-contain transition-all duration-300 ease-out ${
                  isZoomed ? 'scale-140' : 'scale-100'
                } ${activeFrame === 1 ? 'opacity-100' : 'opacity-0'}`}
              />
            )}
          </>
        )}

        {/* Playback & speed controls (solid white pills, no backdrop-blur over WebGL) */}
        {!imgFailed && (
          <div
            className="absolute top-2.5 right-2.5 flex items-center gap-1.5 z-10"
            onClick={(ev) => ev.stopPropagation()}
          >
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
            {!is3DModel && (
              <button
                type="button"
                onClick={onToggleZoom}
                aria-label={isZoomed ? 'Yaree sawirka' : 'Weynee sawirka'}
                className="min-h-[36px] min-w-[36px] rounded-xl bg-white border border-slate-200 text-[#13202E] hover:border-[#0D9488] flex items-center justify-center shadow-xs transition"
              >
                {isZoomed ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Phase Strip (shown for 2-frame placeholder or fallback after 3D load error) */}
      {!isVideo && !is3DModel && (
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
