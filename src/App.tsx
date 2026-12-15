/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import AdminPanel from './components/AdminPanel';
import AiCheckinPortal from './components/AiCheckinPortal';
import { OfflineIndicator } from './components/PWAInstallButton';
import { Workout3DModal } from './components/Workout3DModal';
import { renderExerciseThumbnails3D } from './components/workout3d/thumbnailRenderer';
import type {
  AthleteGender,
  ExercisePoseKey,
  Workout3DModalPayload,
} from './components/workout3d/types';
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
    const raw = window.location.hash.slice('#checkin'.length).replace(/^\/+/, '');
    return safeDecodeSegment(raw).trim();
  }
  return null;
}

function getInitialPassParamFromLocation(): string {
  if (typeof window === 'undefined') return '';
  return (new URLSearchParams(window.location.search).get('pass') || '').trim();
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
  const [bookPassCode, setBookPassCode] = useState<string>(getInitialPassParamFromLocation);
  const [adminToken, setAdminToken] = useState<string>('');
  const [showInstallGuide, setShowInstallGuide] = useState<boolean>(false);
  const [workout3DPayload, setWorkout3DPayload] = useState<Workout3DModalPayload | null>(null);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const pwaRef = useRef({ isInstallable, isInstalled, isIOS, install });
  pwaRef.current = { isInstallable, isInstalled, isIOS, install };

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
  };

  useEffect(() => {
    postPwaStateToIframe();
  }, [isInstallable, isInstalled, isIOS]);

  useEffect(() => {
    const onHashOrPop = () => {
      setShowAdmin(isAdminLocation());
      setCheckinCode(getCheckinCodeFromLocation());
      setBookPassCode(getInitialPassParamFromLocation());
    };

    const onMessage = async (ev: MessageEvent) => {
      if (ev.origin !== window.location.origin) return;
      if (ev.data && ev.data.type === 'FITPLAN_OPEN_ADMIN') {
        window.history.pushState(null, '', '#admin');
        setShowAdmin(true);
        setCheckinCode(null);
      } else if (ev.data && ev.data.type === 'FITPLAN_OPEN_CHECKIN') {
        const code = String(ev.data.passCode || '').trim();
        const nextUrl = code ? `/checkin/${encodeURIComponent(code)}` : '/checkin';
        window.history.pushState(null, '', nextUrl);
        setShowAdmin(false);
        setCheckinCode(code);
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
      } else if (ev.data && ev.data.type === 'FITPLAN_REQUEST_3D_THUMBS') {
        const poseKeys = Array.isArray(ev.data.poseKeys)
          ? (ev.data.poseKeys as ExercisePoseKey[])
          : [];
        const gender: AthleteGender = ev.data.gender === 'dumar' ? 'dumar' : 'rag';
        const replyWin = (ev.source as Window | null) || iframeRef.current?.contentWindow;
        if (poseKeys.length > 0 && replyWin) {
          requestAnimationFrame(() => {
            const thumbs = renderExerciseThumbnails3D(poseKeys, gender);
            try {
              replyWin.postMessage(
                {
                  type: 'FITPLAN_3D_THUMBS_READY',
                  gender,
                  thumbs,
                },
                window.location.origin,
              );
            } catch {
              // ignore detached iframe
            }
          });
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

  const showingSubView = showAdmin || checkinCode !== null;
  const iframeSrc = bookPassCode
    ? `/assets/aistudio/gemini-code-1796374329003_5455ff16.html?pass=${encodeURIComponent(bookPassCode)}`
    : '/assets/aistudio/gemini-code-1796374329003_5455ff16.html';

  return (
    <div className="w-full h-[100dvh] overflow-hidden bg-[#0F1E2E]">
      {showAdmin && (
        <div className="w-full h-full overflow-y-auto">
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
        <div className="w-full h-full overflow-y-auto">
          <ViewErrorBoundary
            onReset={() => {
              window.history.pushState(null, '', '/');
              setCheckinCode(null);
            }}
          >
            <AiCheckinPortal
              initialCode={checkinCode}
              onBackToApp={() => {
                window.history.pushState(null, '', '/');
                setCheckinCode(null);
              }}
              onOpenBookApp={(passCode: string) => {
                const clean = String(passCode || '').trim();
                const nextUrl = clean ? `/?pass=${encodeURIComponent(clean)}` : '/';
                window.history.pushState(null, '', nextUrl);
                setBookPassCode(clean);
                setCheckinCode(null);
              }}
            />
          </ViewErrorBoundary>
        </div>
      )}

      {!showingSubView && (
        <iframe
          ref={iframeRef}
          src={iframeSrc}
          onLoad={postPwaStateToIframe}
          className="w-full h-full border-none"
          title="FitPlan — Qorshaha Nafaqada & Jimicsiga (1, 3 ama 6 Bilood)"
        />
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
          />
        </ViewErrorBoundary>
      )}

      <OfflineIndicator />
    </div>
  );
}
