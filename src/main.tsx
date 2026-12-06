import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import {preloadMochiAssets} from './components/brand/mochiLogic';

declare global {
  interface Window {
    __MINTLY_MOUNTED__?: boolean;
  }
}

preloadMochiAssets();

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  let isTopLevel = false;
  try {
    isTopLevel = window.self === window.top;
  } catch {
    isTopLevel = false;
  }
  if (isTopLevel) {
    try {
      registerSW({
        immediate: true,
        onRegisterError: () => {
          // Ignore SW registration restrictions in sandboxed browsers
        },
      });
    } catch {
      // Ignore synchronous SW registration errors
    }
  }
}

createRoot(document.getElementById('root')!).render(<App />);
window.__MINTLY_MOUNTED__ = true;
