import { useCallback, useEffect, useState } from 'react';
import type { AthleteGender } from './types';

export interface GeneratedExerciseVideo {
  poseKey: string;
  gender: AthleteGender;
  url: string;
  sizeBytes: number;
  updatedAt: string;
}

interface VideoStoreSnapshot {
  loaded: boolean;
  veoConfigured: boolean;
  byGender: {
    rag: Record<string, GeneratedExerciseVideo>;
    dumar: Record<string, GeneratedExerciseVideo>;
  };
  counts: {
    rag: number;
    dumar: number;
    totalReady: number;
    totalSlots: number;
  };
  generating: Record<string, boolean>;
  errors: Record<string, string>;
}

let snapshot: VideoStoreSnapshot = {
  loaded: false,
  veoConfigured: false,
  byGender: { rag: {}, dumar: {} },
  counts: { rag: 0, dumar: 0, totalReady: 0, totalSlots: 120 },
  generating: {},
  errors: {},
};

const listeners = new Set<() => void>();
let statusFetchPromise: Promise<void> | null = null;

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

function makeJobKey(poseKey: string, gender: AthleteGender): string {
  return `${gender}:${poseKey}`;
}

async function fetchStatusOnce(force = false): Promise<void> {
  if (snapshot.loaded && !force) return;
  if (statusFetchPromise && !force) return statusFetchPromise;

  statusFetchPromise = (async () => {
    try {
      const res = await fetch('/api/exercise-videos/status');
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.success) {
        const ragMap =
          data.byGender?.rag && typeof data.byGender.rag === 'object'
            ? data.byGender.rag
            : data.videos && typeof data.videos === 'object'
              ? data.videos
              : {};
        const dumarMap =
          data.byGender?.dumar && typeof data.byGender.dumar === 'object'
            ? data.byGender.dumar
            : {};
        snapshot = {
          ...snapshot,
          loaded: true,
          veoConfigured: Boolean(data.veoConfigured),
          byGender: { rag: ragMap, dumar: dumarMap },
          counts: data.counts || {
            rag: Object.keys(ragMap).length,
            dumar: Object.keys(dumarMap).length,
            totalReady: Object.keys(ragMap).length + Object.keys(dumarMap).length,
            totalSlots: 120,
          },
        };
        emit();
      }
    } catch {
      // Keep UI functional even if status check fails temporarily
    } finally {
      statusFetchPromise = null;
    }
  })();

  return statusFetchPromise;
}

export function useExerciseVeoVideos() {
  const [, setTick] = useState(0);

  useEffect(() => {
    const onUpdate = () => setTick((t) => t + 1);
    listeners.add(onUpdate);
    void fetchStatusOnce();
    return () => {
      listeners.delete(onUpdate);
    };
  }, []);

  const getVideo = useCallback((poseKey: string, gender: AthleteGender = 'rag') => {
    const key = String(poseKey || '').trim().toLowerCase();
    const g: AthleteGender = gender === 'dumar' ? 'dumar' : 'rag';
    return snapshot.byGender[g][key] || null;
  }, []);

  const isGenerating = useCallback((poseKey: string, gender: AthleteGender = 'rag') => {
    const key = String(poseKey || '').trim().toLowerCase();
    const g: AthleteGender = gender === 'dumar' ? 'dumar' : 'rag';
    return Boolean(snapshot.generating[makeJobKey(key, g)]);
  }, []);

  const getError = useCallback((poseKey: string, gender: AthleteGender = 'rag') => {
    const key = String(poseKey || '').trim().toLowerCase();
    const g: AthleteGender = gender === 'dumar' ? 'dumar' : 'rag';
    return snapshot.errors[makeJobKey(key, g)] || '';
  }, []);

  const generateVideo = useCallback(
    async (poseKey: string, genderOrForce: AthleteGender | boolean = 'rag', forceArg = false) => {
      const key = String(poseKey || '').trim().toLowerCase();
      if (!key) return null;
      const gender: AthleteGender =
        typeof genderOrForce === 'string'
          ? genderOrForce === 'dumar'
            ? 'dumar'
            : 'rag'
          : 'rag';
      const force = typeof genderOrForce === 'boolean' ? genderOrForce : forceArg;
      const jobKey = makeJobKey(key, gender);

      snapshot = {
        ...snapshot,
        generating: { ...snapshot.generating, [jobKey]: true },
        errors: { ...snapshot.errors, [jobKey]: '' },
      };
      emit();

      try {
        const res = await fetch('/api/exercise-videos/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ poseKey: key, gender, force }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.success || !data?.url) {
          const isBilling = res.status === 402 || Boolean(data?.billingRequired);
          const msg = isBilling
            ? data?.message ||
              'Credits-ka Veo AI way dhammaadeen — ku shubo AI Studio → Billing. Inta ka horreysa 24-ka fiidiyow ee diyaarka ah iyo 60/60 3D Live way shaqaynayaan.'
            : data?.message ||
              `Samaynta fiidiyowga Veo AI way fashilantay (HTTP ${res.status}).`;
          snapshot = {
            ...snapshot,
            generating: { ...snapshot.generating, [jobKey]: false },
            errors: { ...snapshot.errors, [jobKey]: msg },
          };
          emit();
          return null;
        }

        const record: GeneratedExerciseVideo = {
          poseKey: data.poseKey || key,
          gender,
          url: data.url,
          sizeBytes: Number(data.sizeBytes || 0),
          updatedAt: String(data.updatedAt || new Date().toISOString()),
        };
        const updatedGenderMap = { ...snapshot.byGender[gender], [key]: record };
        const nextByGender = {
          ...snapshot.byGender,
          [gender]: updatedGenderMap,
        };
        snapshot = {
          ...snapshot,
          veoConfigured: true,
          byGender: nextByGender,
          counts: {
            rag: Object.keys(nextByGender.rag).length,
            dumar: Object.keys(nextByGender.dumar).length,
            totalReady:
              Object.keys(nextByGender.rag).length + Object.keys(nextByGender.dumar).length,
            totalSlots: 120,
          },
          generating: { ...snapshot.generating, [jobKey]: false },
          errors: { ...snapshot.errors, [jobKey]: '' },
        };
        emit();
        return record;
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Xiriirka server-ka ayaa go’ay intii fiidiyowga la samaynayay.';
        snapshot = {
          ...snapshot,
          generating: { ...snapshot.generating, [jobKey]: false },
          errors: { ...snapshot.errors, [jobKey]: msg },
        };
        emit();
        return null;
      }
    },
    [],
  );

  return {
    loaded: snapshot.loaded,
    veoConfigured: snapshot.veoConfigured,
    videos: snapshot.byGender.rag,
    byGender: snapshot.byGender,
    counts: snapshot.counts,
    getVideo,
    isGenerating,
    getError,
    generateVideo,
    refreshStatus: () => fetchStatusOnce(true),
  };
}
