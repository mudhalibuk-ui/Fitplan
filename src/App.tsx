/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import AdminPanel from './components/AdminPanel';
import AiCheckinPortal from './components/AiCheckinPortal';
import FreeCampaignPage from './components/FreeCampaignPage';
import { OfflineIndicator } from './components/PWAInstallButton';
import { GoogleSleepConnectModal } from './components/GoogleSleepConnectModal';
import { Workout3DModal } from './components/Workout3DModal';
import {
  FOOD_CATALOG_STORAGE_KEY,
  SomaliFoodCatalogModal,
  type FoodCatalogInitialPayload,
  type SavedFoodCatalogState,
} from './components/SomaliFoodCatalogModal';
import { CustomerAppShell } from './components/customer/CustomerAppShell';
import { FitPlanLiveChatWidget } from './components/FitPlanLiveChatWidget';
import {
  buildClassicIframeSrc,
  deriveNutritionTargetsFromBook,
  getTodayDayIndex,
  loadAllTrackers,
  loadSavedBook,
  resolveInitialClassicMode,
  saveAllTrackers,
  type ClassicViewMode,
  type EntryLocationParams,
} from './lib/customerStore';
import { buildSyncedMealPlanFromCatalog } from './lib/fitplanDomain';
import type { BookPlanSnapshot } from './lib/bookPlanTypes';
import type { Workout3DModalPayload } from './components/workout3d/types';
import {
  getCurrentGoogleFitUser,
  getInMemoryGoogleFitToken,
  subscribeGoogleFitAuth,
} from './lib/googleSleepFit';
import { usePWAInstall } from './pwa/usePWAInstall';

function safeDecodeSegment(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function isAdminLocation(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.location.hash === '#admin' ||
    window.location.pathname === '/admin' ||
    new URLSearchParams(window.location.search).get('admin') === '1'
  );
}

function getFreeCampaignVariantFromLocation(): 'default' | 'tiktok' | null {
  if (typeof window === 'undefined') return null;
  const path = (window.location.pathname || '').replace(/\/+$/, '').toLowerCase();
  const sp = new URLSearchParams(window.location.search);
  const campaignParam = (sp.get('campaign') || '').trim().toLowerCase();
  if (
    path === '/tiktok' ||
    path === '/ololaha-tiktok' ||
    window.location.hash === '#tiktok' ||
    campaignParam === 'tiktok'
  ) {
    return 'tiktok';
  }
  if (
    path === '/ololaha' ||
    path === '/free30' ||
    window.location.hash === '#ololaha' ||
    campaignParam === 'free30'
  ) {
    return 'default';
  }
  return null;
}

