import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CLIENT_ID, clearPendingInvite, getPendingInvite, getSpreadsheetId, setSpreadsheetId } from './config';
import {
  AccessError,
  AuthError,
  currentUser,
  initAuth,
  isSignedIn,
  msUntilExpiry,
  onAuthChange,
  signIn,
  signOut,
} from './google';
import {
  CATEGORIES,
  addItem,
  deleteItem,
  listItems,
  loadSettings,
  newId,
  updateItem,
  type Category,
  type Item,
  type Settings,
} from './inventory';
import { daysUntil, expiryStatus, todayISO, type ExpiryStatus } from './dates';
import { deletePhoto, savePhoto, setPhotoSource } from './photos';
import { openSharedInventory } from './picker';
import { ItemCard, wholeQuantity } from './components/ItemCard';
import { ItemForm, type Draft } from './components/ItemForm';
import { SettingsPanel } from './components/SettingsPanel';
import { JoinScreen, LoginScreen, MissingConfig, SetupScreen } from './components/Screens';

interface Snapshot {
  items: Item[];
  settings: Settings;
  at: number;
}

type Filter = 'sve' | 'upozorenja' | Category;

const snapKey = (id: string) => `inv.cache.${id}`;

function loadSnapshot(id: string): Snapshot | null {
  try {
    const raw = localStorage.getItem(snapKey(id));
    return raw ? (JSON.parse(raw) as Snapshot) : null;
  } catch {
    return null;
  }
}

function saveSnapshot(id: string, s: Snapshot) {
  try {
    localStorage.setItem(snapKey(id), JSON.stringify(s));
  } catch {
    /* pun storage – nije kritično */
  }
}

const fold = (s: string) =>
  s.toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/\p{Diacritic}/gu, '');

const WARN_STATUSES: ExpiryStatus[] = ['expired', 'today', 'soon'];

export default function App() {
  if (!CLIENT_ID) return <MissingConfig />;
  return <Main />;
}

