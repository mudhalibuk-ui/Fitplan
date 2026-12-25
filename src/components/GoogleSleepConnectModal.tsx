import React, { useState } from 'react';
import { CheckCircle2, Moon, RefreshCw, X } from 'lucide-react';
import {
  clearInMemoryGoogleFitToken,
  fetchGoogleFitSleepData,
  getCurrentGoogleFitUser,
  getInMemoryGoogleFitToken,
  signInWithGoogleForSleep,
  signOutGoogleFitSleep,
  type GoogleFitSleepSyncResult,
} from '../lib/googleSleepFit';

interface GoogleSleepConnectModalProps {
  startIsoDate?: string;
  endIsoDate?: string;
  onClose: () => void;
  onSynced: (payload: {
    result: GoogleFitSleepSyncResult;
    email: string;
  }) => void;
  onSignedOut: () => void;
}

export function GoogleSleepConnectModal({
  startIsoDate,
  endIsoDate,
  onClose,
  onSynced,
  onSignedOut,
}: GoogleSleepConnectModalProps) {
  const [token, setToken] = useState<string | null>(() => getInMemoryGoogleFitToken());
  const [email, setEmail] = useState<string>(() => getCurrentGoogleFitUser()?.email || '');
  const [isBusy, setIsBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [emptyMsg, setEmptyMsg] = useState('');

  const runSync = async (activeToken: string, userEmail: string) => {
    setIsBusy(true);
    setErrorMsg('');
    setEmptyMsg('');
    try {
      const result = await fetchGoogleFitSleepData(activeToken, startIsoDate, endIsoDate);
      if (result.sessionsCount === 0 || Object.keys(result.sleepByDate).length === 0) {
        setEmptyMsg(
          'Xog hurdo ah laguma helin koontadaada Google Fit maalmahan. Hubi in Google Fit uu diiwaangeliyey hurdadaada (ama ku xir Health Connect Android), ama si gacan ah u geli saacadaha hurdadaada.'
        );
      }
      onSynced({ result, email: userEmail });
      if (Object.keys(result.sleepByDate).length > 0) {
        onClose();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'AUTH_EXPIRED') {
        clearInMemoryGoogleFitToken();
        setToken(null);
        setErrorMsg('Oggolaanshaha Google Fit wuu dhacay. Fadlan mar kale gal si aad u cusboonaysiiso.');
      } else if (msg === 'GOOGLE_FIT_API_DISABLED') {
        setErrorMsg(
          'Google Fitness API weli lagama daarin mashruuca Google Cloud (malin-kaabe). Daar "Fitness API" Google Cloud Console ka dibna mar kale tijaabi.'
        );
      } else if (msg === 'GOOGLE_FIT_SCOPE_MISSING') {
        clearInMemoryGoogleFitToken();
        setToken(null);
        setErrorMsg(
          'Oggolaanshaha akhrinta hurdada (Google Fit Sleep) lama saxin. Mar kale gal oo calaamadee sanduuqa oggolaanshaha hurdada.'
        );
      } else if (msg.startsWith('GOOGLE_FIT_HTTP_')) {
        const status = msg.replace('GOOGLE_FIT_HTTP_', '');
        setErrorMsg(
          `Google Fit API wuxuu soo celiyey cilad (HTTP ${status}). Fadlan mar kale isku day ama si gacan ah u geli hurdadaada.`
        );
      } else {
        setErrorMsg('Xogta hurdada ee Google Fit lama soo rari karin hadda. Fadlan mar kale isku day.');
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setIsBusy(true);
    setErrorMsg('');
    setEmptyMsg('');
    try {
      const { user, accessToken } = await signInWithGoogleForSleep();
      const userEmail = user.email || '';
      setToken(accessToken);
      setEmail(userEmail);
      await runSync(accessToken, userEmail);
    } catch (err: unknown) {
      const errCode = (err as { code?: string })?.code || '';
      const errMsg = err instanceof Error ? err.message : '';
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      if (errCode === 'auth/popup-closed-by-user' || errCode === 'auth/cancelled-popup-request') {
        setErrorMsg('Daaqadda Google waa la xiray ka hor intaan la dhammayn.');
      } else if (errCode === 'auth/popup-blocked') {
        setErrorMsg('Browser-kaagu wuu celiyey daaqadda Google. Fadlan oggolow pop-ups oo mar kale taabo.');
      } else if (errCode === 'auth/unauthorized-domain') {
        setErrorMsg(
          `Domain-kan (${host || 'site-kan'}) kuma jiro Firebase Authorized Domains. Ku dar "${host}" Firebase Auth Settings.`
        );
      } else if (errCode === 'auth/operation-not-allowed') {
        setErrorMsg('Google Sign-In weli lagama daarin Firebase Authentication Settings.');
      } else if (errCode === 'auth/network-request-failed') {
        setErrorMsg('Internet-ku wuu go’ay ama Google lama gaari karin. Hubi xiriirkaaga oo mar kale isku day.');
      } else if (errMsg === 'GOOGLE_TOKEN_MISSING') {
        setErrorMsg('Google ma soo celin furaha oggolaanshaha (access token). Fadlan mar kale gal oo oggolow xogta hurdada.');
      } else {
        setErrorMsg(`Ku xiridda Google Fit ma suurtagalin (${errCode || errMsg || 'cilad aan la aqoon'}).`);
      }
      setIsBusy(false);
    }
  };

  const handleDisconnect = async () => {
    setIsBusy(true);
    try {
      await signOutGoogleFitSleep();
      setToken(null);
      setEmail('');
      setEmptyMsg('');
      setErrorMsg('');
      onSignedOut();
      onClose();
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#123D2B]/55 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full max-w-[430px] rounded-t-3xl sm:rounded-3xl bg-white border border-[#E4EAE6] p-5 pb-7 sm:p-6 shadow-2xl text-[#202A25] space-y-4">
        <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-[#EDF2EE]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#123D2B] text-[#E8B86D] flex items-center justify-center shrink-0">
              <Moon className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#16A36A]">
                Google Sleep · Google Fit
              </div>
              <h3 className="text-base font-extrabold text-[#123D2B] leading-snug">
                Ku Xir Warbixinta Hurdada Otomaatig
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Xir"
            className="min-h-[38px] min-w-[38px] rounded-xl bg-[#F8FAF8] border border-[#E4EAE6] flex items-center justify-center text-[#5C6B63] hover:text-[#123D2B] transition shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-[#5C6B63] leading-relaxed">
          Marka aad oggolaansho siiso <strong className="text-[#123D2B]">Google Fit / Google Sleep</strong>, FitPlan wuxuu si otomaatig ah u akhriyeyaa saacadaha aad seexatay habeenkii wuxuuna ku soo bandhigayaa warbixintaada hurdada maalinlaha ah.
        </p>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs font-semibold leading-relaxed">
            {errorMsg}
          </div>
        )}

        {emptyMsg && (
          <div className="p-3 rounded-xl bg-[#FDF8EE] border border-[#EFE0BC] text-[#7C5315] text-xs font-semibold leading-relaxed">
            {emptyMsg}
          </div>
        )}

        {!token ? (
          <div className="space-y-3 pt-1">
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={isBusy}
              className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-white hover:bg-[#F8FAF8] text-[#1F1F1F] border border-[#CBD5E1] font-bold text-sm flex items-center justify-center gap-3 shadow-xs transition disabled:opacity-60"
            >
              <svg
                version="1.1"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 48 48"
                className="w-5 h-5 shrink-0"
                aria-hidden="true"
              >
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                />
                <path
                  fill="#4285F4"
                  d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                />
                <path
                  fill="#34A853"
                  d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                />
                <path fill="none" d="M0 0h48v48H0z" />
              </svg>
              <span>{isBusy ? 'Waxaa la xirayaa Google Sleep...' : 'Sign in with Google'}</span>
            </button>
            <div className="text-[11px] text-[#5C6B63] text-center">
              Xogta hurdada oo keliya ayaa la akhriyaa iyadoo ogolaanshahaaga leh.
            </div>
          </div>
        ) : (
          <div className="space-y-3 pt-1">
            <div className="p-3.5 rounded-xl bg-[#EFFAF4] border border-[#BCE6D1] flex items-center gap-2.5 text-xs">
              <CheckCircle2 className="w-4 h-4 text-[#16A36A] shrink-0" />
              <div className="min-w-0">
                <div className="font-extrabold text-[#123D2B]">Google Sleep Waa Ku Xiran Yahay</div>
                {email && <div className="text-[#5C6B63] truncate">{email}</div>}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => runSync(token, email)}
                disabled={isBusy}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#16A36A] hover:bg-[#128A59] text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 ${isBusy ? 'animate-spin' : ''}`} />
                <span>{isBusy ? 'Waa la soo jiidayaa...' : 'Soo Jiid Warbixinta Hurdada Hadda'}</span>
              </button>
              <button
                type="button"
                onClick={handleDisconnect}
                disabled={isBusy}
                className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-[#F8FAF8] border border-[#E4EAE6] hover:border-[#FCA5A5] text-[#5C6B63] hover:text-[#DC2626] font-bold text-xs transition"
              >
                Ka Saar Google Sleep
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
