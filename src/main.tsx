import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, MemoryRouter } from 'react-router-dom';
import { App } from './App';
import { BackendContext, type Backend } from './data/backend';
import './index.css';

const { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: key, VITE_DEMO_ONLY: demoOnly } = import.meta.env;

async function start() {
  // While a theme is being chosen, the demo opens in any of them: /demo?theme=night
  const theme = new URLSearchParams(location.search).get('theme');
  if (theme && location.pathname.startsWith('/demo')) document.documentElement.dataset.theme = theme;

  // Without a database to talk to, a fresh checkout still opens the demo.
  if (!demoOnly && !(url && key) && !location.pathname.startsWith('/demo')) history.replaceState(null, '', '/demo');
  const demo = !!demoOnly || /^\/demo(\/|$)/.test(location.pathname);

  // Each backend is its own download, so students never fetch the demo and the demo never fetches Supabase.
  const backend: Backend = demo
    ? (await import('./data/demo')).demoBackend()
    : (await import('./data/supabase')).supabaseBackend(url, key);

  const app = <BackendContext.Provider value={backend}><App /></BackendContext.Provider>;
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      {demoOnly ? <MemoryRouter>{app}</MemoryRouter> : <BrowserRouter basename={demo ? '/demo' : '/'}>{app}</BrowserRouter>}
    </StrictMode>,
  );
}

void start();
