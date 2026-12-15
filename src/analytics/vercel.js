// Vercel Web Analytics (cookie-free). Only page views; the URL is reduced to ?plot= and utm_* so
// no personal data can reach Vercel (names and numbers only ever go to the client's sheet).
import { inject } from '@vercel/analytics';

export function initAnalytics() {
  if (!import.meta.env.PROD) return;
  inject({
    mode: 'production',
    beforeSend(ev) {
      try {
        const u = new URL(ev.url);
        [...u.searchParams.keys()].forEach(k => { if (k !== 'plot' && !k.startsWith('utm_')) u.searchParams.delete(k); });
        u.hash = '';
        return { ...ev, url: u.toString() };
      } catch { return ev; }
    },
  });
}
