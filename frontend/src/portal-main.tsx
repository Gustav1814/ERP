import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import CompanyPortalApp from './CompanyPortalApp';
import { isPortalPathname } from './lib/portalRoutes';
import './index.css';

if (typeof globalThis.IntersectionObserver === 'undefined') {
  globalThis.IntersectionObserver = class IntersectionObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof IntersectionObserver;
}

if (!isPortalPathname()) {
  window.location.replace('/#/login');
} else {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <AppErrorBoundary>
        <CompanyPortalApp />
      </AppErrorBoundary>
    </StrictMode>,
  );
}
