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
registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(<App />);
window.__MINTLY_MOUNTED__ = true;
