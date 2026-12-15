/**
 * 3D Site Map – enquiry backend (Google Apps Script web app).
 *
 * Every tap on "Ask on WhatsApp" in the site map is sent here:
 *   - with a name and mobile  → a row in "Leads" and a row in "Enquiries", plus an email alert
 *   - skipped (no details)    → a row in "Enquiries" only (anonymous count)
 * "Summary" holds live totals, top plots, sources and a daily count (formulas, built by setup()).
 *
 * Repeats are ignored: the same request (same id, e.g. a retry from the visitor's browser) is
 * saved once, and the same mobile asking about the same plot again within 10 minutes is saved once.
 *
 * SETUP (one time)
 * 1. Create a Google Sheet, e.g. "<Project> – Site map enquiries".
 * 2. In that sheet: Extensions → Apps Script. Delete the sample code, paste this file, Save.
 * 3. Put the address(es) that should get an email for each new lead in CONFIG.NOTIFY_EMAIL
 *    (comma-separated). Leave it empty for no emails.
 * 4. Choose the function `setup` in the toolbar, press Run, and allow the permissions it asks for.
 *    It makes the Leads, Enquiries and Summary tabs.
 * 5. Deploy → New deployment → Select type: Web app.
 *    Execute as: Me.   Who has access: Anyone.   Deploy.
 * 6. Copy the Web app URL (it ends in /exec). In Vercel → Project → Settings → Environment
 *    Variables, set VITE_LEAD_ENDPOINT to that URL, then redeploy the site.
 * 7. Test: open the site, tap a plot → Ask on WhatsApp, fill the form. A row should appear in
 *    Leads within a few seconds, and the email alert should arrive.
 *
 * After you change this code: Deploy → Manage deployments → pencil icon → Version: New version →
 * Deploy. The URL stays the same.
 *
 * Privacy: names and mobiles are kept only in this sheet. Share the sheet only with the sales team.
 */

const CONFIG = {
  SHEET_ID: '',          // leave empty when this script is opened from the sheet (Extensions → Apps Script)
  NOTIFY_EMAIL: '',      // e.g. 'sales@example.com, owner@example.com'; empty = no email alerts
  PROJECT_NAME: '',      // used in the email subject; empty = the sheet's name
  REPEAT_MINUTES: 10     // same mobile + same plot within this many minutes is saved once
};

const LEADS = 'Leads';
const ENQ = 'Enquiries';
const SUMMARY = 'Summary';
const LEAD_HEADS = ['Time', 'Name', 'Mobile', 'Best time', 'Plot', 'Plot status', 'Source (UTM)', 'Page', 'ID'];
const ENQ_HEADS = ['Time', 'Plot', 'Plot status', 'Type', 'Source', 'ID'];
const MOBILE = /^[6-9]\d{9}$/;
const BEST_TIMES = ['', 'Morning', 'Afternoon', 'Evening'];