function extractFragmentToken(hashStr: string): string {
  const raw = String(hashStr || '').replace(/^#/, '');
  if (!raw) return '';
  const match = raw.match(/(?:^|[&#?])t=([^&#]+)/i);
  return match ? safeDecodeSegment(match[1]).trim() : '';
}

function getCheckinCodeFromLocation(): string | null {
  if (typeof window === 'undefined') return null;
  const searchParams = new URLSearchParams(window.location.search);
  const queryCheckin = searchParams.get('checkin');
  if (queryCheckin !== null) {
    return queryCheckin.trim();
  }
  const path = window.location.pathname || '';
  if (path === '/checkin' || path === '/checkin/') {
    return (searchParams.get('code') || '').trim();
  }
  if (path.startsWith('/checkin/')) {
    return safeDecodeSegment(path.slice('/checkin/'.length).replace(/\/+$/, '')).trim();
  }
  if (window.location.hash.startsWith('#checkin')) {
    const raw = window.location.hash.slice('#checkin'.length).split('#')[0].split('?')[0].replace(/^\/+/, '');
    return safeDecodeSegment(raw).trim();
  }
  return null;
}

function getCheckinTokenFromLocation(): string {
  if (typeof window === 'undefined') return '';
  const fromHash = extractFragmentToken(window.location.hash);
  if (fromHash) return fromHash;
  return (new URLSearchParams(window.location.search).get('t') || '').trim();
}

function getInitialEntryParamsFromLocation(): EntryLocationParams {
  if (typeof window === 'undefined') {
    return { pass: '', passToken: '', start: false, quiz: false, home: false, classic: false, app: false, ref: '' };
  }
  const sp = new URLSearchParams(window.location.search);
  const path = (window.location.pathname || '').replace(/\/+$/, '').toLowerCase();
  const rawRef = (sp.get('ref') || sp.get('r') || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 40);

  if (rawRef.length >= 2) {
    try {
      localStorage.setItem('fp_ref_code', rawRef);
    } catch {
      // ignore storage failure
    }
  }

  let storedRef = rawRef;
  if (!storedRef) {
    try {
      storedRef = (localStorage.getItem('fp_ref_code') || '').trim();
    } catch {
      storedRef = '';
    }
  }

  const start =
    sp.get('start') === '1' ||
    sp.get('onboard') === '1' ||
    sp.get('ad') === '1' ||
    path === '/start' ||
    path === '/onboard';
  const quiz = sp.get('quiz') === '1' || path === '/quiz';
  const home = sp.get('home') === '1';
  const classic = sp.get('classic') === '1';
  const app = sp.get('app') === '1' || path === '/app';
  const pass = (sp.get('pass') || '').trim();
  const passToken = extractFragmentToken(window.location.hash) || (sp.get('t') || '').trim();

  return { pass, passToken, start, quiz, home, classic, app, ref: storedRef };
}

class ViewErrorBoundary extends React.Component<
  { onReset: () => void; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { onReset: () => void; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0A1F16] text-[#F4F8F5] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#123124] border border-emerald-900/60 rounded-2xl p-6 text-center space-y-4">
            <div className="text-lg font-extrabold text-[#F4F8F5]">Bogga Waa La Soo Celinayaa</div>
            <p className="text-xs text-emerald-100/80 leading-relaxed">
              Cilad yar ayaa ku dhacday furitaanka boggan. Fadlan mar kale isku day ama ku noqo bogga hore ee FitPlan.
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false });
                this.props.onReset();
              }}
              className="px-5 py-2.5 rounded-xl bg-[#16A36A] text-[#0A1F16] font-extrabold text-xs"
            >
              Ku Noqo FitPlan
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [showAdmin, setShowAdmin] = useState<boolean>(isAdminLocation);
  const [freeCampaignVariant, setFreeCampaignVariant] = useState<'default' | 'tiktok' | null>(
    getFreeCampaignVariantFromLocation,
  );
  const showFreeCampaign = freeCampaignVariant !== null;
  const [checkinCode, setCheckinCode] = useState<string | null>(getCheckinCodeFromLocation);
  const [checkinToken, setCheckinToken] = useState<string>(getCheckinTokenFromLocation);
  const [entryParams, setEntryParams] = useState(getInitialEntryParamsFromLocation);
  const [classicMode, setClassicMode] = useState<ClassicViewMode>(() => {
    const p = getInitialEntryParamsFromLocation();
    return resolveInitialClassicMode(p, Boolean(loadSavedBook()));
  });
  const [openedClassicFromSmartApp, setOpenedClassicFromSmartApp] = useState<boolean>(false);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);
  const [externalCatalogRevision, setExternalCatalogRevision] = useState<number>(0);
  const [adminToken, setAdminToken] = useState<string>('');
  const [showInstallGuide, setShowInstallGuide] = useState<boolean>(false);
  const [workout3DPayload, setWorkout3DPayload] = useState<Workout3DModalPayload | null>(null);
  const [foodCatalogPayload, setFoodCatalogPayload] = useState<FoodCatalogInitialPayload | null>(null);
  const [googleSleepModalRange, setGoogleSleepModalRange] = useState<{
    startIsoDate?: string;
    endIsoDate?: string;
  } | null>(null);
  const [googleSleepState, setGoogleSleepState] = useState<{
    connected: boolean;
    email: string;
  }>(() => ({
    connected: Boolean(getInMemoryGoogleFitToken()),
    email: getCurrentGoogleFitUser()?.email || '',
  }));
  const [demoGoogleSleepSync, setDemoGoogleSleepSync] = useState<{
    revision: number;
    sleepByDate: Record<string, number>;
  } | null>(null);
  const [demoBookPlanSnapshot, setDemoBookPlanSnapshot] = useState<BookPlanSnapshot | null>(null);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const pendingPdfTriggerRef = useRef<boolean>(false);
  const pendingBookTabRef = useRef<'today' | 'full' | 'tools' | null>(null);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const pwaRef = useRef({ isInstallable, isInstalled, isIOS, install });
  pwaRef.current = { isInstallable, isInstalled, isIOS, install };
  const isDemoModeRef = useRef<boolean>(isDemoMode);
  isDemoModeRef.current = isDemoMode;
  const demoTrackedRef = useRef<boolean>(false);

  useEffect(() => {
    if (!isDemoMode || demoTrackedRef.current) return;
    demoTrackedRef.current = true;
    try {
      const storageKey = 'fp_visit_id_v1';
      let sessionId = sessionStorage.getItem(storageKey) || '';
      if (!/^[a-zA-Z0-9_-]{8,72}$/.test(sessionId)) {
        sessionId =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '')
            : `fp_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
        sessionStorage.setItem(storageKey, sessionId);
      }
      fetch('/api/analytics/visit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          step: 1,
          totalSteps: 11,
          stepLabel: 'Demo App Fiiriyey',
          demoViewed: true,
          deviceType:
            window.innerWidth <= 767
              ? 'mobile'
              : window.innerWidth <= 1024
                ? 'tablet'
                : 'desktop',
        }),
        keepalive: true,
      }).catch(() => {});
    } catch {
      // Ignore storage/network restrictions
    }
  }, [isDemoMode]);

  const postGoogleSleepStateToIframe = () => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    const token = getInMemoryGoogleFitToken();
    const user = getCurrentGoogleFitUser();
    win.postMessage(
      {
        type: 'FITPLAN_GOOGLE_SLEEP_STATE',
        connected: Boolean(token),
        email: user?.email || '',
      },
      window.location.origin
    );
  };

  const postPwaStateToIframe = () => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    const { isInstallable: inst, isInstalled: done, isIOS: ios } = pwaRef.current;
    win.postMessage(
      {
        type: 'FITPLAN_PWA_STATE',
        isInstallable: inst,
        isInstalled: done,
        isIOS: ios,
      },
      window.location.origin
    );
    win.postMessage(
      {
        type: 'FITPLAN_3D_BRIDGE_READY',
      },
      window.location.origin
    );
    win.postMessage(
      {
        type: 'FITPLAN_FOOD_CATALOG_READY',
      },
      window.location.origin
    );
    // Hydrate saved catalog snapshot from localStorage (skip in read-only demo mode)
    if (!isDemoModeRef.current) try {
      const rawCatalog = localStorage.getItem(FOOD_CATALOG_STORAGE_KEY);
      if (rawCatalog) {
        const parsed = JSON.parse(rawCatalog) as SavedFoodCatalogState;
        if (parsed && typeof parsed === 'object') {
          const normalizedActiveMode: 'automatic_meal_plan' | 'my_food_choice' =
            parsed.activeMealPlanningMode === 'automatic_meal_plan' || parsed.activeMealPlanningMode === 'my_food_choice'
              ? parsed.activeMealPlanningMode
              : parsed.selectionMode === 'automatic'
                ? 'automatic_meal_plan'
                : 'my_food_choice';
          const normalizedLegacyMode: 'automatic' | 'my_food_choice' =
            normalizedActiveMode === 'automatic_meal_plan' ? 'automatic' : 'my_food_choice';
          const snapshot =
            parsed.resolvedPlanSnapshot && Array.isArray(parsed.resolvedPlanSnapshot.daySlots)
              ? {
                  ...parsed.resolvedPlanSnapshot,
                  selectionMode: normalizedLegacyMode,
                  activeMealPlanningMode: normalizedActiveMode,
                }
              : buildSyncedMealPlanFromCatalog(
                  {
                    selectionMode: normalizedLegacyMode,
                    frequency: parsed.frequency || 3,
                    dinnerPreference: parsed.dinnerPreference || 'light',
                    allergies: Array.isArray(parsed.allergies) ? parsed.allergies : [],
                    otherAllergyText: parsed.otherAllergyText || '',
                    intolerances: Array.isArray(parsed.intolerances) ? parsed.intolerances : [],
                    likedIds: Array.isArray(parsed.likedIds) ? parsed.likedIds : [],
                    dislikedIds: Array.isArray(parsed.dislikedIds) ? parsed.dislikedIds : [],
                    unavailableIds: Array.isArray(parsed.unavailableIds) ? parsed.unavailableIds : [],
                    selectedItems: Array.isArray(parsed.selectedItems) ? parsed.selectedItems : [],
                  },
                );
          const hydrated: SavedFoodCatalogState = {
            ...parsed,
            selectionMode: normalizedLegacyMode,
            activeMealPlanningMode: normalizedActiveMode,
            totals: snapshot.dailyTotals,
            resolvedPlanSnapshot: snapshot,
          };
          localStorage.setItem(FOOD_CATALOG_STORAGE_KEY, JSON.stringify(hydrated));
          win.postMessage(
            {
              type: 'FITPLAN_FOOD_CATALOG_HYDRATED',
              saved: hydrated,
            },
            window.location.origin,
          );
        }
      }
    } catch {
      // ignore malformed local storage
    }

    if (pendingBookTabRef.current || pendingPdfTriggerRef.current) {
      win.postMessage(
        {
          type: 'FITPLAN_OPEN_BOOK_TAB',
          mode: pendingBookTabRef.current || 'tools',
          downloadPdf: pendingPdfTriggerRef.current,
        },
        window.location.origin,
      );
      pendingBookTabRef.current = null;
      pendingPdfTriggerRef.current = false;
    }

    postGoogleSleepStateToIframe();
  };

  useEffect(() => {
    postPwaStateToIframe();
  }, [isInstallable, isInstalled, isIOS]);

  useEffect(() => {
    const unsubscribe = subscribeGoogleFitAuth(
      (signedInUser, _token) => {
        setGoogleSleepState({ connected: true, email: signedInUser.email || '' });
        const win = iframeRef.current?.contentWindow;
        if (win) {
          win.postMessage(
            {
              type: 'FITPLAN_GOOGLE_SLEEP_STATE',
              connected: true,
              email: signedInUser.email || '',
            },
            window.location.origin
          );
        }
      },
      () => {
        setGoogleSleepState({ connected: false, email: '' });
        const win = iframeRef.current?.contentWindow;
        if (win) {
          win.postMessage(
            {
              type: 'FITPLAN_GOOGLE_SLEEP_STATE',
              connected: false,
              email: '',
            },
            window.location.origin
          );
        }
      }
    );
    return unsubscribe;
  }, []);

  useEffect(() => {
    const onHashOrPop = () => {
      setShowAdmin(isAdminLocation());
      setFreeCampaignVariant(getFreeCampaignVariantFromLocation());
      setCheckinCode(getCheckinCodeFromLocation());
      setCheckinToken(getCheckinTokenFromLocation());
      setEntryParams(getInitialEntryParamsFromLocation());
    };

    const onMessage = async (ev: MessageEvent) => {
      if (ev.origin !== window.location.origin) return;
      if (ev.data && ev.data.type === 'FITPLAN_OPEN_ADMIN') {
        window.history.pushState(null, '', '#admin');
        setShowAdmin(true);
        setCheckinCode(null);
      } else if (ev.data && ev.data.type === 'FITPLAN_OPEN_CHECKIN') {
        const code = String(ev.data.passCode || '').trim();
        const pToken = String(ev.data.passToken || '').trim();
        const basePath = code ? `/checkin/${encodeURIComponent(code)}` : '/checkin';
        const nextUrl = code && pToken ? `${basePath}#t=${encodeURIComponent(pToken)}` : basePath;
        window.history.pushState(null, '', nextUrl);
        setShowAdmin(false);
        setCheckinCode(code);
        setCheckinToken(pToken);
      } else if (ev.data && ev.data.type === 'FITPLAN_QUERY_PWA_STATE') {
        postPwaStateToIframe();
      } else if (ev.data && ev.data.type === 'FITPLAN_TRIGGER_INSTALL') {
        if (pwaRef.current.isInstallable) {
          await pwaRef.current.install();
          postPwaStateToIframe();
        } else {
          setShowInstallGuide(true);
        }
      } else if (ev.data && ev.data.type === 'FITPLAN_OPEN_3D_WORKOUT' && ev.data.payload) {
        const p = ev.data.payload as Workout3DModalPayload;
        if (Array.isArray(p.exercises) && p.exercises.length > 0) {
          setWorkout3DPayload(p);
        }
      } else if (ev.data && ev.data.type === 'FITPLAN_OPEN_GOOGLE_SLEEP') {
        setGoogleSleepModalRange({
          startIsoDate: typeof ev.data.startIsoDate === 'string' ? ev.data.startIsoDate : undefined,
          endIsoDate: typeof ev.data.endIsoDate === 'string' ? ev.data.endIsoDate : undefined,
        });
      } else if (ev.data && ev.data.type === 'FITPLAN_OPEN_FOOD_CATALOG') {
        if (isDemoModeRef.current) return;
        const p = (ev.data.payload || {}) as FoodCatalogInitialPayload;
        setFoodCatalogPayload({ ...p, lockPrescribedGrams: true });
      } else if (ev.data && ev.data.type === 'FITPLAN_EXIT_DEMO_TO_HOME') {
        setIsDemoMode(false);
        setDemoBookPlanSnapshot(null);
        setOpenedClassicFromSmartApp(false);
        pendingBookTabRef.current = null;
        pendingPdfTriggerRef.current = false;
        setClassicMode('home');
      } else if (ev.data && ev.data.type === 'FITPLAN_BOOK_PLAN_READY' && ev.data.bookPlanSnapshot) {
        if (ev.data.isDemoReadOnly || isDemoModeRef.current) {
          // Keep Demo Book snapshot strictly in-memory; never persist to localStorage.
          setDemoBookPlanSnapshot(ev.data.bookPlanSnapshot as BookPlanSnapshot);
        } else {
          setExternalCatalogRevision((r) => r + 1);
        }
      }
    };

    window.addEventListener('hashchange', onHashOrPop);
    window.addEventListener('popstate', onHashOrPop);
    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('hashchange', onHashOrPop);
      window.removeEventListener('popstate', onHashOrPop);
      window.removeEventListener('message', onMessage);
    };
  }, []);

  const showingSubView = showAdmin || showFreeCampaign || checkinCode !== null;
  const showingClassicIframe = !showingSubView && classicMode !== 'none';
  const iframeSrc =
    isDemoMode && classicMode === 'book'
      ? '/assets/aistudio/gemini-code-1796374329003_5455ff16.html?demo=1'
      : classicMode !== 'none'
        ? buildClassicIframeSrc(classicMode, entryParams)
        : '/assets/aistudio/gemini-code-1796374329003_5455ff16.html';

  const handleOpenClassicView = (mode: Exclude<ClassicViewMode, 'none'>) => {
    if (isDemoMode) {
      if (mode === 'home') {
        setIsDemoMode(false);
        setOpenedClassicFromSmartApp(false);
        pendingBookTabRef.current = null;
        pendingPdfTriggerRef.current = false;
        setClassicMode('home');
        return;
      }
      if (mode === 'onboarding') {
        setIsDemoMode(false);
        setOpenedClassicFromSmartApp(false);
        pendingBookTabRef.current = null;
        pendingPdfTriggerRef.current = false;
        setClassicMode('onboarding');
        return;
      }
      // In demo mode, never open downloadable PDF view; always open read-only Demo Book
      pendingBookTabRef.current = 'full';
      pendingPdfTriggerRef.current = false;
      setOpenedClassicFromSmartApp(true);
      setClassicMode('book');
      return;
    }

    if (mode === 'pdf') {
      pendingBookTabRef.current = 'tools';
      pendingPdfTriggerRef.current = true;
    } else if (mode === 'book') {
      pendingBookTabRef.current = 'full';
      pendingPdfTriggerRef.current = false;
    } else {
      pendingBookTabRef.current = null;
      pendingPdfTriggerRef.current = false;
    }
    setOpenedClassicFromSmartApp(true);
    setClassicMode(mode);
  };

  return (
    <div className="w-full min-h-[100dvh] bg-[#F7F8F5] dark:bg-[#08120E]">
      {showAdmin && (
        <div className="w-full h-[100dvh] overflow-y-auto bg-[#0A1F16]">
          <ViewErrorBoundary
            onReset={() => {
              window.history.pushState(null, '', '/');
              setShowAdmin(false);
            }}
          >
            <AdminPanel
              token={adminToken}
              onTokenChange={setAdminToken}
              onBackToApp={() => {
                window.history.pushState(null, '', '/');
                setShowAdmin(false);
              }}
            />
          </ViewErrorBoundary>
        </div>
      )}

      {!showAdmin && freeCampaignVariant && (
        <ViewErrorBoundary
          onReset={() => {
            window.history.pushState(null, '', '/');
            setFreeCampaignVariant(null);
          }}
        >
          <FreeCampaignPage
            variant={freeCampaignVariant}
            onBackToHome={() => {
              window.history.pushState(null, '', '/');
              setFreeCampaignVariant(null);
              setClassicMode('home');
            }}
          />
        </ViewErrorBoundary>
      )}

      {!showAdmin && !showFreeCampaign && checkinCode !== null && (
        <div className="w-full h-[100dvh] overflow-y-auto bg-[#0A1F16]">
          <ViewErrorBoundary
            onReset={() => {
              window.history.pushState(null, '', '/');
              setCheckinCode(null);
            }}
          >
            <AiCheckinPortal
              initialCode={checkinCode}
              initialToken={checkinToken}
              onBackToApp={() => {
                window.history.pushState(null, '', '/');
                setCheckinCode(null);
                setExternalCatalogRevision((r) => r + 1);
              }}
              onOpenBookApp={(passCode: string, passToken?: string) => {
                const clean = String(passCode || '').trim();
                const cleanTok = String(passToken || '').trim();
                const nextUrl = clean
                  ? `/?pass=${encodeURIComponent(clean)}${cleanTok ? `#t=${encodeURIComponent(cleanTok)}` : ''}`
                  : '/';
                window.history.pushState(null, '', nextUrl);
                setEntryParams((prev) => ({
                  ...prev,
                  pass: clean,
                  passToken: cleanTok,
                  start: false,
                  quiz: false,
                  home: false,
                  classic: false,
                  app: false,
                }));
                setCheckinCode(null);
                setOpenedClassicFromSmartApp(true);
                setClassicMode('book');
              }}
            />
          </ViewErrorBoundary>
        </div>
      )}

      {/* Redesigned Mobile-First Smart Customer App */}
      {!showingSubView && !showingClassicIframe && (
        <ViewErrorBoundary onReset={() => setClassicMode('book')}>
          <CustomerAppShell
            key={isDemoMode ? 'demo' : 'live'}
            isDemoMode={isDemoMode}
            onBackToHome={() => {
              setIsDemoMode(false);
              setOpenedClassicFromSmartApp(false);
              pendingBookTabRef.current = null;
              pendingPdfTriggerRef.current = false;
              setClassicMode('home');
            }}
            externalCatalogRevision={externalCatalogRevision}
            onCatalogStateSaved={() => {
              // Dynamic App meal changes stay inside the App and NEVER mutate the static Book.
            }}
            onTrackersUpdated={() => {
              const win = iframeRef.current?.contentWindow;
              if (win) {
                win.postMessage({ type: 'FITPLAN_TRACKER_SYNCED' }, window.location.origin);
              }
            }}
            onOpenFoodCatalogModal={(opts) => {
              setFoodCatalogPayload({
                ...opts,
                lockPrescribedGrams: true,
              });
            }}
            onOpen3DModal={(payload) => setWorkout3DPayload(payload)}
            onOpenClassicView={handleOpenClassicView}
            onOpenQrCheckin={(passCode, passToken) => {
              const clean = String(passCode || '').trim();
              const cleanTok = String(passToken || '').trim();
              const basePath = clean ? `/checkin/${encodeURIComponent(clean)}` : '/checkin';
              const nextUrl = clean && cleanTok ? `${basePath}#t=${encodeURIComponent(cleanTok)}` : basePath;
              window.history.pushState(null, '', nextUrl);
              setCheckinCode(clean);
              setCheckinToken(cleanTok);
            }}
            onOpenAdmin={() => {
              window.history.pushState(null, '', '#admin');
              setShowAdmin(true);
            }}
            onOpenGoogleSleep={(opts) => {
              setGoogleSleepModalRange({
                startIsoDate: opts?.startIsoDate,
                endIsoDate: opts?.endIsoDate,
              });
            }}
            googleSleepConnected={googleSleepState.connected}
            googleSleepEmail={googleSleepState.email}
            demoGoogleSleepSync={demoGoogleSleepSync}
            demoBookPlanSnapshot={demoBookPlanSnapshot}
          />
        </ViewErrorBoundary>
      )}

      {/* Existing Original FitPlan Home, Onboarding Questions, Payment ($5/$10/$15), and Untouched Book/PDF Iframe */}
      {showingClassicIframe && (
        <div className="w-full h-[100dvh] flex flex-col bg-[#0A1F16]">
          <div className="shrink-0 h-11 px-3 sm:px-4 bg-[#0E3122] border-b border-emerald-800/60 flex items-center justify-between gap-2 sm:gap-3 text-white">
            {isDemoMode && classicMode === 'book' ? (
              <>
                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setIsDemoMode(false);
                      setOpenedClassicFromSmartApp(false);
                      pendingBookTabRef.current = null;
                      pendingPdfTriggerRef.current = false;
                      setClassicMode('home');
                    }}
                    className="min-h-[34px] px-2 sm:px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap transition"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Ku noqo Bogga Hore</span>
                    <span className="sm:hidden">Hore</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setClassicMode('none');
                      setOpenedClassicFromSmartApp(false);
                    }}
                    className="min-h-[34px] px-2 sm:px-3 py-1 rounded-lg bg-[#0F9D6E] hover:bg-[#0D8A60] text-white text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap transition"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>App Demo</span>
                  </button>
                </div>
                <span className="hidden md:inline text-xs font-semibold text-emerald-300 truncate">
                  Buugga Demo — Akhris Kaliya
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setIsDemoMode(false);
                    setOpenedClassicFromSmartApp(false);
                    pendingBookTabRef.current = null;
                    pendingPdfTriggerRef.current = false;
                    setClassicMode('onboarding');
                  }}
                  className="min-h-[34px] px-2.5 sm:px-3.5 py-1 rounded-lg bg-[#E8B86D] hover:bg-[#f0c57e] text-[#0E3122] text-xs font-extrabold whitespace-nowrap shrink-0 transition"
                >
                  Hel Buuggaaga ($5) →
                </button>
              </>
            ) : openedClassicFromSmartApp || classicMode === 'book' || classicMode === 'pdf' ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setClassicMode('none');
                    setOpenedClassicFromSmartApp(false);
                    setExternalCatalogRevision((r) => r + 1);
                  }}
                  className="min-h-[34px] px-3 py-1 rounded-lg bg-[#0F9D6E] hover:bg-[#0D8A60] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Ku noqo FitPlan App</span>
                </button>
                <span className="text-xs text-slate-300 truncate">
                  {classicMode === 'pdf'
                    ? 'Buugga & Soo Dejinta PDF (Offline)'
                    : classicMode === 'onboarding'
                      ? 'Su’aalaha Onboarding & Xirmooyinka'
                      : classicMode === 'home'
                        ? 'Bogga Hore (FitPlan Home)'
                        : 'Buugga Qorshaha FitPlan'}
                </span>
              </>
            ) : (
              <>
                <span className="text-xs font-bold text-slate-200 truncate">
                  {classicMode === 'onboarding'
                    ? 'FitPlan — Su’aalaha Qiimeynta'
                    : 'FitPlan Somalia — Bogga Hore'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (loadSavedBook()) {
                      setIsDemoMode(false);
                      setClassicMode('none');
                      setExternalCatalogRevision((r) => r + 1);
                    } else {
                      setIsDemoMode(true);
                      setOpenedClassicFromSmartApp(false);
                      setClassicMode('none');
                    }
                  }}
                  className="min-h-[34px] px-3 py-1 rounded-lg bg-[#0F9D6E] hover:bg-[#0D8A60] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition"
                >
                  <span>
                    {loadSavedBook() ? 'App-kaaga' : 'App Demo (Tusaale)'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
          <iframe
            ref={iframeRef}
            src={iframeSrc}
            onLoad={postPwaStateToIframe}
            className="flex-1 w-full border-none"
            title="FitPlan — Qorshaha Nafaqada & Jimicsiga (1, 3 ama 6 Bilood)"
          />
        </div>
      )}

      {showInstallGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-3xl bg-[#123124] border border-emerald-800/60 p-6 shadow-2xl text-[#F4F8F5] space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-extrabold text-[#16A36A]">FitPlan App Mode</div>
                <h3 className="text-lg font-extrabold mt-0.5">
                  {isIOS ? 'Ku Dar Shaashadda iPhone / iPad' : 'Ku Dar Shaashadda Telefoonka'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowInstallGuide(false)}
                aria-label="Xir"
                className="min-h-[40px] min-w-[40px] rounded-xl bg-[#0A1F16] border border-emerald-800/60 flex items-center justify-center text-emerald-100/70 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {isIOS ? (
              <ol className="space-y-2 text-xs sm:text-sm text-emerald-50/90 leading-relaxed list-decimal pl-4">
                <li>
                  Fur boggan adigoo adeegsanaya <strong>Safari</strong>, ka dibna taabo badhanka{' '}
                  <strong>Share</strong> (sanduuqa falaarta sare leh).
                </li>
                <li>
                  Hoos u rog oo dooro <strong>Add to Home Screen</strong>.
                </li>
                <li>
                  Taabo <strong>Add</strong> — FitPlan wuxuu sidii App caadi ah ugu fadhiisanayaa shaashaddaada!
                </li>
              </ol>
            ) : (
              <ol className="space-y-2 text-xs sm:text-sm text-emerald-50/90 leading-relaxed list-decimal pl-4">
                <li>
                  Taabo saddexda dhibcood (<strong>⋮</strong>) ee geeska sare ee Chrome/Browser-ka.
                </li>
                <li>
                  Dooro <strong>Install app</strong> ama <strong>Add to Home screen</strong>.
                </li>
                <li>
                  Hal taabasho ayaad maalin walba ku furaysaa buuggaaga — xitaa internet la’aan.
                </li>
              </ol>
            )}
            <button
              type="button"
              onClick={() => setShowInstallGuide(false)}
              className="w-full min-h-[44px] rounded-xl bg-[#16A36A] hover:bg-[#19B878] text-[#0A1F16] font-extrabold text-sm transition"
            >
              Waan Fahmay
            </button>
          </div>
        </div>
      )}

      {workout3DPayload && (
        <ViewErrorBoundary onReset={() => setWorkout3DPayload(null)}>
          <Workout3DModal
            payload={workout3DPayload}
            onClose={() => setWorkout3DPayload(null)}
            onToggleExerciseDone={(dayNum, exIdx, totalEx) => {
              const win = iframeRef.current?.contentWindow;
              if (win) {
                win.postMessage(
                  {
                    type: 'FITPLAN_3D_EXERCISE_TOGGLED',
                    dayNum,
                    exIdx,
                    totalEx,
                  },
                  window.location.origin,
                );
              }
            }}
            onSaveDetailedLog={async (logEntry) => {
              const activePassCode = (entryParams.pass || checkinCode || '').trim();
              const activePassToken = (entryParams.passToken || checkinToken || '').trim();
              if (!activePassCode) return;
              try {
                await fetch('/api/passes/workout-logs', {
                  method: 'POST',
                  credentials: 'same-origin',
                  headers: {
                    'Content-Type': 'application/json',
                    ...(activePassToken ? { 'x-pass-token': activePassToken } : {}),
                  },
                  body: JSON.stringify({
                    passCode: activePassCode,
                    ...logEntry,
                  }),
                });
              } catch {
                // Local UI feedback already shown
              }
            }}
          />
        </ViewErrorBoundary>
      )}

      {googleSleepModalRange && (
        <ViewErrorBoundary onReset={() => setGoogleSleepModalRange(null)}>
          <GoogleSleepConnectModal
            startIsoDate={googleSleepModalRange.startIsoDate}
            endIsoDate={googleSleepModalRange.endIsoDate}
            onClose={() => setGoogleSleepModalRange(null)}
            onSynced={({ result, email }) => {
              setGoogleSleepState({ connected: true, email });
              const syncedDates = Object.keys(result.sleepByDate || {});
              if (isDemoModeRef.current && syncedDates.length > 0) {
                setDemoGoogleSleepSync((prev) => ({
                  revision: (prev?.revision || 0) + 1,
                  sleepByDate: { ...result.sleepByDate },
                }));
              } else if (!isDemoModeRef.current && syncedDates.length > 0) {
                const savedBook = loadSavedBook();
                const targets = deriveNutritionTargetsFromBook(savedBook);
                const startIso = savedBook?.profile?.startDate || '';
                const all = loadAllTrackers();
                const nowIso = new Date().toISOString();
                let changed = false;

                if (startIso && /^\d{4}-\d{2}-\d{2}$/.test(startIso)) {
                  const [sy, sm, sd] = startIso.split('-').map(Number);
                  const startMs = new Date(sy, (sm || 1) - 1, sd || 1, 12, 0, 0).getTime();
                  for (const [dateKey, rawHrs] of Object.entries(result.sleepByDate)) {
                    const hrs = Number(rawHrs);
                    if (!Number.isFinite(hrs) || hrs <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue;
                    const [dy, dm, dd] = dateKey.split('-').map(Number);
                    const dateMs = new Date(dy, (dm || 1) - 1, dd || 1, 12, 0, 0).getTime();
                    const dayNum = Math.round((dateMs - startMs) / 86400000) + 1;
                    if (dayNum < 1 || dayNum > (targets.totalDays || 180)) continue;
                    const key = String(dayNum);
                    const prev = all[key] || {};
                    const clampedHrs = Math.min(24, Math.round(hrs * 10) / 10);
                    all[key] = {
                      ...prev,
                      dateIso: dateKey,
                      sleep: true,
                      sleepHours: clampedHrs,
                      sleepSource: 'google_fit',
                      dailyCheckin: {
                        dateIso: dateKey,
                        mealsChecked: prev.dailyCheckin?.mealsChecked ?? Boolean(prev.breakfast || prev.lunch || prev.dinner),
                        waterGlasses: prev.dailyCheckin?.waterGlasses ?? (prev.waterGlasses || 0),
                        waterLogged: prev.dailyCheckin?.waterLogged ?? ((prev.waterGlasses || 0) > 0),
                        workoutStatus: prev.dailyCheckin?.workoutStatus ?? (prev.workout ? 'completed' : 'pending'),
                        energyLevel: prev.dailyCheckin?.energyLevel ?? null,
                        fatigueLevel: prev.dailyCheckin?.fatigueLevel ?? null,
                        sorenessLevel: prev.dailyCheckin?.sorenessLevel ?? null,
                        recoveryStatus: prev.dailyCheckin?.recoveryStatus ?? null,
                        sleepHours: clampedHrs,
                        sleepQuality: prev.dailyCheckin?.sleepQuality ?? (clampedHrs >= 7 ? 'good' : clampedHrs >= 5.5 ? 'fair' : 'poor'),
                        weightKg: prev.dailyCheckin?.weightKg ?? null,
                        note: prev.dailyCheckin?.note ?? '',
                        updatedAt: nowIso,
                      },
                      updatedAt: nowIso,
                      pendingSync: true,
                    };
                    changed = true;
                  }
                }
                if (!changed) {
                  const latestDate = syncedDates.sort().pop();
                  const hrs = latestDate ? Number(result.sleepByDate[latestDate]) : 0;
                  if (latestDate && Number.isFinite(hrs) && hrs > 0) {
                    const dayNum = getTodayDayIndex(startIso || undefined, targets.totalDays);
                    const key = String(dayNum);
                    const prev = all[key] || {};
                    const clampedHrs = Math.min(24, Math.round(hrs * 10) / 10);
                    all[key] = {
                      ...prev,
                      dateIso: latestDate,
                      sleep: true,
                      sleepHours: clampedHrs,
                      sleepSource: 'google_fit',
                      dailyCheckin: {
                        dateIso: latestDate,
                        mealsChecked: prev.dailyCheckin?.mealsChecked ?? Boolean(prev.breakfast || prev.lunch || prev.dinner),
                        waterGlasses: prev.dailyCheckin?.waterGlasses ?? (prev.waterGlasses || 0),
                        waterLogged: prev.dailyCheckin?.waterLogged ?? ((prev.waterGlasses || 0) > 0),
                        workoutStatus: prev.dailyCheckin?.workoutStatus ?? (prev.workout ? 'completed' : 'pending'),
                        energyLevel: prev.dailyCheckin?.energyLevel ?? null,
                        fatigueLevel: prev.dailyCheckin?.fatigueLevel ?? null,
                        sorenessLevel: prev.dailyCheckin?.sorenessLevel ?? null,
                        recoveryStatus: prev.dailyCheckin?.recoveryStatus ?? null,
                        sleepHours: clampedHrs,
                        sleepQuality: prev.dailyCheckin?.sleepQuality ?? (clampedHrs >= 7 ? 'good' : clampedHrs >= 5.5 ? 'fair' : 'poor'),
                        weightKg: prev.dailyCheckin?.weightKg ?? null,
                        note: prev.dailyCheckin?.note ?? '',
                        updatedAt: nowIso,
                      },
                      updatedAt: nowIso,
                      pendingSync: true,
                    };
                    changed = true;
                  }
                }

                if (changed) {
                  saveAllTrackers(all);
                  setExternalCatalogRevision((r) => r + 1);
                }
              }

              const win = iframeRef.current?.contentWindow;
              if (win) {
                win.postMessage(
                  {
                    type: 'FITPLAN_GOOGLE_SLEEP_SYNCED',
                    sleepByDate: result.sleepByDate,
                    sessionsCount: result.sessionsCount,
                    email,
                  },
                  window.location.origin
                );
              }
            }}
            onSignedOut={() => {
              setGoogleSleepState({ connected: false, email: '' });
              const win = iframeRef.current?.contentWindow;
              if (win) {
                win.postMessage(
                  {
                    type: 'FITPLAN_GOOGLE_SLEEP_STATE',
                    connected: false,
                    email: '',
                  },
                  window.location.origin
                );
              }
            }}
          />
        </ViewErrorBoundary>
      )}

      {foodCatalogPayload && (
        <ViewErrorBoundary onReset={() => setFoodCatalogPayload(null)}>
          <SomaliFoodCatalogModal
            payload={foodCatalogPayload}
            onClose={() => setFoodCatalogPayload(null)}
            onSave={(saved) => {
              setExternalCatalogRevision((r) => r + 1);
              const win = iframeRef.current?.contentWindow;
              if (win) {
                win.postMessage(
                  {
                    type: 'FITPLAN_FOOD_CATALOG_SAVED',
                    saved,
                  },
                  window.location.origin,
                );
              }
            }}
          />
        </ViewErrorBoundary>
      )}

      {showingClassicIframe &&
        !showAdmin &&
        checkinCode === null &&
        !showInstallGuide &&
        !googleSleepModalRange &&
        !foodCatalogPayload &&
        !workout3DPayload && (() => {
          const savedBookForChat = !isDemoMode ? loadSavedBook() : null;
          const chatContext: 'home' | 'onboarding' | 'book' =
            classicMode === 'onboarding'
              ? 'onboarding'
              : classicMode === 'book' || classicMode === 'pdf'
                ? 'book'
                : 'home';
          return (
            <FitPlanLiveChatWidget
              context={chatContext}
              passCode={savedBookForChat?.passInfo?.passCode || ''}
              orderReferenceId={savedBookForChat?.passInfo?.orderReferenceId || ''}
              customerName={savedBookForChat?.profile?.fullName || ''}
              language="so"
              bottomOffsetClass="bottom-4"
            />
          );
        })()}

      <OfflineIndicator />
    </div>
  );
}
