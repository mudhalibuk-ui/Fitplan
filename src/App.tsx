/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import AdminPanel from './components/AdminPanel';
import AiCheckinPortal from './components/AiCheckinPortal';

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
  const [adminToken, setAdminToken] = useState<string>('');

  useEffect(() => {
    const onHashOrPop = () => {
      setShowAdmin(isAdminLocation());
      setCheckinCode(getCheckinCodeFromLocation());
    };

    const onMessage = (ev: MessageEvent) => {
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

  return (
    <div className="w-screen h-screen overflow-hidden bg-[#0F1E2E]">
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
            />
          </ViewErrorBoundary>
        </div>
      )}

      {!showingSubView && (
        <iframe
          src="/assets/aistudio/gemini-code-1796374329003_5455ff16.html"
          className="w-full h-full border-none"
          title="FitPlan — Qorshaha Nafaqada & Jimicsiga (1, 3 ama 6 Bilood)"
        />
      )}
    </div>
  );
}
