import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { initOfflinePlantsDb } from './data/offlinePlantsDb.ts';

createRoot(document.getElementById('root')!).render(<App />);

// Load the offline public plants DB (public/plants_db.json -> IndexedDB) in the background
void initOfflinePlantsDb();

// Register Service Worker for PWA offline static caching (production builds)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        reg.update().catch(() => {});
      })
      .catch((err) => {
        console.warn('[PWA] Service Worker registration skipped:', err);
      });
  });
}