function book_() {
  return CONFIG.SHEET_ID ? SpreadsheetApp.openById(CONFIG.SHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
}

function sheet_(name, heads) {
  const ss = book_();
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (heads && sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, heads.length).setValues([heads]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

/** Text that a spreadsheet would read as a formula is stored as plain text. */
function safe_(v, max) {
  let s = String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max || 200);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

function reply_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function source_(d) {
  const parts = [d.utm_source, d.utm_medium, d.utm_campaign].map(x => safe_(x, 60)).filter(Boolean);
  return parts.length ? parts.join(' / ') : '(direct)';
}

/** True if this id is already in the ID column of the sheet (covers retries older than the cache). */
function idSaved_(sh, col, id) {
  const last = sh.getLastRow();
  if (last < 2) return false;
  return !!sh.getRange(2, col, last - 1, 1).createTextFinder(id).matchEntireCell(true).findNext();
}

function doPost(e) {
  let d;
  try {
    d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return reply_({ ok: false, error: 'bad json' });
  }
  const type = d.type === 'lead' ? 'lead' : d.type === 'skip' ? 'skip' : '';
  const id = safe_(d.id, 64).replace(/[^\w-]/g, '');
  if (!type || !id) return reply_({ ok: false, error: 'bad request' });

  const plot = safe_(d.plot, 10).replace(/[^\w-]/g, '');
  const status = safe_(d.status, 20);
  let name = '', mobile = '', best = '';
  if (type === 'lead') {
    name = safe_(d.name, 60);
    mobile = String(d.mobile || '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
    best = BEST_TIMES.indexOf(d.bestTime) > 0 ? d.bestTime : '';
    if (name.length < 2 || !MOBILE.test(mobile)) return reply_({ ok: false, error: 'invalid name or mobile' });
  }

  const src = source_(d);
  const cache = CacheService.getScriptCache();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return reply_({ ok: false, error: 'busy' });
  try {
    if (cache.get('id:' + id)) return reply_({ ok: true, duplicate: true });
    const repeatKey = type === 'lead' ? 'mp:' + mobile + ':' + plot : '';
    if (repeatKey && cache.get(repeatKey)) {
      cache.put('id:' + id, '1', 21600);
      return reply_({ ok: true, duplicate: true });
    }

    const now = new Date();
    const enq = sheet_(ENQ, ENQ_HEADS);
    if (idSaved_(enq, ENQ_HEADS.length, id)) {
      cache.put('id:' + id, '1', 21600);
      return reply_({ ok: true, duplicate: true });
    }
    enq.appendRow([now, plot, status, type === 'lead' ? 'Lead' : 'Skip', src, id]);

    if (type === 'lead') {
      const page = /^https?:\/\//.test(d.page || '') ? safe_(d.page, 300) : '';
      sheet_(LEADS, LEAD_HEADS).appendRow([now, name, "'" + mobile, best, plot, status, src, page, id]);
      cache.put(repeatKey, '1', Math.max(60, CONFIG.REPEAT_MINUTES * 60));
    }
    cache.put('id:' + id, '1', 21600);
  } finally {
    lock.releaseLock();
  }

  if (type === 'lead') notify_({ name: name.replace(/^'/, ''), mobile, best, plot, status, src, page: d.page, retry: !!d.retry, sent: d.timestamp });
  return reply_({ ok: true });
}

function notify_(x) {
  if (!CONFIG.NOTIFY_EMAIL) return;
  const project = CONFIG.PROJECT_NAME || book_().getName();
  const subject = project + ' – new enquiry' + (x.plot ? ' for plot ' + x.plot : '') + ': ' + x.name;
  const lines = [
    'Name: ' + x.name,
    'Mobile: +91 ' + x.mobile + '   (WhatsApp: https://wa.me/91' + x.mobile + ')',
    'Best time to call: ' + (x.best || 'any'),
    'Plot: ' + (x.plot || '–') + (x.status ? ' (' + x.status + ')' : ''),
    'Source: ' + x.src,
    ...(x.retry ? ['Note: sent late from the visitor\'s phone (the first try failed); tapped at ' + x.sent] : []),
    '',
    'All leads: ' + book_().getUrl()
  ];
  try {
    MailApp.sendEmail({ to: CONFIG.NOTIFY_EMAIL, subject: subject, body: lines.join('\n') });
  } catch (err) {
    console.error('email failed: ' + err);   // daily quota or bad address; the row is saved anyway
  }
}

/** A simple GET so you can open the /exec URL in a browser and see that it is live. */
function doGet() {
  return reply_({ ok: true, service: 'site-map enquiries' });
}

/** Run once from the editor: makes the tabs and the Summary formulas. Safe to run again. */
function setup() {
  const leads = sheet_(LEADS, LEAD_HEADS);
  const enq = sheet_(ENQ, ENQ_HEADS);
  leads.getRange('A:A').setNumberFormat('dd-mmm-yyyy hh:mm');
  enq.getRange('A:A').setNumberFormat('dd-mmm-yyyy hh:mm');
  leads.getRange('C:C').setNumberFormat('@');
  leads.hideColumns(LEAD_HEADS.length);
  enq.hideColumns(ENQ_HEADS.length);
  [[1, 150], [2, 160], [3, 110], [7, 200], [8, 260]].forEach(([c, w]) => leads.setColumnWidth(c, w));

  const s = sheet_(SUMMARY);
  s.clear();
  const ss = book_();
  ss.setActiveSheet(s);
  ss.moveActiveSheet(1);

  s.getRange('A1').setValue('Site map enquiries – summary').setFontWeight('bold').setFontSize(14);
  s.getRange('A2').setValue('Updates by itself. Do not type in this tab.').setFontColor('#777');
  const totals = [
    ['Leads (name + mobile)', '=COUNTA(Leads!A2:A)'],
    ['Leads today', '=COUNTIFS(Leads!A2:A,">="&TODAY())'],
    ['Leads last 7 days', '=COUNTIFS(Leads!A2:A,">="&TODAY()-6)'],
    ['WhatsApp taps (all)', '=COUNTA(Enquiries!A2:A)'],
    ['Skipped the form', '=COUNTIF(Enquiries!D2:D,"Skip")'],
    ['Form fill rate', '=IFERROR(COUNTIF(Enquiries!D2:D,"Lead")/COUNTA(Enquiries!A2:A),0)']
  ];
  s.getRange(4, 1, totals.length, 2).setValues(totals);
  s.getRange(4 + totals.length - 1, 2).setNumberFormat('0%');
  s.getRange(4, 1, totals.length, 1).setFontWeight('bold');

  s.getRange('D4').setValue('Most asked-about plots').setFontWeight('bold');
  s.getRange('D5').setFormula('=IFERROR(QUERY(Enquiries!A2:D,"select B, count(A) where B is not null group by B order by count(A) desc limit 25 label B \'Plot\', count(A) \'Taps\'",0),"No enquiries yet")');

  s.getRange('G4').setValue('By source (UTM)').setFontWeight('bold');
  s.getRange('G5').setFormula('=IFERROR(QUERY(Enquiries!A2:E,"select E, count(A) where A is not null group by E order by count(A) desc label E \'Source\', count(A) \'Taps\'",0),"No enquiries yet")');

  s.getRange('J4').setValue('Last 30 days').setFontWeight('bold');
  s.getRange('J5').setFormula('=IFERROR(QUERY({ARRAYFORMULA(IF(Enquiries!A2:A="",,INT(Enquiries!A2:A))),Enquiries!D2:D},"select Col1, count(Col2) where Col1 is not null group by Col1 order by Col1 desc limit 30 label Col1 \'Day\', count(Col2) \'Taps\'",0),"No enquiries yet")');
  s.getRange('J6:J40').setNumberFormat('dd-mmm-yyyy');

  s.setColumnWidth(1, 190);
  s.setColumnWidths(4, 2, 90);
  s.setColumnWidth(7, 220);
  s.setColumnWidth(10, 120);
}