function Main() {
  const [signedIn, setSignedIn] = useState(isSignedIn);
  const [user, setUser] = useState(currentUser);
  const [authReady, setAuthReady] = useState(false);
  const [sheetId, setSheetId] = useState(getSpreadsheetId);
  const [snap, setSnap] = useState<Snapshot | null>(() => {
    const id = getSpreadsheetId();
    return id ? loadSnapshot(id) : null;
  });
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('sve');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Item | 'new' | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [invite, setInvite] = useState(() => {
    const inv = getPendingInvite();
    if (inv && inv === getSpreadsheetId()) {
      clearPendingInvite();
      return null;
    }
    return inv;
  });
  const [accessLost, setAccessLost] = useState(false);
  const lastRefresh = useRef(0);

  setPhotoSource(sheetId); // slike se čitaju iz iste tablice

  /* ---------- Prijava ---------- */

  useEffect(() => {
    initAuth()
      .then(() => setAuthReady(true))
      .catch((e: Error) => setError(e.message));
    return onAuthChange(() => {
      setSignedIn(isSignedIn());
      setUser(currentUser());
    });
  }, []);

  // Token vrijedi ~1 h; kad istekne, prebaci na "prijavi se" bez da se podaci sakriju.
  useEffect(() => {
    if (!signedIn) return;
    const t = window.setTimeout(() => setSignedIn(isSignedIn()), msUntilExpiry() + 500);
    return () => window.clearTimeout(t);
  }, [signedIn]);

  const doSignIn = useCallback(() => {
    setError(null);
    return signIn().catch((e: Error) => {
      setError(e.message);
      throw e;
    });
  }, []);

  /** Pokreni akciju; ako je prijava istekla, prvo otvori Google prijavu (mora biti unutar klika). */
  const requireAuth = useCallback(
    (action: () => void) => {
      if (isSignedIn()) action();
      else doSignIn().then(action, () => {});
    },
    [doSignIn],
  );

  /* ---------- Učitavanje ---------- */

  const handleError = useCallback((e: unknown) => {
    if (e instanceof AuthError) {
      setSignedIn(false);
      return;
    }
    if (e instanceof AccessError) {
      setAccessLost(true);
      setError('Nemaš pristup ovoj Spajzi (možda ti je vlasnik maknuo pristup).');
      return;
    }
    setError(e instanceof Error ? e.message : String(e));
  }, []);

  const refresh = useCallback(async () => {
    if (!sheetId || !isSignedIn()) return;
    lastRefresh.current = Date.now();
    setSyncing(true);
    try {
      const [settings, items] = await Promise.all([loadSettings(sheetId), listItems(sheetId)]);
      const s: Snapshot = { items, settings, at: Date.now() };
      saveSnapshot(sheetId, s);
      setSnap(s);
      setError(null);
      setAccessLost(false);
    } catch (e) {
      handleError(e);
    } finally {
      setSyncing(false);
    }
  }, [sheetId, handleError]);

  useEffect(() => {
    if (signedIn && sheetId) void refresh();
  }, [signedIn, sheetId, refresh]);

  // Kad se app vrati u fokus (npr. otvoriš ga u dućanu), povuci promjene koje je partner napravio.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      setSignedIn(isSignedIn());
      if (Date.now() - lastRefresh.current > 15_000) void refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refresh]);

  const applyItems = useCallback(
    (fn: (items: Item[]) => Item[]) => {
      setSnap((prev) => {
        if (!prev || !sheetId) return prev;
        const next = { ...prev, items: fn(prev.items) };
        saveSnapshot(sheetId, next);
        return next;
      });
    },
    [sheetId],
  );

  /* ---------- Akcije ---------- */

  async function handleSave(draft: Draft, photo: Blob | null, removePhoto: boolean) {
    if (!sheetId || !snap) throw new Error('Spajza još nije učitana.');
    const existing = editing && editing !== 'new' ? editing : null;
    const oldPhotoId = existing?.photoId ?? '';
    let photoId = oldPhotoId;
    if (photo) {
      photoId = `p${newId()}`;
      await savePhoto(sheetId, photoId, photo);
    } else if (removePhoto) {
      photoId = '';
    }

    if (existing) {
      const item: Item = { ...existing, ...draft, photoId };
      await updateItem(sheetId, item);
      applyItems((items) => items.map((i) => (i.id === item.id ? item : i)));
    } else {
      const item: Item = {
        id: newId(),
        ...draft,
        photoId,
        addedBy: user?.name || user?.email || '',
        addedAt: todayISO(),
      };
      await addItem(sheetId, item);
      applyItems((items) => [...items, item]);
    }
    if (oldPhotoId && oldPhotoId !== photoId) void deletePhoto(sheetId, oldPhotoId).catch(() => {});
    setEditing(null);
  }

  async function handleDelete(item: Item) {
    if (!sheetId) return;
    await deleteItem(sheetId, item);
    applyItems((items) => items.filter((i) => i.id !== item.id));
    setEditing(null);
  }

  function handleConsume(item: Item) {
    const n = wholeQuantity(item.quantity);
    const decrement = n !== null && n > 1;
    if (!decrement && !confirm(`"${item.name}" je potrošen/a? Maknut ću proizvod s popisa.`)) return;
    requireAuth(async () => {
      setBusyId(item.id);
      try {
        if (decrement) {
          const updated = { ...item, quantity: String(n - 1) };
          await updateItem(sheetId!, updated);
          applyItems((items) => items.map((i) => (i.id === item.id ? updated : i)));
        } else {
          await deleteItem(sheetId!, item);
          applyItems((items) => items.filter((i) => i.id !== item.id));
        }
      } catch (e) {
        handleError(e);
      } finally {
        setBusyId(null);
      }
    });
  }

  function connect(id: string) {
    clearPendingInvite();
    setInvite(null);
    setSpreadsheetId(id);
    setSheetId(id);
    setSnap(loadSnapshot(id));
    setError(null);
    setAccessLost(false);
  }

  function cancelInvite() {
    clearPendingInvite();
    setInvite(null);
  }

  /** Ponovno dobivanje pristupa (npr. nakon što je partner opozvao app): otvori Picker za istu tablicu. */
  function regainAccess() {
    if (!sheetId) return;
    requireAuth(() => {
      openSharedInventory(sheetId, user?.email).then(connect, (e: Error) => setError(e.message));
    });
  }

  function disconnect() {
    if (sheetId) localStorage.removeItem(snapKey(sheetId));
    setSpreadsheetId(null);
    setSheetId(getSpreadsheetId());
    setSnap(null);
    setShowSettings(false);
  }

  function handleSignOut() {
    signOut();
    if (sheetId) localStorage.removeItem(snapKey(sheetId));
    setSnap(null);
    setShowSettings(false);
  }

  /* ---------- Prikaz ---------- */

  const warnDays = snap?.settings.warnDays ?? 3;

  const rows = useMemo(() => {
    const list = (snap?.items ?? []).map((item) => ({
      item,
      status: expiryStatus(item.expiry, warnDays),
      days: daysUntil(item.expiry),
    }));
    list.sort(
      (a, b) =>
        (a.days ?? Number.POSITIVE_INFINITY) - (b.days ?? Number.POSITIVE_INFINITY) ||
        a.item.name.localeCompare(b.item.name, 'hr'),
    );
    return list;
  }, [snap, warnDays]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { sve: rows.length, upozorenja: 0, expired: 0 };
    for (const r of rows) {
      c[r.item.category] = (c[r.item.category] ?? 0) + 1;
      if (WARN_STATUSES.includes(r.status)) c.upozorenja++;
      if (r.status === 'expired') c.expired++;
    }
    return c;
  }, [rows]);

  const visible = useMemo(() => {
    const q = fold(query.trim());
    return rows.filter((r) => {
      if (filter === 'upozorenja' && !WARN_STATUSES.includes(r.status)) return false;
      if (filter !== 'sve' && filter !== 'upozorenja' && r.item.category !== filter) return false;
      if (q && !fold(`${r.item.name} ${r.item.note}`).includes(q)) return false;
      return true;
    });
  }, [rows, filter, query]);

  const login = (
    <LoginScreen
      ready={authReady}
      error={error}
      invited={!!invite}
      onSignIn={() => void doSignIn().catch(() => {})}
    />
  );

  if (invite) {
    if (!signedIn) return login;
    return (
      <JoinScreen
        spreadsheetId={invite}
        email={user?.email}
        hasOwnInventory={!!sheetId}
        onJoined={connect}
        onCancel={cancelInvite}
      />
    );
  }
  if (!sheetId) {
    if (!signedIn) return login;
    return <SetupScreen email={user?.email} onConnected={connect} onSignOut={handleSignOut} />;
  }
  if (!signedIn && !snap) return login;

  const soon = counts.upozorenja - counts.expired;
  const lastSync = snap
    ? new Date(snap.at).toLocaleString('hr-HR', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })
    : '';

  return (
    <div className="app">
      <header className="topbar">
        <h1>🥕 Spajza</h1>
        <div className="topbar-actions">
          <button
            className="icon-btn"
            title="Osvježi"
            aria-label="Osvježi"
            disabled={syncing}
            onClick={() => requireAuth(() => void refresh())}
          >
            <span className={syncing ? 'spin' : ''}>↻</span>
          </button>
          <button className="icon-btn" title="Postavke" aria-label="Postavke" onClick={() => setShowSettings(true)}>
            ⚙️
          </button>
        </div>
      </header>

      {!signedIn && (
        <div className="banner warn">
          <span>Prikazujem spremljeno stanje{lastSync && ` (${lastSync})`}.</span>
          <button className="btn small" onClick={() => void doSignIn().catch(() => {})} disabled={!authReady}>
            Prijavi se
          </button>
        </div>
      )}
      {error && (
        <div className="banner error">
          <span>{error}</span>
          {accessLost && (
            <button className="btn small" onClick={regainAccess}>
              Ponovno odaberi
            </button>
          )}
          <button className="icon-btn" onClick={() => setError(null)} aria-label="Zatvori">
            ✕
          </button>
        </div>
      )}

      {rows.length > 0 && (
        <button
          className={`summary ${counts.expired ? 'has-expired' : soon ? 'has-soon' : 'all-good'}`}
          onClick={() => setFilter(counts.upozorenja ? 'upozorenja' : 'sve')}
        >
          {counts.upozorenja === 0 ? (
            <>✅ Ništa ne ističe u sljedećih {warnDays} dana</>
          ) : (
            <>
              {counts.expired > 0 && <span>⛔ Isteklo: <b>{counts.expired}</b></span>}
              {soon > 0 && <span>⚠️ Uskoro ističe: <b>{soon}</b></span>}
            </>
          )}
        </button>
      )}

      <div className="filters">
        <input
          className="search"
          type="search"
          placeholder="🔍 Traži…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="chips scroll">
          <button className={`chip ${filter === 'sve' ? 'active' : ''}`} onClick={() => setFilter('sve')}>
            Sve {counts.sve}
          </button>
          <button
            className={`chip warn ${filter === 'upozorenja' ? 'active' : ''}`}
            onClick={() => setFilter('upozorenja')}
          >
            ⚠️ Ističe {counts.upozorenja}
          </button>
          {CATEGORIES.map((c) => (
            <button
              key={c.key}
              className={`chip ${filter === c.key ? 'active' : ''}`}
              onClick={() => setFilter(c.key)}
            >
              {c.icon} {c.label} {counts[c.key] ?? 0}
            </button>
          ))}
        </div>
      </div>

      <main className="list">
        {visible.map((r) => (
          <ItemCard
            key={r.item.id}
            item={r.item}
            status={r.status}
            photoRetryKey={signedIn}
            busy={busyId === r.item.id}
            onOpen={() => setEditing(r.item)}
            onConsume={() => handleConsume(r.item)}
          />
        ))}
        {visible.length === 0 && (
          <div className="empty">
            {rows.length === 0
              ? syncing
                ? 'Učitavam…'
                : 'Još nema namirnica. Dodaj prvu tipkom +'
              : 'Nema proizvoda za ovaj filter.'}
          </div>
        )}
      </main>

      <button className="fab" aria-label="Dodaj proizvod" onClick={() => requireAuth(() => setEditing('new'))}>
        +
      </button>

      {editing && (
        <ItemForm
          item={editing === 'new' ? null : editing}
          signedIn={signedIn}
          photoRetryKey={signedIn}
          onSignIn={() => void doSignIn().catch(() => {})}
          onSave={handleSave}
          onDelete={handleDelete}
          onClose={() => setEditing(null)}
        />
      )}

      {showSettings && (
        <SettingsPanel
          spreadsheetId={sheetId}
          settings={snap?.settings ?? null}
          email={user?.email}
          signedIn={signedIn}
          onSignIn={() => void doSignIn().catch(() => {})}
          onSettingsChanged={(settings) =>
            setSnap((prev) => {
              if (!prev) return prev;
              const next = { ...prev, settings };
              saveSnapshot(sheetId, next);
              return next;
            })
          }
          onDisconnect={disconnect}
          onSignOut={handleSignOut}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}
