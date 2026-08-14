import React from 'react'
import ReactDOM from 'react-dom/client'
import App from '@/App.jsx'
import '@/index.css'

// Supabase falls back to the configured Site URL when a callback URL is ever
// missing from its allow-list. Keep that safe as well: a successful cloud auth
// return that lands on `/` is immediately handed to the real callback route.
// This also repairs old OAuth attempts that were started before the production
// URL configuration was corrected.
const authQuery = new URLSearchParams(window.location.search)
const authHash = new URLSearchParams(window.location.hash.replace(/^#/, ''))
const isRootAuthReturn = window.location.pathname === '/' && (
  authQuery.has('code') ||
  authQuery.has('error') ||
  authQuery.has('error_description') ||
  authHash.has('access_token') ||
  authHash.has('error') ||
  authHash.has('error_description')
)

if (isRootAuthReturn) {
  window.location.replace(`/auth/callback${window.location.search}${window.location.hash}`)
} else {
  ReactDOM.createRoot(document.getElementById('root')).render(
    <App />
  )

  // Keep the branded first-paint shell visible until React has committed its
  // initial frame, preventing a white/empty flash on slower mobile devices.
  window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
    document.getElementById('nexboard-boot')?.remove()
  }))

  // Project documents already use IndexedDB for offline recovery. Retire the old
  // static service worker so a long-lived tab can never keep obsolete auth code
  // after a production deployment.
  if ("serviceWorker" in navigator && import.meta.env.PROD) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.getRegistrations()
        .then((registrations) => Promise.all(registrations.map((registration) => registration.unregister())))
        .catch(() => {});
      if ("caches" in window) {
        caches.keys()
          .then((keys) => Promise.all(keys.filter((key) => key.startsWith("nexboard-")).map((key) => caches.delete(key))))
          .catch(() => {});
      }
    });
  }
}
