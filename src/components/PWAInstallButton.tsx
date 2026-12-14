import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../pwa/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (!ok) return;
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center justify-center gap-2 rounded-xl font-extrabold transition min-h-[44px] whitespace-nowrap shrink-0 ${
          compact
            ? 'bg-[#10B981]/15 border border-[#10B981]/50 text-[#10B981] hover:bg-[#10B981] hover:text-[#0F1E2E] px-3.5 py-2 text-xs'
            : 'bg-[#F59E0B] hover:bg-amber-400 text-[#0F1E2E] px-4 py-2.5 text-xs sm:text-sm shadow-sm'
        }`}
      >
        {isInstallable ? <Download className="w-4 h-4 shrink-0" /> : <Smartphone className="w-4 h-4 shrink-0" />}
        <span>{isIOS ? 'Ku Dar Shaashadda (iPhone)' : 'Ku Dar Shaashadda (App)'}</span>
      </button>

      {showGuide && (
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
                onClick={() => setShowGuide(false)}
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
              onClick={() => setShowGuide(false)}
              className="w-full min-h-[44px] rounded-xl bg-[#10B981] hover:bg-emerald-400 text-[#0F1E2E] font-extrabold text-sm transition"
            >
              Waan Fahmay
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-[#F59E0B] px-3.5 py-2 text-xs font-extrabold text-[#0F1E2E] shadow-lg">
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>Offline Mode — Buuggaaga kaydsan ayaad adeegsanaysaa</span>
    </div>
  );
};
