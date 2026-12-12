import { useState } from 'react';
import { inviteLink } from '../config';
import { APP_NAME, saveSetting, shareWith, type Settings } from '../inventory';
import { plural } from '../dates';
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
      if (!Number.isFinite(n) || n < 0 || n > 60) throw new Error('Enter a number of days between 0 and 60.');
      await saveSetting(p.spreadsheetId, 'warnDays', String(n));
      if (p.settings) p.onSettingsChanged({ ...p.settings, warnDays: n });
      return `Saved: you will be warned ${plural(n, 'day')} before expiry.`;
    });

  const invite = () =>
    run('share', async () => {
      const email = shareEmail.trim();
      if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Enter a valid email address (their Google account).');
      await shareWith(p.settings, p.spreadsheetId, email);
      setInvited(email);
      setShareEmail('');
      return `${email} now has access. Now send them the link below.`;
    });

  async function sendLink() {
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    if (nav.share) {
      try {
        await nav.share({
          title: APP_NAME,
          text: `Join our ${APP_NAME} pantry! Open the link and sign in with your Google account:`,
          url: link,
        });
        return;
      } catch {
        /* user cancelled or share is not supported, so copy instead */
      }
    }
    try {
      await navigator.clipboard.writeText(link);
      setMsg({ kind: 'ok', text: 'Link copied. Paste it into a message.' });
    } catch {
      setMsg({ kind: 'error', text: 'Copy failed. Select the link and copy it manually.' });
    }
  }

  return (
    <Modal title="Settings" onClose={p.onClose} locked={busy !== null}>
      <div className="form">
        {p.email && <p className="muted small">Signed in as {p.email}</p>}
        {!p.signedIn && (
          <div className="banner warn">
            Sign in to make changes.
            <button className="btn small" onClick={p.onSignIn}>
              Sign in
            </button>
          </div>
        )}
        {msg && <div className={`banner ${msg.kind === 'ok' ? 'ok' : 'error'}`}>{msg.text}</div>}

        <section>
          <h3>🤝 Invite someone to your pantry</h3>
          <label className="field">
            <span>1. Their Gmail address</span>
            <div className="row">
              <input
                type="email"
                value={shareEmail}
                onChange={(e) => setShareEmail(e.target.value)}
                placeholder="partner@gmail.com"
                autoComplete="email"
              />
              <button className="btn primary" onClick={invite} disabled={!p.signedIn || busy !== null}>
                {busy === 'share' ? '…' : 'Invite'}
              </button>
            </div>
          </label>
          <div className="field">
            <span>2. Send them the link{invited ? ` (${invited})` : ''} – they open it on their phone and sign in</span>
            <div className="row">
              <input readOnly value={link} onFocus={(e) => e.target.select()} />
              <button className={`btn ${invited ? 'primary' : ''}`} onClick={sendLink}>
                Send
              </button>
            </div>
          </div>
          <p className="muted small">
            You will both see and add to the same list. Everything is saved in the spreadsheet on the Drive of whoever
            created the pantry.
          </p>
        </section>

        <section>
          <h3>⚠️ Expiry warning</h3>
          <label className="field">
            <span>How many days before expiry to warn</span>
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
                {busy === 'warn' ? '…' : 'Save'}
              </button>
            </div>
          </label>
        </section>

        <section>
          <h3>📁 Data</h3>
          <div className="link-list">
            <a href={`https://docs.google.com/spreadsheets/d/${p.spreadsheetId}`} target="_blank" rel="noreferrer">
              📊 Open the spreadsheet in Google Sheets
            </a>
            {p.settings?.rootFolderId && (
              <a href={`https://drive.google.com/drive/folders/${p.settings.rootFolderId}`} target="_blank" rel="noreferrer">
                📁 Open the folder on Google Drive
              </a>
            )}
          </div>
        </section>

        <section className="form-actions">
          <button
            className="btn ghost"
            onClick={() => {
              if (confirm('Disconnect this device from the pantry? Your data stays on Google Drive.')) p.onDisconnect();
            }}
          >
            Disconnect pantry
          </button>
          <button className="btn danger" onClick={p.onSignOut}>
            Sign out
          </button>
        </section>
      </div>
    </Modal>
  );
}
