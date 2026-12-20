import React from 'react';
import { AdminPortal } from './admin/AdminPortal.jsx';
import { CustomerPortal } from './customer/CustomerPortal.jsx';

function detectPortalMode() {
  if (typeof window !== 'undefined' && window.__NP_PORTAL__) {
    return window.__NP_PORTAL__;
  }
  return window.location.port === '4200' ? 'admin' : 'customer';
}

function detectHostSlug() {
  if (typeof window !== 'undefined' && typeof window.__NP_HOST_SLUG__ === 'string' && window.__NP_HOST_SLUG__) {
    return window.__NP_HOST_SLUG__;
  }
  const host = (window.location.hostname || '').toLowerCase();
  if (host.endsWith('.localhost')) return host.slice(0, -'.localhost'.length);
  if (host.endsWith('.npsuremdm.io')) return host.slice(0, -'.npsuremdm.io'.length);
  return '';
}

export function App() {
  const portal = detectPortalMode();
  if (portal === 'admin') {
    return <AdminPortal />;
  }
  const hostSlug = detectHostSlug();
  return <CustomerPortal hostSlug={hostSlug} />;
}
