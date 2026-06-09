import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { ConfirmActionProvider } from './components/ui/ConfirmActionProvider';
import './index.css';

if (typeof globalThis.IntersectionObserver === 'undefined') {
  globalThis.IntersectionObserver = class IntersectionObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as typeof IntersectionObserver;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <ConfirmActionProvider>
        <App />
      </ConfirmActionProvider>
    </AppErrorBoundary>
  </StrictMode>,
);
