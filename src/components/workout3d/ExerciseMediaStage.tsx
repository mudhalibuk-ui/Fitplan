import React from 'react';
import { Info, Pause, Play, ZoomIn, ZoomOut } from 'lucide-react';
import { type Exercise3DAssetSpec } from './types';

interface ExerciseMediaStageProps {
  asset: Exercise3DAssetSpec;
  title: string;
  cue: string;
  phaseLabels: [string, string];
  activeFrame: 0 | 1;
  isPlaying: boolean;
  speedLabel: string;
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
  isZoomed,
  imgFailed,
  onImgError,
  onTogglePlay,
  onCycleSpeed,
  onToggleZoom,
  onSelectPhase,
}: ExerciseMediaStageProps) {
  const isVideo =
    asset.assetStatus === 'ready' &&
    (asset.mediaType === 'video_mp4' || asset.mediaType === 'video_webm');
  const is3DModel =
    asset.assetStatus === 'ready' &&
    (asset.mediaType === 'glb' || asset.mediaType === 'gltf' || asset.mediaType === 'fbx');

  return (
    <div>
      {/* Honest media-status strip (never mislabels 2-JPG loops as genuine 3D) */}
      <div className="px-3 py-2 bg-slate-800 text-slate-100 text-[11px] flex items-center gap-2">
        <Info className="w-3.5 h-3.5 text-amber-400 shrink-0" />
        <span className="leading-snug">
          {asset.assetStatus === 'pending_external_asset' ? (
            <>
              <strong className="text-amber-300">Sawirro Ku-Meel-Gaar ah (2-Sawir JPG):</strong>{' '}
              Faylasha 3D dhabta ah weli ma jiraan ({asset.trainerType === 'female_hijab_modest' ? 'Dumar Xijaaban' : 'Rag Asturan'}).
            </>
          ) : (
            asset.noticeSo
          )}
        </span>
      </div>

      {/* Stage Area */}
      <div
        className="relative w-full aspect-[4/3] max-h-[295px] bg-[#EEF2F6] overflow-hidden cursor-pointer select-none"
        onClick={onToggleZoom}
      >
        {isVideo ? (
          <video
            src={asset.primaryAssetUrl}
            poster={asset.posterUrl}
            autoPlay
            loop
            muted
            playsInline
            aria-label={title}
            className="w-full h-full object-contain bg-[#EEF2F6]"
          />
        ) : is3DModel ? (
          <div
            data-3d-asset-url={asset.primaryAssetUrl}
            data-3d-format={asset.mediaType}
            data-trainer-type={asset.trainerType}
            className="w-full h-full flex flex-col items-center justify-center p-5 text-center gap-2 bg-slate-100 text-slate-700"
          >
            <div className="text-xs font-extrabold uppercase tracking-wide text-[#0D9488]">
              3D Slot Ready ({asset.mediaType.toUpperCase()})
            </div>
            <div className="text-sm font-bold text-[#13202E]">{title}</div>
            <p className="text-xs max-w-xs">{asset.noticeSo}</p>
          </div>
        ) : imgFailed ? (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center gap-2 bg-slate-100 text-slate-600">
            <div className="text-sm font-bold text-[#13202E]">{title}</div>
            <p className="text-xs leading-relaxed max-w-xs">{cue}</p>
          </div>
        ) : (
          <>
            <img
              src={asset.primaryAssetUrl}
              alt={`${title} — ${phaseLabels[0]} (sawir ku-meel-gaar ah)`}
              referrerPolicy="no-referrer"
              onError={onImgError}
              className={`absolute inset-0 w-full h-full object-contain transition-all duration-300 ease-out ${
                isZoomed ? 'scale-140' : 'scale-100'
              } ${activeFrame === 0 ? 'opacity-100' : 'opacity-0'}`}
            />
            {asset.secondaryAssetUrl && (
              <img
                src={asset.secondaryAssetUrl}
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

        {/* Playback controls for 2-frame JPG fallback */}
        {!isVideo && !is3DModel && !imgFailed && (
          <div
            className="absolute top-2.5 right-2.5 flex items-center gap-1.5"
            onClick={(ev) => ev.stopPropagation()}
          >
            <button
              type="button"
              onClick={onCycleSpeed}
              className="min-h-[36px] px-2.5 rounded-xl bg-white/95 border border-slate-200 text-xs font-bold text-[#13202E] hover:border-[#0D9488] whitespace-nowrap shadow-xs transition"
              title="Xawaaraha beddelka sawirrada"
            >
              {speedLabel}
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Haki sawirrada' : 'Sii wad sawirrada'}
              className="min-h-[36px] min-w-[36px] rounded-xl bg-white/95 border border-slate-200 text-[#13202E] hover:border-[#0D9488] flex items-center justify-center shadow-xs transition"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onToggleZoom}
              aria-label={isZoomed ? 'Yaree sawirka' : 'Weynee sawirka'}
              className="min-h-[36px] min-w-[36px] rounded-xl bg-white/95 border border-slate-200 text-[#13202E] hover:border-[#0D9488] flex items-center justify-center shadow-xs transition"
            >
              {isZoomed ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
            </button>
          </div>
        )}
      </div>

      {/* Phase Strip (shown for 2-frame placeholder) */}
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
