import { useState } from 'react';
import { extractSpreadsheetId } from '../config';
import { APP_NAME, createInventory } from '../inventory';
import { openSharedInventory } from '../picker';

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** App icon: a cardboard box labelled "Špajza" (source: design/icon.svg). */
export const LOGO_URL = `${import.meta.env.BASE_URL}icon-192.png`;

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
  return (
    <div className="center-screen">
      <div className="panel">
        <img className="logo-img" src={LOGO_URL} alt="" />
        <h1>{APP_NAME}</h1>
        {invited ? (
          <p>
            <b>You have been invited to a shared pantry.</b> Sign in with the Google account the invite was sent to.
          </p>
        ) : (
          <p className="muted">Keep track of the groceries you have at home and when they expire. Your data stays on your own Google Drive.</p>
        )}
        <button className="btn primary big" onClick={onSignIn} disabled={!ready}>
          {ready ? 'Sign in with Google' : 'Loading…'}
        </button>
        {error && <div className="banner error">{error}</div>}
        <a className="muted small" href="./privacy.html">
          Privacy: your data stays on your Google Drive
        </a>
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
        <h1>Pantry invite</h1>
        {email && <p className="muted small">Signed in as {email}</p>}
        <p>
          Click below. If a Google window opens, select <b>{APP_NAME}</b> and click <b>Select</b>. You only need to do this
          once.
        </p>
        <button className="btn primary big" onClick={join} disabled={busy}>
          {busy ? 'Joining…' : 'Join'}
        </button>
        {error && <div className="banner error">{error}</div>}
        <button className="btn ghost" onClick={onCancel} disabled={busy}>
          {hasOwnInventory ? 'No, stay on my pantry' : 'Cancel'}
        </button>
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
      if (!id) throw new Error('That does not look like an invite link. Paste the whole link you received.');
      return openSharedInventory(id, email);
    });

  const pick = () => run('pick', () => openSharedInventory(undefined, email));

  return (
    <div className="center-screen">
      <div className="panel">
        <img className="logo-img" src={LOGO_URL} alt="" />
        <h1>Welcome!</h1>
        {email && <p className="muted small">Signed in as {email}</p>}

        <h3>New pantry</h3>
        <p className="muted">
          I will create a <b>{APP_NAME}</b> folder on your Google Drive with a spreadsheet that stores everything,
          including photos.
        </p>
        <button className="btn primary big" onClick={create} disabled={busy !== null}>
          {busy === 'create' ? 'Creating…' : 'Create my pantry'}
        </button>

        <div className="divider">or</div>

        <h3>Join someone's pantry</h3>
        <p className="muted">Paste the invite link you received.</p>
        <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://…?join=…" />
        <button className="btn big" onClick={join} disabled={busy !== null || !link.trim()}>
          {busy === 'join' ? 'Joining…' : 'Join'}
        </button>
        <button className="btn ghost" onClick={pick} disabled={busy !== null}>
          {busy === 'pick' ? 'Opening…' : 'No link? Select it from Google Drive'}
        </button>

        {error && <div className="banner error">{error}</div>}

        <button className="btn ghost" onClick={onSignOut} disabled={busy !== null}>
          Sign out
        </button>
      </div>
    </div>
  );
}
