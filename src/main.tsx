import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

const hadSwController =
  typeof navigator !== 'undefined' &&
  'serviceWorker' in navigator &&
  Boolean(navigator.serviceWorker.controller);

if (hadSwController) {
  let reloadedForNewSw = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloadedForNewSw) return;
    reloadedForNewSw = true;
    window.location.reload();
  });
}

registerSW({
  immediate: true,
  onRegisteredSW(_swUrl, registration) {
    if (registration) {
      registration.update().catch(() => {});
    }
  },
});

createRoot(document.getElementById('root')!).render(<App />);
