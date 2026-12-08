import '@fontsource/press-start-2p/400.css';
import 'nes.css/css/nes.min.css';
import './styles.css';
import { registerSW } from 'virtual:pwa-register';
import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router';
import { HomePage } from './pages/HomePage';

// Phaser is ~1.3 MB: only load it once the player actually starts a match.
const GamePage = lazy(() => import('./pages/GamePage').then((m) => ({ default: m.GamePage })));
const game = (mode: 'random' | 'private') => (
  <Suspense fallback={<main className="screen game" />}>
    <GamePage mode={mode} />
  </Suspense>
);

const router = createBrowserRouter([
  { path: '/', element: <HomePage /> },
  { path: '/play', element: game('random') },
  { path: '/room/:code', element: game('private') },
  { path: '*', element: <Navigate to="/" replace /> },
]);

registerSW({ immediate: true });

const root = document.getElementById('root');
if (!root) throw new Error('#root is missing');

createRoot(root).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
