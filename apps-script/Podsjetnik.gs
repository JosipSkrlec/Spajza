/**
 * Dnevni podsjetnik mailom za Spajzu.
 *
 * Kako postaviti (jednom):
 *  1. Otvori tablicu "Spajza" u Google Sheets.
 *  2. Izbornik Extensions (Proširenja) → Apps Script.
 *  3. Obriši sve što piše i zalijepi cijeli ovaj file. Upiši svoje adrese u PRIMATELJI. Spremi (Ctrl+S).
 *  4. Gore u alatnoj traci odaberi funkciju "postaviDnevniPodsjetnik" i klikni Run. Dozvoli pristup.
 *  5. (Test) Odaberi "posaljiPodsjetnik" i klikni Run, pa provjeri mail.
 *
 * Mail stiže svako jutro oko 8 h, samo ako nešto ističe ili je isteklo.
 * Vremenska zona: Project Settings (zupčanik lijevo) → Time zone → (GMT+01:00) Central European Time - Zagreb.
 */

const PRIMATELJI = 'ti@gmail.com, cura@gmail.com';
const LINK_NA_APP = 'https://josipskrlec.github.io/Spajza/';
const SAT_SLANJA = 8;

const KATEGORIJE = { hladnjak: 'Hladnjak', zamrzivac: 'Zamrzivač', smocnica: 'Smočnica', ostalo: 'Ostalo' };

function posaljiPodsjetnik() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const upozorenjeDana = procitajPostavku_(ss, 'upozorenjeDana', 3);
  const sheet = ss.getSheetByName('Namirnice');
  if (!sheet) throw new Error('Nema lista "Namirnice".');

  const redovi = sheet.getDataRange().getValues().slice(1);
  const danas = new Date();
  danas.setHours(0, 0, 0, 0);

  const isteklo = [];
  const uskoro = [];
  redovi.forEach(function (r) {
    const naziv = String(r[1] || '').trim();
    const rok = parsirajDatum_(r[4]);
    if (!naziv || !rok) return;
    const dana = Math.round((rok.getTime() - danas.getTime()) / 86400000);
    const zapis = {
      naziv: naziv,
      dana: dana,
      kategorija: KATEGORIJE[String(r[2])] || 'Ostalo',
      kolicina: String(r[3] || ''),
      rok: Utilities.formatDate(rok, Session.getScriptTimeZone(), 'd.M.yyyy.'),
    };
    if (dana < 0) isteklo.push(zapis);
    else if (dana <= upozorenjeDana) uskoro.push(zapis);
  });

  if (!isteklo.length && !uskoro.length) return;

  const sortiraj = function (a, b) { return a.dana - b.dana; };
  isteklo.sort(sortiraj);
  uskoro.sort(sortiraj);

  const red = function (z) {
    const kada = z.dana < 0 ? 'isteklo prije ' + -z.dana + ' d.' : z.dana === 0 ? 'ističe DANAS' : z.dana === 1 ? 'ističe sutra' : 'za ' + z.dana + ' dana';
    return '<li><b>' + esc_(z.naziv) + '</b>' + (z.kolicina ? ' (' + esc_(z.kolicina) + ')' : '') +
      ' – ' + kada + ' <span style="color:#888">· ' + z.rok + ' · ' + z.kategorija + '</span></li>';
  };

  let html = '';
  if (uskoro.length) html += '<h3 style="color:#c05621">⚠️ Uskoro ističe</h3><ul>' + uskoro.map(red).join('') + '</ul>';
  if (isteklo.length) html += '<h3 style="color:#c53030">⛔ Isteklo</h3><ul>' + isteklo.map(red).join('') + '</ul>';
  if (LINK_NA_APP) html += '<p><a href="' + LINK_NA_APP + '">Otvori Spajzu</a></p>';

  const naslov = 'Spajza: ' + (uskoro.length ? uskoro.length + ' uskoro ističe' : '') +
    (uskoro.length && isteklo.length ? ', ' : '') + (isteklo.length ? isteklo.length + ' isteklo' : '');

  MailApp.sendEmail({ to: PRIMATELJI, subject: naslov, htmlBody: html });
}

function postaviDnevniPodsjetnik() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'posaljiPodsjetnik') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('posaljiPodsjetnik').timeBased().everyDays(1).atHour(SAT_SLANJA).create();
}

function procitajPostavku_(ss, kljuc, zadano) {
  const sheet = ss.getSheetByName('Postavke');
  if (!sheet) return zadano;
  const r = sheet.getDataRange().getValues().find(function (x) { return String(x[0]).trim() === kljuc; });
  const n = r ? parseInt(r[1], 10) : NaN;
  return isNaN(n) ? zadano : n;
}

function parsirajDatum_(v) {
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
