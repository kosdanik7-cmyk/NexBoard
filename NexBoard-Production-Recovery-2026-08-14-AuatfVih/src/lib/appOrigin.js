// Public links follow the deployed environment. Production, staging and Vercel
// previews therefore never leak users into a legacy host.
export const PUBLIC_APP_ORIGIN = String(
  import.meta.env.VITE_APP_URL
  || import.meta.env.VITE_PUBLIC_APP_URL
  || (typeof window !== "undefined" ? window.location.origin : "http://127.0.0.1:5173"),
).replace(/\/$/, "");

export const publicShareUrl = (shareId) => `${PUBLIC_APP_ORIGIN}/share/${encodeURIComponent(shareId)}`;
