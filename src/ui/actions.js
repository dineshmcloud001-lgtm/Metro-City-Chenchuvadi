// Bottom buttons: WhatsApp (straight to WhatsApp), Instagram (project.json contact.instagram; hidden if empty), Offers (enquiry form with no plot) and Site Details (sheet.js).
import { S, $ } from '../state.js';
import { openLeadForm, openWhatsAppGeneral } from './leadForm.js';

export function initActions() {
  const P = S.project;
  if (P.contact?.whatsapp) $('waBtn').addEventListener('click', openWhatsAppGeneral);
  else $('waBtn').hidden = true;
  const ig = P.contact?.instagram;
  if (ig && /^https:\/\//.test(ig)) { $('igBtn').href = ig; $('igBtn').hidden = false; }
  $('offerLbl').textContent = P.offer?.button || 'Offers';
  $('offerBtn').setAttribute('aria-label', $('offerLbl').textContent);   // phones show only the icon
  $('offerBtn').addEventListener('click', () => openLeadForm(null));
}
