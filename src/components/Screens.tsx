import { useState } from 'react';
import { extractSpreadsheetId } from '../config';
import { APP_NAME, DRIVE_NAME, createInventory } from '../inventory';
import { openSharedInventory } from '../picker';
import { LANG_SWITCH_ENABLED, LANGS, setLang, useT, getLang } from '../i18n';

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** App icon: a cardboard box labelled "Špajza" (source: design/icon.svg). */
export const LOGO_URL = `${import.meta.env.BASE_URL}icon-192.png`;
const LOGO_URL_LARGE = `${import.meta.env.BASE_URL}icon-512.png`;

/** English / Croatian toggle (renders nothing while LANG_SWITCH_ENABLED is false). */
export function LangSwitch() {
  const t = useT();
  const current = getLang();
  if (!LANG_SWITCH_ENABLED) return null;
  return (
    <div className="lang-switch" role="group" aria-label={t.language}>
      {LANGS.map((l) => (
        <button
          key={l.key}
          type="button"
          className={`chip ${current === l.key ? 'active' : ''}`}
          aria-pressed={current === l.key}
          onClick={() => setLang(l.key)}
        >
          {l.label}
        </button>
      ))}
    </div>
  );
}

/** Developer-facing screen (the build is missing its config), so it is English only. */
export function MissingConfig() {
  return (
    <div className="center-screen">
      <div className="panel">
        <div className="logo">⚙️</div>
        <h1>Google Client ID is missing</h1>
        <p>
          The app was built without the <code>VITE_GOOGLE_CLIENT_ID</code> variable. For local development put it in{' '}
          <code>.env.local</code>; for GitHub Pages add it as a repository variable (see README).
        </p>
      </div>
    </div>
  );
}

interface LoginProps {
  ready: boolean;
  error: string | null;
  invited: boolean;
  onSignIn: () => void;
}

export function LoginScreen({ ready, error, invited, onSignIn }: LoginProps) {
  const t = useT();
  return (
    <div className="center-screen">
      <div className="panel">
        <img className="logo-img big" src={LOGO_URL_LARGE} alt={APP_NAME} />
        {invited ? (
          <p>
            <b>{t.invitedTitle}</b> {t.invitedBody}
          </p>
        ) : (
          <p className="muted">{t.tagline}</p>
        )}
        <button className="btn primary big" onClick={onSignIn} disabled={!ready}>
          {ready ? t.signInWithGoogle : t.loading}
        </button>
        {error && <div className="banner error">{error}</div>}
        <a className="muted small" href="./privacy.html">
          {t.privacyLink}
        </a>
        <LangSwitch />
      </div>
    </div>
  );
}

interface JoinProps {
  spreadsheetId: string;
  email?: string;
  hasOwnInventory: boolean;
  onJoined: (spreadsheetId: string) => void;
  onCancel: () => void;
}

/** Screen shown after opening an invite link. */
export function JoinScreen({ spreadsheetId, email, hasOwnInventory, onJoined, onCancel }: JoinProps) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function join() {
    setBusy(true);
    setError(null);
    try {
      onJoined(await openSharedInventory(spreadsheetId, email));
    } catch (e) {
      setError(errText(e));
      setBusy(false);
    }
  }

  return (
    <div className="center-screen">
      <div className="panel">
        <div className="logo">🤝</div>
        <h1>{t.joinTitle}</h1>
        {email && <p className="muted small">{t.signedInAs(email)}</p>}
        <p>{t.joinBody(DRIVE_NAME)}</p>
        <button className="btn primary big" onClick={join} disabled={busy}>
          {busy ? t.joining : t.join}
        </button>
        {error && <div className="banner error">{error}</div>}
        <button className="btn ghost" onClick={onCancel} disabled={busy}>
          {hasOwnInventory ? t.stayOnMine : t.cancel}
        </button>
        <LangSwitch />
      </div>
    </div>
  );
}

interface SetupProps {
  email?: string;
  onConnected: (spreadsheetId: string) => void;
  onSignOut: () => void;
}

export function SetupScreen({ email, onConnected, onSignOut }: SetupProps) {
  const t = useT();
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState<'create' | 'join' | 'pick' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(kind: 'create' | 'join' | 'pick', fn: () => Promise<string>) {
    setBusy(kind);
    setError(null);
    try {
      onConnected(await fn());
    } catch (e) {
      setError(errText(e));
      setBusy(null);
    }
  }

  const create = () => run('create', createInventory);

  const join = () =>
    run('join', async () => {
      const id = extractSpreadsheetId(link);
      if (!id) throw new Error(t.badInviteLink);
      return openSharedInventory(id, email);
    });

  const pick = () => run('pick', () => openSharedInventory(undefined, email));

  return (
    <div className="center-screen">
      <div className="panel">
        <img className="logo-img" src={LOGO_URL} alt="" />
        <h1>{t.welcome}</h1>
        {email && <p className="muted small">{t.signedInAs(email)}</p>}

        <h3>{t.newPantry}</h3>
        <p className="muted">{t.newPantryBody(DRIVE_NAME)}</p>
        <button className="btn primary big" onClick={create} disabled={busy !== null}>
          {busy === 'create' ? t.creating : t.createMine}
        </button>

        <div className="divider">{t.or}</div>

        <h3>{t.joinSomeone}</h3>
        <p className="muted">{t.pasteInvite}</p>
        <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://…?join=…" />
        <button className="btn big" onClick={join} disabled={busy !== null || !link.trim()}>
          {busy === 'join' ? t.joining : t.join}
        </button>
        <button className="btn ghost" onClick={pick} disabled={busy !== null}>
          {busy === 'pick' ? t.opening : t.noLink}
        </button>

        {error && <div className="banner error">{error}</div>}

        <button className="btn ghost" onClick={onSignOut} disabled={busy !== null}>
          {t.signOut}
        </button>
        <LangSwitch />
      </div>
    </div>
  );
}
