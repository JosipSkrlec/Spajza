import { useState } from 'react';
import { inviteLink } from '../config';
import { saveSetting, shareWith, type Settings } from '../inventory';
import { Modal } from './Modal';

interface Props {
  spreadsheetId: string;
  settings: Settings | null;
  email?: string;
  signedIn: boolean;
  onSignIn: () => void;
  onSettingsChanged: (s: Settings) => void;
  onDisconnect: () => void;
  onSignOut: () => void;
  onClose: () => void;
}

type Msg = { kind: 'ok' | 'error'; text: string };

export function SettingsPanel(p: Props) {
  const [warnDays, setWarnDays] = useState(String(p.settings?.warnDays ?? 3));
  const [shareEmail, setShareEmail] = useState('');
  const [invited, setInvited] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<Msg | null>(null);
  const link = inviteLink(p.spreadsheetId);

  async function run(key: string, fn: () => Promise<string>) {
    setBusy(key);
    setMsg(null);
    try {
      setMsg({ kind: 'ok', text: await fn() });
    } catch (e) {
      setMsg({ kind: 'error', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(null);
    }
  }

  const saveWarn = () =>
    run('warn', async () => {
      const n = parseInt(warnDays, 10);
      if (!Number.isFinite(n) || n < 0 || n > 60) throw new Error('Upiši broj dana između 0 i 60.');
      await saveSetting(p.spreadsheetId, 'upozorenjeDana', String(n));
      if (p.settings) p.onSettingsChanged({ ...p.settings, warnDays: n });
      return `Spremljeno: upozorenje ${n} dana prije isteka.`;
    });

  const invite = () =>
    run('share', async () => {
      const email = shareEmail.trim();
      if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Upiši ispravnu e-mail adresu (njegov/njen Google račun).');
      await shareWith(p.settings, p.spreadsheetId, email);
      setInvited(email);
      setShareEmail('');
      return `${email} sada ima pristup. Još mu/joj pošalji link ispod.`;
    });

  async function sendLink() {
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    if (nav.share) {
      try {
        await nav.share({
          title: 'Spajza',
          text: 'Pridruži se našoj Spajzi! Otvori link i prijavi se svojim Google računom:',
          url: link,
        });
        return;
      } catch {
        /* korisnik je odustao ili share nije podržan, pa kopiramo */
      }
    }
    try {
      await navigator.clipboard.writeText(link);
      setMsg({ kind: 'ok', text: 'Link je kopiran. Zalijepi ga u poruku.' });
    } catch {
      setMsg({ kind: 'error', text: 'Kopiranje nije uspjelo, označi link i kopiraj ga ručno.' });
    }
  }

  return (
    <Modal title="Postavke" onClose={p.onClose} locked={busy !== null}>
      <div className="form">
        {p.email && <p className="muted small">Prijavljen/a kao {p.email}</p>}
        {!p.signedIn && (
          <div className="banner warn">
            Za promjene se treba prijaviti.
            <button className="btn small" onClick={p.onSignIn}>
              Prijavi se
            </button>
          </div>
        )}
        {msg && <div className={`banner ${msg.kind === 'ok' ? 'ok' : 'error'}`}>{msg.text}</div>}

        <section>
          <h3>🤝 Pozovi nekoga u Spajzu</h3>
          <label className="field">
            <span>1. Njegov/njen Gmail</span>
            <div className="row">
              <input
                type="email"
                value={shareEmail}
                onChange={(e) => setShareEmail(e.target.value)}
                placeholder="cura@gmail.com"
                autoComplete="email"
              />
              <button className="btn primary" onClick={invite} disabled={!p.signedIn || busy !== null}>
                {busy === 'share' ? '…' : 'Pozovi'}
              </button>
            </div>
          </label>
          <div className="field">
            <span>2. Pošalji link{invited ? ` (${invited})` : ''} – otvori ga na svom mobitelu i prijavi se</span>
            <div className="row">
              <input readOnly value={link} onFocus={(e) => e.target.select()} />
              <button className={`btn ${invited ? 'primary' : ''}`} onClick={sendLink}>
                Pošalji
              </button>
            </div>
          </div>
          <p className="muted small">
            Oboje tada vidite i dodajete u isti popis, a sve se sprema u tablicu na Driveu onoga tko je Spajzu napravio.
          </p>
        </section>

        <section>
          <h3>⚠️ Upozorenje</h3>
          <label className="field">
            <span>Koliko dana prije isteka upozoriti</span>
            <div className="row">
              <input
                type="number"
                min={0}
                max={60}
                inputMode="numeric"
                value={warnDays}
                onChange={(e) => setWarnDays(e.target.value)}
              />
              <button className="btn" onClick={saveWarn} disabled={!p.signedIn || busy !== null}>
                {busy === 'warn' ? '…' : 'Spremi'}
              </button>
            </div>
          </label>
        </section>

        <section>
          <h3>📁 Podaci</h3>
          <div className="link-list">
            <a href={`https://docs.google.com/spreadsheets/d/${p.spreadsheetId}`} target="_blank" rel="noreferrer">
              📊 Otvori tablicu u Google Sheets
            </a>
            {p.settings?.rootFolderId && (
              <a href={`https://drive.google.com/drive/folders/${p.settings.rootFolderId}`} target="_blank" rel="noreferrer">
                📁 Otvori folder na Google Driveu
              </a>
            )}
          </div>
        </section>

        <section className="form-actions">
          <button
            className="btn ghost"
            onClick={() => {
              if (confirm('Odspojiti ovaj uređaj od Spajze? Podaci ostaju na Google Driveu.')) p.onDisconnect();
            }}
          >
            Odspoji Spajzu
          </button>
          <button className="btn danger" onClick={p.onSignOut}>
            Odjavi se
          </button>
        </section>
      </div>
    </Modal>
  );
}
