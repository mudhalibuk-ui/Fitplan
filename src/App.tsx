/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import AdminPanel from './components/AdminPanel';
import AiCheckinPortal from './components/AiCheckinPortal';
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
import {
  buildClassicIframeSrc,
  loadSavedBook,
  resolveInitialClassicMode,
  type ClassicViewMode,
  type EntryLocationParams,
} from './lib/customerStore';
import { buildSyncedMealPlanFromCatalog } from './lib/fitplanDomain';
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
        <div className="min-h-screen bg-[#0F1E2E] text-[#F8FAFC] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#152639] border border-slate-700 rounded-2xl p-6 text-center space-y-4">
            <div className="text-lg font-extrabold text-[#F8FAFC]">Bogga Waa La Soo Celinayaa</div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Cilad yar ayaa ku dhacday furitaanka boggan. Fadlan mar kale isku day ama ku noqo bogga hore ee FitPlan.
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false });
                this.props.onReset();
              }}
              className="px-5 py-2.5 rounded-xl bg-[#10B981] text-[#0F1E2E] font-extrabold text-xs"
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
  const [checkinCode, setCheckinCode] = useState<string | null>(getCheckinCodeFromLocation);
  const [checkinToken, setCheckinToken] = useState<string>(getCheckinTokenFromLocation);
  const [entryParams, setEntryParams] = useState(getInitialEntryParamsFromLocation);
  const [classicMode, setClassicMode] = useState<ClassicViewMode>(() => {
    const p = getInitialEntryParamsFromLocation();
    return resolveInitialClassicMode(p, Boolean(loadSavedBook()));
  });
  const [openedClassicFromSmartApp, setOpenedClassicFromSmartApp] = useState<boolean>(false);
  const [externalCatalogRevision, setExternalCatalogRevision] = useState<number>(0);
  const [adminToken, setAdminToken] = useState<string>('');
  const [showInstallGuide, setShowInstallGuide] = useState<boolean>(false);
  const [workout3DPayload, setWorkout3DPayload] = useState<Workout3DModalPayload | null>(null);
  const [foodCatalogPayload, setFoodCatalogPayload] = useState<FoodCatalogInitialPayload | null>(null);
  const [googleSleepModalRange, setGoogleSleepModalRange] = useState<{
    startIsoDate?: string;
    endIsoDate?: string;
  } | null>(null);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const pendingPdfTriggerRef = useRef<boolean>(false);
  const pendingBookTabRef = useRef<'today' | 'full' | 'tools' | null>(null);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const pwaRef = useRef({ isInstallable, isInstalled, isIOS, install });
  pwaRef.current = { isInstallable, isInstalled, isIOS, install };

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
    // Hydrate saved catalog snapshot from localStorage (supports offline reload & legacy saved records)
    try {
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
        const p = (ev.data.payload || {}) as FoodCatalogInitialPayload;
        setFoodCatalogPayload({ ...p, lockPrescribedGrams: true });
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

  const showingSubView = showAdmin || checkinCode !== null;
  const showingClassicIframe = !showingSubView && classicMode !== 'none';
  const iframeSrc =
    classicMode !== 'none'
      ? buildClassicIframeSrc(classicMode, entryParams)
      : '/assets/aistudio/gemini-code-1796374329003_5455ff16.html';

  const handleOpenClassicView = (mode: Exclude<ClassicViewMode, 'none'>) => {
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
    <div className="w-full min-h-[100dvh] bg-[#F7F8F5]">
      {showAdmin && (
        <div className="w-full h-[100dvh] overflow-y-auto bg-[#0F1E2E]">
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

      {!showAdmin && checkinCode !== null && (
        <div className="w-full h-[100dvh] overflow-y-auto bg-[#0F1E2E]">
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
            externalCatalogRevision={externalCatalogRevision}
            onCatalogStateSaved={(saved) => {
              const win = iframeRef.current?.contentWindow;
              if (win) {
                win.postMessage(
                  { type: 'FITPLAN_FOOD_CATALOG_SAVED', saved },
                  window.location.origin,
                );
              }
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
          />
        </ViewErrorBoundary>
      )}

      {/* Existing Original FitPlan Home, Onboarding Questions, Payment ($5/$10/$15), and Untouched Book/PDF Iframe */}
      {showingClassicIframe && (
        <div className="w-full h-[100dvh] flex flex-col bg-[#0F1E2E]">
          <div className="shrink-0 h-11 px-3 sm:px-4 bg-[#0F2438] border-b border-slate-700/80 flex items-center justify-between gap-3 text-white">
            {openedClassicFromSmartApp || classicMode === 'book' || classicMode === 'pdf' ? (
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
                    setClassicMode('none');
                    setExternalCatalogRevision((r) => r + 1);
                  }}
                  className="min-h-[34px] px-3 py-1 rounded-lg bg-[#0F9D6E] hover:bg-[#0D8A60] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span>App-ka Maalinlaha ah</span>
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
          <div className="w-full max-w-sm rounded-3xl bg-[#152639] border border-slate-700 p-6 shadow-2xl text-[#F8FAFC] space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-extrabold text-[#10B981]">FitPlan App Mode</div>
                <h3 className="text-lg font-extrabold mt-0.5">
                  {isIOS ? 'Ku Dar Shaashadda iPhone / iPad' : 'Ku Dar Shaashadda Telefoonka'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowInstallGuide(false)}
                aria-label="Xir"
                className="min-h-[40px] min-w-[40px] rounded-xl bg-[#0F1E2E] border border-slate-700 flex items-center justify-center text-slate-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2 text-xs sm:text-sm text-slate-200 leading-relaxed list-decimal pl-4">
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
              <ol className="space-y-2 text-xs sm:text-sm text-slate-200 leading-relaxed list-decimal pl-4">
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
              className="w-full min-h-[44px] rounded-xl bg-[#10B981] hover:bg-emerald-400 text-[#0F1E2E] font-extrabold text-sm transition"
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

      <OfflineIndicator />
    </div>
  );
}
