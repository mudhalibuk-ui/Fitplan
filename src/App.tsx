/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import AdminPanel from './components/AdminPanel';

function isAdminLocation(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.location.hash === '#admin' ||
    window.location.pathname === '/admin' ||
    new URLSearchParams(window.location.search).get('admin') === '1'
  );
}

export default function App() {
  const [showAdmin, setShowAdmin] = useState<boolean>(isAdminLocation);
  const [adminToken, setAdminToken] = useState<string>('');

  useEffect(() => {
    const onHashOrPop = () => {
      setShowAdmin(isAdminLocation());
    };

    const onMessage = (ev: MessageEvent) => {
      if (ev.origin !== window.location.origin) return;
      if (ev.data && ev.data.type === 'FITPLAN_OPEN_ADMIN') {
        window.history.pushState(null, '', '#admin');
        setShowAdmin(true);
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

      <iframe
        src="/assets/aistudio/gemini-code-1796374329003_5455ff16.html"
        className={showAdmin ? 'hidden' : 'w-full h-full border-none'}
        title="FitPlan — Qorshaha Nafaqada & Jimicsiga (1, 3 ama 6 Bilood)"
      />
    </div>
  );
}
