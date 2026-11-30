import React from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'حدث خطأ غير متوقع أثناء عرض الواجهة',
    };
  }

  componentDidCatch(error: Error) {
    console.error('VNDR UI error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-screen bg-[#F7F8FA] flex items-center justify-center p-6"
        >
          <div className="max-w-md w-full bg-white border border-neutral-200 rounded-2xl p-7 text-center space-y-4">
            <h1 className="text-lg font-bold text-[#111318]">
              تعذر عرض لوحة الإدارة
            </h1>
            <p className="text-sm text-neutral-600 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="h-10 px-5 rounded-xl bg-[#0C0D10] text-[#EAB308] text-sm font-semibold"
            >
              إعادة تحميل الصفحة
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const rootEl = document.getElementById('root')!;
const appTree = (
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);

if (rootEl.hasChildNodes()) {
  try {
    hydrateRoot(rootEl, appTree, {
      onRecoverableError(error) {
        console.warn('Hydration recovered:', error);
      },
    });
  } catch {
    createRoot(rootEl).render(appTree);
  }
} else {
  createRoot(rootEl).render(appTree);
}

// Clean up any legacy Service Worker & Cache Storage from earlier deployments
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker
    .getRegistrations()
    .then((registrations) => {
      registrations.forEach((reg) => {
        reg.unregister().catch(() => {});
      });
    })
    .catch(() => {});
}
if (typeof window !== 'undefined' && 'caches' in window) {
  caches
    .keys()
    .then((keys) => {
      keys.forEach((k) => {
        caches.delete(k).catch(() => {});
      });
    })
    .catch(() => {});
}

