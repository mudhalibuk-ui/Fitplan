import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const GOOGLE_FIT_SLEEP_SCOPES = [
  'https://www.googleapis.com/auth/fitness.sleep.read',
] as const;

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of GOOGLE_FIT_SLEEP_SCOPES) {
  provider.addScope(scope);
}

// Keep the OAuth access token strictly in memory (never localStorage/sessionStorage).
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export function subscribeGoogleFitAuth(
  onSignedIn: (user: User, token: string) => void,
  onSignedOut: () => void
): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (user && cachedAccessToken) {
      onSignedIn(user, cachedAccessToken);
    } else if (!isSigningIn) {
      if (!user) {
        cachedAccessToken = null;
      }
      onSignedOut();
    }
  });
}

export function getInMemoryGoogleFitToken(): string | null {
  return cachedAccessToken;
}

export function getCurrentGoogleFitUser(): User | null {
  return auth.currentUser;
}

export async function signInWithGoogleForSleep(): Promise<{
  user: User;
  accessToken: string;
}> {
  try {
    isSigningIn = true;
    provider.setCustomParameters({
      prompt: 'consent select_account',
      include_granted_scopes: 'true',
    });
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('GOOGLE_TOKEN_MISSING');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export async function signOutGoogleFitSleep(): Promise<void> {
  cachedAccessToken = null;
  await signOut(auth);
}

export function clearInMemoryGoogleFitToken(): void {
  cachedAccessToken = null;
}

function toLocalIsoDate(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export interface GoogleFitSleepSyncResult {
  sleepByDate: Record<string, number>;
  sessionsCount: number;
}

/**
 * Fetches recorded sleep sessions & sleep segments from Google Fit REST API
 * for the requested window (defaulting to up to the past 30 days through today).
 * Never synthesizes mock data; throws 'AUTH_EXPIRED' on 401/403 so caller can re-auth.
 */
export async function fetchGoogleFitSleepData(
  accessToken: string,
  startIsoDate?: string,
  endIsoDate?: string
): Promise<GoogleFitSleepSyncResult> {
  const now = new Date();
  const defaultEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  const defaultStart = new Date(defaultEnd.getTime() - 35 * 86400000);

  let startMs = defaultStart.getTime();
  let endMs = defaultEnd.getTime();

  if (startIsoDate && /^\d{4}-\d{2}-\d{2}$/.test(startIsoDate)) {
    const parsedStart = new Date(`${startIsoDate}T00:00:00`);
    if (!Number.isNaN(parsedStart.getTime())) {
      // Look 12 hours before start day midnight so night-before sleep counts for Day 1 morning
      startMs = Math.max(parsedStart.getTime() - 12 * 3600000, defaultStart.getTime() - 90 * 86400000);
    }
  }
  if (endIsoDate && /^\d{4}-\d{2}-\d{2}$/.test(endIsoDate)) {
    const parsedEnd = new Date(`${endIsoDate}T23:59:59`);
    if (!Number.isNaN(parsedEnd.getTime())) {
      endMs = Math.min(parsedEnd.getTime(), defaultEnd.getTime());
    }
  }
  if (startMs >= endMs) {
    startMs = endMs - 14 * 86400000;
  }

  const sessionsUrl = new URL('https://www.googleapis.com/fitness/v1/users/me/sessions');
  sessionsUrl.searchParams.set('startTime', new Date(startMs).toISOString());
  sessionsUrl.searchParams.set('endTime', new Date(endMs).toISOString());
  sessionsUrl.searchParams.set('activityType', '72');

  const sessionsRes = await fetch(sessionsUrl.toString(), {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  const classifyGoogleFitError = async (res: Response): Promise<string> => {
    if (res.status === 401) {
      cachedAccessToken = null;
      return 'AUTH_EXPIRED';
    }
    const errJson = (await res.json().catch(() => ({}))) as {
      error?: {
        status?: string;
        message?: string;
        errors?: Array<{ reason?: string; message?: string }>;
        details?: Array<{ reason?: string }>;
      };
    };
    const msg = String(errJson?.error?.message || '').toLowerCase();
    const reasons = [
      String(errJson?.error?.status || ''),
      ...(errJson?.error?.errors || []).map((e) => String(e.reason || '')),
      ...(errJson?.error?.details || []).map((d) => String(d.reason || '')),
    ].join(' ').toLowerCase();

    if (
      res.status === 403 &&
      (reasons.includes('service_disabled') ||
        reasons.includes('accessnotconfigured') ||
        msg.includes('has not been used in project') ||
        msg.includes('fitness api') && msg.includes('disabled'))
    ) {
      return 'GOOGLE_FIT_API_DISABLED';
    }
    if (
      res.status === 403 &&
      (reasons.includes('insufficientpermissions') ||
        reasons.includes('access_token_scope_insufficient') ||
        msg.includes('insufficient authentication scopes'))
    ) {
      return 'GOOGLE_FIT_SCOPE_MISSING';
    }
    if (res.status === 403) {
      cachedAccessToken = null;
      return 'AUTH_EXPIRED';
    }
    return `GOOGLE_FIT_HTTP_${res.status}`;
  };

  let sessionsJson: {
    session?: Array<{
      id?: string;
      startTimeMillis?: string;
      endTimeMillis?: string;
      activityType?: number;
    }>;
  } = {};
  let fatalSessionsError: string | null = null;

  if (sessionsRes.ok) {
    sessionsJson = (await sessionsRes.json().catch(() => ({}))) as typeof sessionsJson;
  } else {
    const code = await classifyGoogleFitError(sessionsRes);
    if (
      code === 'AUTH_EXPIRED' ||
      code === 'GOOGLE_FIT_API_DISABLED' ||
      code === 'GOOGLE_FIT_SCOPE_MISSING'
    ) {
      throw new Error(code);
    }
    fatalSessionsError = code;
  }

  const sessions = Array.isArray(sessionsJson.session) ? sessionsJson.session : [];
  const totalMillisByDate: Record<string, number> = {};
  let sessionsCount = 0;

  for (const s of sessions) {
    const sStart = Number(s.startTimeMillis);
    const sEnd = Number(s.endTimeMillis);
    if (!Number.isFinite(sStart) || !Number.isFinite(sEnd) || sEnd <= sStart) continue;
    const durationMs = sEnd - sStart;
    if (durationMs < 15 * 60 * 1000 || durationMs > 20 * 3600 * 1000) continue;
    const wakeDate = toLocalIsoDate(sEnd);
    totalMillisByDate[wakeDate] = (totalMillisByDate[wakeDate] || 0) + durationMs;
    sessionsCount += 1;
  }

  // Also query sleep segments dataset (com.google.sleep.segment) in case the user's phone/watch
  // recorded granular sleep segments without top-level sessions (values 2=Sleep, 4=Light, 5=Deep, 6=REM).
  let aggSucceeded = false;
  try {
    const aggRes = await fetch('https://www.googleapis.com/fitness/v1/users/me/dataset:aggregate', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        aggregateBy: [{ dataTypeName: 'com.google.sleep.segment' }],
        startTimeMillis: startMs,
        endTimeMillis: endMs,
      }),
    });

    if (aggRes.ok) {
      aggSucceeded = true;
      const aggJson = (await aggRes.json().catch(() => ({}))) as {
        bucket?: Array<{
          dataset?: Array<{
            point?: Array<{
              startTimeNanos?: string;
              endTimeNanos?: string;
              value?: Array<{ intVal?: number }>;
            }>;
          }>;
        }>;
      };
      const segmentMillisByDate: Record<string, number> = {};
      let segCount = 0;
      for (const bucket of aggJson.bucket || []) {
        for (const ds of bucket.dataset || []) {
          for (const pt of ds.point || []) {
            const stageVal = pt.value?.[0]?.intVal;
            // Asleep stages: 2 (Sleeping), 4 (Light), 5 (Deep), 6 (REM)
            if (stageVal !== 2 && stageVal !== 4 && stageVal !== 5 && stageVal !== 6) continue;
            const segStartMs = Math.floor(Number(pt.startTimeNanos || 0) / 1e6);
            const segEndMs = Math.floor(Number(pt.endTimeNanos || 0) / 1e6);
            if (!Number.isFinite(segStartMs) || !Number.isFinite(segEndMs) || segEndMs <= segStartMs) continue;
            const wakeDate = toLocalIsoDate(segEndMs);
            segmentMillisByDate[wakeDate] = (segmentMillisByDate[wakeDate] || 0) + (segEndMs - segStartMs);
            segCount += 1;
          }
        }
      }
      for (const [dateKey, segMs] of Object.entries(segmentMillisByDate)) {
        if (!totalMillisByDate[dateKey] && segMs > 0) {
          totalMillisByDate[dateKey] = segMs;
        }
      }
      if (sessionsCount === 0 && segCount > 0) {
        sessionsCount = Object.keys(segmentMillisByDate).length;
      }
    } else if (fatalSessionsError) {
      const aggCode = await classifyGoogleFitError(aggRes);
      throw new Error(aggCode);
    }
  } catch (err) {
    if (fatalSessionsError && err instanceof Error) {
      throw err;
    }
  }

  if (fatalSessionsError && !aggSucceeded) {
    throw new Error(fatalSessionsError);
  }

  const sleepByDate: Record<string, number> = {};
  for (const [dateKey, ms] of Object.entries(totalMillisByDate)) {
    const hrs = Math.round((ms / 3600000) * 10) / 10;
    if (hrs > 0) {
      sleepByDate[dateKey] = Math.min(24, hrs);
    }
  }

  return { sleepByDate, sessionsCount };
}
