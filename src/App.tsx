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
  APP_NAME,
  addItem,
  allCategories,
  categoryInfo,
  categoryLabel,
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
import { tr, useT } from './i18n';
import { fold } from './emoji';
import { deletePhoto, savePhoto, setPhotoSource } from './photos';
import { openSharedInventory } from './picker';
import { ItemCard, wholeQuantity } from './components/ItemCard';
import { ItemForm, type Draft } from './components/ItemForm';
import { SettingsPanel } from './components/SettingsPanel';
import { CategoryManager } from './components/CategoryManager';
import { ScrollRow } from './components/ScrollRow';
import { JoinScreen, LOGO_URL, LoginScreen, MissingConfig, SetupScreen } from './components/Screens';

interface Snapshot {
  items: Item[];
  settings: Settings;
  at: number;
}

type Filter = 'all' | 'warnings' | Category;

const snapKey = (id: string) => `inv.cache.${id}`;

function loadSnapshot(id: string): Snapshot | null {
  try {
    const raw = localStorage.getItem(snapKey(id));
    if (!raw) return null;
    const s = JSON.parse(raw) as Snapshot;
    // Snapshots saved by older versions lack newer fields.
    return {
      ...s,
      items: s.items.map((i) => ({ ...i, icon: i.icon ?? '' })),
      settings: { ...s.settings, categories: s.settings.categories ?? [] },
    };
  } catch {
    return null;
  }
}

function saveSnapshot(id: string, s: Snapshot) {
  try {
    localStorage.setItem(snapKey(id), JSON.stringify(s));
  } catch {
    /* storage full – not critical */
  }
}

const WARN_STATUSES: ExpiryStatus[] = ['expired', 'today', 'soon'];

export default function App() {
  if (!CLIENT_ID) return <MissingConfig />;
  return <Main />;
}

