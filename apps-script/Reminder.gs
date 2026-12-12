/**
 * Daily email reminder for Spajza.
 *
 * Setup (once):
 *  1. Open the "Spajza" spreadsheet in Google Sheets.
 *  2. Menu Extensions → Apps Script.
 *  3. Delete everything there and paste this whole file. Put your addresses in RECIPIENTS. Save (Ctrl+S).
 *  4. In the toolbar, select the "setUpDailyReminder" function and click Run. Allow access.
 *  5. (Test) Select "sendReminder" and click Run, then check your email.
 *
 * The email arrives every morning around 8 AM, only if something is expiring or has expired.
 * Time zone: Project Settings (gear icon on the left) → Time zone → your time zone.
 */

const RECIPIENTS = 'you@gmail.com, partner@gmail.com';
const APP_LINK = 'https://josipskrlec.github.io/Spajza/';
const SEND_HOUR = 8;

const CATEGORIES = { fridge: 'Fridge', freezer: 'Freezer', pantry: 'Pantry', other: 'Other' };

function sendReminder() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const warnDays = readSetting_(ss, 'warnDays', 3);
  const categories = readCategories_(ss);
  const sheet = ss.getSheetByName('Items');
  if (!sheet) throw new Error('The "Items" sheet is missing.');

  const rows = sheet.getDataRange().getValues().slice(1);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const expired = [];
  const soon = [];
  rows.forEach(function (r) {
    const name = String(r[1] || '').trim();
    const expiry = parseDate_(r[4]);
    if (!name || !expiry) return;
    const days = Math.round((expiry.getTime() - today.getTime()) / 86400000);
    const entry = {
      name: name,
      days: days,
      category: categories[String(r[2])] || 'Other',
      quantity: String(r[3] || ''),
      expiry: Utilities.formatDate(expiry, Session.getScriptTimeZone(), 'd MMM yyyy'),
    };
    if (days < 0) expired.push(entry);
    else if (days <= warnDays) soon.push(entry);
  });

  if (!expired.length && !soon.length) return;

  const byDays = function (a, b) { return a.days - b.days; };
  expired.sort(byDays);
  soon.sort(byDays);

  const line = function (e) {
    const when = e.days < 0 ? 'expired ' + -e.days + ' d ago' : e.days === 0 ? 'expires TODAY' : e.days === 1 ? 'expires tomorrow' : 'in ' + e.days + ' days';
    return '<li><b>' + esc_(e.name) + '</b>' + (e.quantity ? ' (' + esc_(e.quantity) + ')' : '') +
      ' – ' + when + ' <span style="color:#888">· ' + e.expiry + ' · ' + e.category + '</span></li>';
  };

  let html = '';
  if (soon.length) html += '<h3 style="color:#c05621">⚠️ Expiring soon</h3><ul>' + soon.map(line).join('') + '</ul>';
  if (expired.length) html += '<h3 style="color:#c53030">⛔ Expired</h3><ul>' + expired.map(line).join('') + '</ul>';
  if (APP_LINK) html += '<p><a href="' + APP_LINK + '">Open Spajza</a></p>';

  const subject = 'Spajza: ' + (soon.length ? soon.length + ' expiring soon' : '') +
    (soon.length && expired.length ? ', ' : '') + (expired.length ? expired.length + ' expired' : '');

  MailApp.sendEmail({ to: RECIPIENTS, subject: subject, htmlBody: html });
}

function setUpDailyReminder() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'sendReminder') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('sendReminder').timeBased().everyDays(1).atHour(SEND_HOUR).create();
}

function readSettingRaw_(ss, key) {
  const sheet = ss.getSheetByName('Settings');
  if (!sheet) return '';
  const r = sheet.getDataRange().getValues().find(function (x) { return String(x[0]).trim() === key; });
  return r ? String(r[1]) : '';
}

function readSetting_(ss, key, fallback) {
  const n = parseInt(readSettingRaw_(ss, key), 10);
  return isNaN(n) ? fallback : n;
}

/** Built-in category names plus the custom categories added in the app (Settings → "categories", JSON). */
function readCategories_(ss) {
  const names = Object.assign({}, CATEGORIES);
  try {
    JSON.parse(readSettingRaw_(ss, 'categories') || '[]').forEach(function (c) {
      if (c && c.key && c.label) names[c.key] = c.label;
    });
  } catch (e) {
    /* ignore a malformed value */
  }
  return names;
}

function parseDate_(v) {
  if (v instanceof Date) return new Date(v.getFullYear(), v.getMonth(), v.getDate());
  const s = String(v || '').trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  m = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})\.?$/);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
  return null;
}

function esc_(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
