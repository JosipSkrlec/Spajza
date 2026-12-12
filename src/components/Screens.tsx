import { useState } from 'react';
import { extractSpreadsheetId } from '../config';
import { createInventory } from '../inventory';
import { openSharedInventory } from '../picker';

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function MissingConfig() {
  return (
    <div className="center-screen">
      <div className="panel">
        <div className="logo">⚙️</div>
        <h1>Nedostaje Google Client ID</h1>
        <p>
          Aplikacija je buildana bez varijable <code>VITE_GOOGLE_CLIENT_ID</code>. Lokalno je upiši u datoteku{' '}
          <code>.env.local</code>, a za GitHub Pages dodaj je kao repository variable (vidi README).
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
        <div className="logo">🥕</div>
        <h1>Spajza</h1>
        {invited ? (
          <p>
            <b>Pozvan/a si u zajedničku Spajzu.</b> Prijavi se Google računom na koji je poslana pozivnica.
          </p>
        ) : (
          <p className="muted">Prati što imaš doma i do kad vrijedi. Podaci se spremaju na tvoj Google Drive.</p>
        )}
        <button className="btn primary big" onClick={onSignIn} disabled={!ready}>
          {ready ? 'Prijavi se Google računom' : 'Učitavam…'}
        </button>
        {error && <div className="banner error">{error}</div>}
        <a className="muted small" href="./privatnost.html">
          Privatnost: podaci ostaju na tvom Google Driveu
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

/** Ekran nakon otvaranja linka pozivnice. */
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
        <h1>Pozivnica u Spajzu</h1>
        {email && <p className="muted small">Prijavljen/a kao {email}</p>}
        <p>
          Klikni ispod. Ako se otvori Googleov prozor, u njemu odaberi <b>Spajza</b> i klikni <b>Select</b>. To je
          potrebno samo jednom.
        </p>
        <button className="btn primary big" onClick={join} disabled={busy}>
          {busy ? 'Spajam…' : 'Pridruži se'}
        </button>
        {error && <div className="banner error">{error}</div>}
        <button className="btn ghost" onClick={onCancel} disabled={busy}>
          {hasOwnInventory ? 'Ne, ostani na mojoj Spajzi' : 'Odustani'}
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
      if (!id) throw new Error('To ne izgleda kao link pozivnice. Zalijepi cijeli link koji si dobio/la.');
      return openSharedInventory(id, email);
    });

  const pick = () => run('pick', () => openSharedInventory(undefined, email));

  return (
    <div className="center-screen">
      <div className="panel">
        <div className="logo">🥕</div>
        <h1>Dobrodošli!</h1>
        {email && <p className="muted small">Prijavljen/a kao {email}</p>}

        <h3>Nova Spajza</h3>
        <p className="muted">
          Na tvom Google Driveu napravit ću folder <b>Spajza</b> s tablicom u koju se sprema sve, i slike.
        </p>
        <button className="btn primary big" onClick={create} disabled={busy !== null}>
          {busy === 'create' ? 'Kreiram…' : 'Napravi moju Spajzu'}
        </button>

        <div className="divider">ili</div>

        <h3>Pridruži se nečijoj Spajzi</h3>
        <p className="muted">Zalijepi link pozivnice koji si dobio/la.</p>
        <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://…?inventar=…" />
        <button className="btn big" onClick={join} disabled={busy !== null || !link.trim()}>
          {busy === 'join' ? 'Spajam…' : 'Pridruži se'}
        </button>
        <button className="btn ghost" onClick={pick} disabled={busy !== null}>
          {busy === 'pick' ? 'Otvaram…' : 'Nemam link, odaberi s Google Drivea'}
        </button>

        {error && <div className="banner error">{error}</div>}

        <button className="btn ghost" onClick={onSignOut} disabled={busy !== null}>
          Odjavi se
        </button>
      </div>
    </div>
  );
}
