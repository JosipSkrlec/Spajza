import { useState, type ReactNode } from 'react';
import { inviteLink } from '../config';
import { APP_NAME, saveSetting, shareWith, type Settings } from '../inventory';
import { LANG_SWITCH_ENABLED, useT } from '../i18n';
import { Modal } from './Modal';
import { LangSwitch } from './Screens';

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

/** `section` says where the message is shown: inside the section it belongs to. */
type Msg = { kind: 'ok' | 'error'; text: string; section: 'invite' | 'warn' };

/** A collapsible settings section (closed by default). */
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="settings-section">
      <summary>{title}</summary>
      <div className="settings-section-body">{children}</div>
    </details>
  );
}

export function SettingsPanel(p: Props) {
  const t = useT();
  const [warnDays, setWarnDays] = useState(String(p.settings?.warnDays ?? 3));
  const [shareEmail, setShareEmail] = useState('');
  const [invited, setInvited] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<Msg | null>(null);
  const link = inviteLink(p.spreadsheetId);

  async function run(key: string, section: Msg['section'], fn: () => Promise<string>) {
    setBusy(key);
    setMsg(null);
    try {
      setMsg({ kind: 'ok', text: await fn(), section });
    } catch (e) {
      setMsg({ kind: 'error', text: e instanceof Error ? e.message : String(e), section });
    } finally {
      setBusy(null);
    }
  }

  const saveWarn = () =>
    run('warn', 'warn', async () => {
      const n = parseInt(warnDays, 10);
      if (!Number.isFinite(n) || n < 0 || n > 60) throw new Error(t.warnRange);
      await saveSetting(p.spreadsheetId, 'warnDays', String(n));
      if (p.settings) p.onSettingsChanged({ ...p.settings, warnDays: n });
      return t.warnSaved(n);
    });

  const invite = () =>
    run('share', 'invite', async () => {
      const email = shareEmail.trim();
      if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error(t.invalidEmail);
      await shareWith(p.settings, p.spreadsheetId, email);
      setInvited(email);
      setShareEmail('');
      return t.shared(email);
    });

  async function sendLink() {
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    if (nav.share) {
      try {
        await nav.share({
          title: APP_NAME,
          text: t.shareText(APP_NAME),
          url: link,
        });
        return;
      } catch {
        /* user cancelled or share is not supported, so copy instead */
      }
    }
    try {
      await navigator.clipboard.writeText(link);
      setMsg({ kind: 'ok', text: t.linkCopied, section: 'invite' });
    } catch {
      setMsg({ kind: 'error', text: t.copyFailed, section: 'invite' });
    }
  }

  const message = (section: Msg['section']) =>
    msg && msg.section === section && <div className={`banner ${msg.kind}`}>{msg.text}</div>;

  return (
    <Modal title={t.settings} onClose={p.onClose} locked={busy !== null}>
      <div className="form">
        {p.email && <p className="muted small">{t.signedInAs(p.email)}</p>}
        {!p.signedIn && (
          <div className="banner warn">
            {t.signInToChange}
            <button className="btn small" onClick={p.onSignIn}>
              {t.signIn}
            </button>
          </div>
        )}

        <div className="settings-sections">
          <Section title={t.inviteTitle}>
            <label className="field">
              <span>{t.inviteStep1}</span>
              <div className="row">
                <input
                  type="email"
                  value={shareEmail}
                  onChange={(e) => setShareEmail(e.target.value)}
                  placeholder="partner@gmail.com"
                  autoComplete="email"
                />
                <button className="btn primary" onClick={invite} disabled={!p.signedIn || busy !== null}>
                  {busy === 'share' ? '…' : t.invite}
                </button>
              </div>
            </label>
            <div className="field">
              <span>{t.inviteStep2(invited ?? '')}</span>
              <div className="row">
                <input readOnly value={link} onFocus={(e) => e.target.select()} />
                <button className={`btn ${invited ? 'primary' : ''}`} onClick={sendLink}>
                  {t.send}
                </button>
              </div>
            </div>
            {message('invite')}
            <p className="muted small">{t.shareNote}</p>
          </Section>

          <Section title={t.warnTitle}>
            <label className="field">
              <span>{t.warnLabel}</span>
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
                  {busy === 'warn' ? '…' : t.save}
                </button>
              </div>
            </label>
            {message('warn')}
          </Section>

          {LANG_SWITCH_ENABLED && (
            <Section title={t.languageTitle}>
              <LangSwitch />
            </Section>
          )}

          <Section title={t.dataTitle}>
            <div className="link-list">
              <a href={`https://docs.google.com/spreadsheets/d/${p.spreadsheetId}`} target="_blank" rel="noreferrer">
                {t.openSheet}
              </a>
              {p.settings?.rootFolderId && (
                <a
                  href={`https://drive.google.com/drive/folders/${p.settings.rootFolderId}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  {t.openFolder}
                </a>
              )}
            </div>
          </Section>
        </div>

        <section className="form-actions">
          <button
            className="btn ghost"
            onClick={() => {
              if (confirm(t.confirmDisconnect)) p.onDisconnect();
            }}
          >
            {t.disconnect}
          </button>
          <button className="btn danger" onClick={p.onSignOut}>
            {t.signOut}
          </button>
        </section>
      </div>
    </Modal>
  );
}
