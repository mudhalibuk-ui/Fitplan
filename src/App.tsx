/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import AdminPanel from './components/AdminPanel';
import AiCheckinPortal from './components/AiCheckinPortal';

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
  const path = window.location.pathname || '';
  if (path === '/checkin' || path === '/checkin/') {
    return new URLSearchParams(window.location.search).get('code') || '';
  }
  if (path.startsWith('/checkin/')) {
    return decodeURIComponent(path.slice('/checkin/'.length).replace(/\/+$/, ''));
  }
  if (window.location.hash.startsWith('#checkin')) {
    const raw = window.location.hash.slice('#checkin'.length).replace(/^\/+/, '');
    return decodeURIComponent(raw);
  }
  return null;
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
          <AdminPanel
            token={adminToken}
            onTokenChange={setAdminToken}
            onBackToApp={() => {
              window.history.pushState(null, '', '/');
              setShowAdmin(false);
            }}
          />
        </div>
      )}

      {!showAdmin && checkinCode !== null && (
        <div className="w-full h-full overflow-y-auto">
          <AiCheckinPortal
            initialCode={checkinCode}
            onBackToApp={() => {
              window.history.pushState(null, '', '/');
              setCheckinCode(null);
            }}
          />
        </div>
      )}

      <iframe
        src="/assets/aistudio/gemini-code-1796374329003_5455ff16.html"
        className={showingSubView ? 'hidden' : 'w-full h-full border-none'}
        title="FitPlan — Qorshaha Nafaqada & Jimicsiga (1, 3 ama 6 Bilood)"
      />
    </div>
  );
}
