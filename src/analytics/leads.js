// Enquiry transport to the Google Apps Script web app (VITE_LEAD_ENDPOINT), plus UTM capture.
// Leads are queued in localStorage first and removed only after a successful send, so a lead is
// never lost: a failed or slow (> 4 s) send is retried on the next page load. Skips are fire-and-forget.
const ENDPOINT = import.meta.env.VITE_LEAD_ENDPOINT || '';
const QKEY = 'sm.leadQueue';
const UKEY = 'sm.utm';
const UTM = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];

/** UTM parameters of the landing URL, kept for the browser session. */
export function utm() {
  try {
    const qs = new URLSearchParams(location.search), got = {};
    UTM.forEach(k => { const v = qs.get(k); if (v) got[k] = v.slice(0, 100); });
    if (Object.keys(got).length) sessionStorage.setItem(UKEY, JSON.stringify(got));
    return JSON.parse(sessionStorage.getItem(UKEY) || '{}');
  } catch { return {}; }
}

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const readQ = () => { try { return JSON.parse(localStorage.getItem(QKEY) || '[]'); } catch { return []; } };
const writeQ = q => { try { localStorage.setItem(QKEY, JSON.stringify(q.slice(-20))); } catch { /* storage full or blocked */ } };

async function post(payload, timeout) {
  if (!ENDPOINT) return false;
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeout);
  try {
    // text/plain keeps this a "simple" request (no CORS preflight, which Apps Script does not answer)
    await fetch(ENDPOINT, { method: 'POST', mode: 'no-cors', keepalive: true, signal: ctl.signal, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(t);
  }
}

const base = (type, plot, status) => ({ type, plot, status, page: location.origin + location.pathname + (plot ? `?plot=${plot}` : ''), ...utm(), timestamp: new Date().toISOString() });

/** Queue and send a lead. Resolves after the send or after 4 s, whichever is first (true = sent). */
export function sendLead({ name, mobile, bestTime, plot, status }) {
  const p = { ...base('lead', plot, status), name, mobile, bestTime: bestTime || '', id: uid() };
  writeQ([...readQ(), p]);
  return post(p, 4000).then(ok => { if (ok) writeQ(readQ().filter(x => x.id !== p.id)); return ok; });
}

/** Anonymous enquiry count (no personal data). Fire and forget. */
export function sendSkip({ plot, status }) {
  post({ ...base('skip', plot, status), id: uid() }, 4000);
}

/** Retry leads left over from earlier visits. */
export async function flushQueue() {
  const q = readQ();
  if (!q.length || !ENDPOINT) return;
  for (const p of q) {
    if (await post({ ...p, retry: true }, 6000)) writeQ(readQ().filter(x => x.id !== p.id));
  }
}

export const leadsConfigured = () => !!ENDPOINT;