function Main() {
  const t = useT();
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
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Item | 'new' | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showCategories, setShowCategories] = useState(false);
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

  setPhotoSource(sheetId); // photos are read from the same spreadsheet

  /* ---------- Sign-in ---------- */

  useEffect(() => {
    initAuth()
      .then(() => setAuthReady(true))
      .catch((e: Error) => setError(e.message));
    return onAuthChange(() => {
      setSignedIn(isSignedIn());
      setUser(currentUser());
    });
  }, []);

  // The token is valid for ~1 h; when it expires, switch to "sign in" without hiding the data.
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

  /** Runs an action; if the session expired, opens Google sign-in first (must happen inside a click). */
  const requireAuth = useCallback(
    (action: () => void) => {
      if (isSignedIn()) action();
      else doSignIn().then(action, () => {});
    },
    [doSignIn],
  );

  /* ---------- Loading ---------- */

  const handleError = useCallback((e: unknown) => {
    if (e instanceof AuthError) {
      setSignedIn(false);
      return;
    }
    if (e instanceof AccessError) {
      setAccessLost(true);
      setError(tr().accessLost);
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

  // When the app comes back into focus (e.g. you open it in the store), pull the partner's changes.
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

  /* ---------- Actions ---------- */

  async function handleSave(draft: Draft, photo: Blob | null, removePhoto: boolean) {
    if (!sheetId || !snap) throw new Error(t.notLoaded);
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
    if (!decrement && !confirm(t.confirmUsedUp(item.name))) return;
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

  function updateSettings(settings: Settings) {
    setSnap((prev) => {
      if (!prev || !sheetId) return prev;
      const next = { ...prev, settings };
      saveSnapshot(sheetId, next);
      return next;
    });
    // The category being filtered on was deleted: show everything.
    setFilter((f) =>
      f === 'all' || f === 'warnings' || allCategories(settings.categories).some((c) => c.key === f) ? f : 'all',
    );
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

  /** Regain access (e.g. after the app was revoked): open the Picker for the same spreadsheet. */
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

  /* ---------- View ---------- */

  const warnDays = snap?.settings.warnDays ?? 3;
  const customCategories = useMemo(() => snap?.settings.categories ?? [], [snap]);

  const rows = useMemo(() => {
    const list = (snap?.items ?? []).map((item) => ({
      item,
      // Items of a deleted custom category count as "other".
      category: categoryInfo(item.category, customCategories).key,
      status: expiryStatus(item.expiry, warnDays),
      days: daysUntil(item.expiry),
    }));
    list.sort(
      (a, b) =>
        (a.days ?? Number.POSITIVE_INFINITY) - (b.days ?? Number.POSITIVE_INFINITY) ||
        a.item.name.localeCompare(b.item.name),
    );
    return list;
  }, [snap, warnDays, customCategories]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: rows.length, warnings: 0, expired: 0 };
    for (const r of rows) {
      c[r.category] = (c[r.category] ?? 0) + 1;
      if (WARN_STATUSES.includes(r.status)) c.warnings++;
      if (r.status === 'expired') c.expired++;
    }
    return c;
  }, [rows]);

  const visible = useMemo(() => {
    const q = fold(query.trim());
    return rows.filter((r) => {
      if (filter === 'warnings' && !WARN_STATUSES.includes(r.status)) return false;
      if (filter !== 'all' && filter !== 'warnings' && r.category !== filter) return false;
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

  const soon = counts.warnings - counts.expired;
  const lastSync = snap
    ? new Date(snap.at).toLocaleString(t.locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    : '';

  return (
    <div className="app">
      <header className="topbar">
        <h1>
          <img className="topbar-logo" src={LOGO_URL} alt="" /> {APP_NAME}
        </h1>
        <div className="topbar-actions">
          <button
            className="icon-btn"
            title={t.refresh}
            aria-label={t.refresh}
            disabled={syncing}
            onClick={() => requireAuth(() => void refresh())}
          >
            <span className={syncing ? 'spin' : ''}>↻</span>
          </button>
          <button className="icon-btn" title={t.settings} aria-label={t.settings} onClick={() => setShowSettings(true)}>
            ⚙️
          </button>
        </div>
      </header>

      {!signedIn && (
        <div className="banner warn">
          <span>{t.showingSaved(lastSync)}</span>
          <button className="btn small" onClick={() => void doSignIn().catch(() => {})} disabled={!authReady}>
            {t.signIn}
          </button>
        </div>
      )}
      {error && (
        <div className="banner error">
          <span>{error}</span>
          {accessLost && (
            <button className="btn small" onClick={regainAccess}>
              {t.selectAgain}
            </button>
          )}
          <button className="icon-btn" onClick={() => setError(null)} aria-label={t.close}>
            ✕
          </button>
        </div>
      )}

      {rows.length > 0 && (
        <button
          className={`summary ${counts.expired ? 'has-expired' : soon ? 'has-soon' : 'all-good'}`}
          onClick={() => setFilter(counts.warnings ? 'warnings' : 'all')}
        >
          {counts.warnings === 0 ? (
            <>✅ {t.nothingExpires(warnDays)}</>
          ) : (
            <>
              {counts.expired > 0 && <span>⛔ {t.expiredCount} <b>{counts.expired}</b></span>}
              {soon > 0 && <span>⚠️ {t.soonCount} <b>{soon}</b></span>}
            </>
          )}
        </button>
      )}

      <div className="filters">
        <input
          className="search"
          type="search"
          placeholder={t.search}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <ScrollRow label={t.scrollCategories}>
          <button className={`chip ${filter === 'all' ? 'active' : ''}`} onClick={() => setFilter('all')}>
            {t.all} {counts.all}
          </button>
          <button
            className={`chip warn ${filter === 'warnings' ? 'active' : ''}`}
            onClick={() => setFilter('warnings')}
          >
            ⚠️ {t.expiring} {counts.warnings}
          </button>
          {allCategories(customCategories).map((c) => (
            <button
              key={c.key}
              className={`chip ${filter === c.key ? 'active' : ''}`}
              onClick={() => setFilter(c.key)}
            >
              {c.icon} {categoryLabel(c)} {counts[c.key] ?? 0}
            </button>
          ))}
          <button
            className="chip add"
            title={t.manageCategories}
            aria-label={t.manageCategories}
            onClick={() => setShowCategories(true)}
          >
            ＋
          </button>
        </ScrollRow>
      </div>

      <main className="list">
        {visible.map((r) => (
          <ItemCard
            key={r.item.id}
            item={r.item}
            categories={customCategories}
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
                ? t.loading
                : t.emptyList
              : t.noMatch}
          </div>
        )}
      </main>

      <button className="fab" aria-label={t.addItem} onClick={() => requireAuth(() => setEditing('new'))}>
        +
      </button>

      {editing && (
        <ItemForm
          item={editing === 'new' ? null : editing}
          categories={customCategories}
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
          onSettingsChanged={updateSettings}
          onDisconnect={disconnect}
          onSignOut={handleSignOut}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showCategories && (
        <CategoryManager
          spreadsheetId={sheetId}
          categories={customCategories}
          signedIn={signedIn}
          onSignIn={() => void doSignIn().catch(() => {})}
          onChanged={(categories) => {
            if (snap) updateSettings({ ...snap.settings, categories });
          }}
          onClose={() => setShowCategories(false)}
        />
      )}
    </div>
  );
}
