// Colour key under the Status / Facing / Size buttons (top right): what the plot colours mean in the current mode
// (with counts in Status mode). Roads and common-use sites are named on the map itself, so they are not listed.
import { S, $, esc } from '../state.js';
import { legendItems } from '../data/status.js';

const MODE_NAMES = { status: 'Status', facing: 'Facing', size: 'Size' };

const chip = ([c, t]) => `<span><i style="background:${esc(c)}"></i>${esc(t)}</span>`;

// short labels so each mode fits on one line on a phone: "North" not "North facing", sq.ft once in the heading
const short = t => (S.mode === 'facing' ? t.replace(/ facing$/, '') : S.mode === 'size' ? t.replace(/\s*sq\.ft$/, '').replace(/ – /, '–') : t);

export function renderLegend() {
  const head = (MODE_NAMES[S.mode] || 'Plots') + (S.mode === 'size' ? ' (sq.ft)' : '');
  $('legend').innerHTML = `<div class="lgbox"><div class="lgrow"><b>${esc(head)}:</b>${legendItems().map(([c, t]) => chip([c, short(t)])).join('')}</div></div>`;
}
