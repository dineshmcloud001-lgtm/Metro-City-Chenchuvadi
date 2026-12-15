// Loads the Google Maps JS API on first use only (no cost until 🛰 Map is tapped).
// Clear messages for a missing, wrong or rejected key.
import { esc } from '../state.js';

export const API_KEY = (import.meta.env.VITE_GMAPS_KEY || '').trim();
export const hasKey = () => !!API_KEY && !/PASTE|YOUR_/i.test(API_KEY);

let loading = null;
let authFailed = false;
let onError = () => {};
export const authProblem = () => authFailed;
/** h: HTML message to show when Google rejects the key. */
export const setErrorHandler = fn => { onError = fn; };

const HELP = {
  InvalidKeyMapError: 'The API key is wrong. Copy it again from Google Cloud Console and set <code>VITE_GMAPS_KEY</code>.',
  ApiNotActivatedMapError: 'Enable the <b>Maps JavaScript API</b> for this key in Google Cloud Console.',
  RefererNotAllowedMapError: "This website address is not in the key's allowed websites. Add it under the key's Application restrictions.",
  BillingNotEnabledMapError: 'Turn on billing for the Google Cloud project.',
  ExpiredKeyMapError: 'The API key has expired. Create a new key.',
  ApiProjectMapError: "The key's Google Cloud project has a problem (billing or API access).",
};

export function loadGoogle() {
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    window.__gmReady = () => resolve(window.google);
    window.gm_authFailure = () => {
      authFailed = true;
      onError('<h3>Google rejected the API key</h3>Check that <code>VITE_GMAPS_KEY</code> is correct, the <b>Maps JavaScript API</b> is enabled, billing is on, and this website address is allowed in the key\'s restrictions.');
    };
    // Google reports most key problems only on the console: catch them to show a readable message
    const ce = console.error.bind(console);
    console.error = (...a) => {
      try {
        const m = String(a[0]).match(/Google Maps JavaScript API error: (\w+)/);
        if (m && !authFailed) { authFailed = true; onError(`<h3>Google Maps could not start</h3>${HELP[m[1]] || 'Check the API key settings in Google Cloud Console.'}<br><br><code>${esc(m[1])}</code>`); }
      } catch { /* ignore */ }
      ce(...a);
    };
    const s = document.createElement('script');
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(API_KEY)}&v=weekly&loading=async&callback=__gmReady&language=en&region=IN`;
    s.async = true;
    s.onerror = () => { loading = null; reject(new Error('Could not reach Google Maps. Check the internet connection.')); };
    document.head.appendChild(s);
  });
  return loading;
}
