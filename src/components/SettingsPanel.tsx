import { useState } from 'react';
import { inviteLink } from '../config';
import {
  APP_NAME,
  addCategory,
  removeCategory,
  saveSetting,
  shareWith,
  type CategoryDef,
  type Settings,
} from '../inventory';
import { CATEGORY_EMOJIS } from '../emoji';
import { LANG_SWITCH_ENABLED, useT } from '../i18n';
import { Modal } from './Modal';
import { LangSwitch } from './Screens';
import { EmojiGrid } from './EmojiGrid';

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

/** `key` says which action the message belongs to; category messages are shown inside their section. */
type Msg = { kind: 'ok' | 'error'; text: string; key: string };

export function SettingsPanel(p: Props) {
  const t = useT();
  const [warnDays, setWarnDays] = useState(String(p.settings?.warnDays ?? 3));
  const [shareEmail, setShareEmail] = useState('');
  const [invited, setInvited] = useState<string | null>(null);
  const [catName, setCatName] = useState('');
  const [catIcon, setCatIcon] = useState(CATEGORY_EMOJIS[0]);
  const [showCatIcons, setShowCatIcons] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<Msg | null>(null);
  const link = inviteLink(p.spreadsheetId);
  const customCategories = p.settings?.categories ?? [];

  async function run(key: string, fn: () => Promise<string>) {
    setBusy(key);
    setMsg(null);
    try {
      setMsg({ kind: 'ok', text: await fn(), key });
    } catch (e) {
      setMsg({ kind: 'error', text: e instanceof Error ? e.message : String(e), key });
    } finally {
      setBusy(null);
    }
  }

  const categoriesChanged = (categories: CategoryDef[]) => {
    if (p.settings) p.onSettingsChanged({ ...p.settings, categories });
  };

  const createCategory = () =>
    run('cat', async () => {
      const label = catName.trim();
      if (!label) throw new Error(t.enterCategoryName);
      categoriesChanged(await addCategory(p.spreadsheetId, label, catIcon));
      setCatName('');
      setShowCatIcons(false);
      return t.categoryAdded(label);
    });

  const deleteCategory = (c: CategoryDef) => {
    const label = c.label ?? c.key;
    if (!confirm(t.confirmRemoveCategory(label))) return;
    void run('cat', async () => {
      categoriesChanged(await removeCategory(p.spreadsheetId, c.key));
      return t.categoryRemoved(label);
    });
  };

  const saveWarn = () =>
    run('warn', async () => {
      const n = parseInt(warnDays, 10);
      if (!Number.isFinite(n) || n < 0 || n > 60) throw new Error(t.warnRange);
      await saveSetting(p.spreadsheetId, 'warnDays', String(n));
      if (p.settings) p.onSettingsChanged({ ...p.settings, warnDays: n });
      return t.warnSaved(n);
    });

  const invite = () =>
    run('share', async () => {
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
      setMsg({ kind: 'ok', text: t.linkCopied, key: 'link' });
    } catch {
      setMsg({ kind: 'error', text: t.copyFailed, key: 'link' });
    }
  }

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
        {msg && msg.key !== 'cat' && <div className={`banner ${msg.kind}`}>{msg.text}</div>}

        <section>
          <h3>{t.inviteTitle}</h3>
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
          <p className="muted small">{t.shareNote}</p>
        </section>

        <section>
          <h3>{t.warnTitle}</h3>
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
        </section>

        <section>
          <h3>{t.categoriesTitle}</h3>
          <p className="muted small">{t.categoriesNote}</p>
          {customCategories.length > 0 && (
            <ul className="category-list">
              {customCategories.map((c) => (
                <li key={c.key}>
                  <span>
                    {c.icon} {c.label}
                  </span>
                  <button
                    type="button"
                    className="icon-btn"
                    title={t.deleteCategory}
                    aria-label={`${t.deleteCategory}: ${c.label}`}
                    onClick={() => deleteCategory(c)}
                    disabled={!p.signedIn || busy !== null}
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="row">
            <button
              type="button"
              className={`btn icon-pick ${showCatIcons ? 'primary' : ''}`}
              title={t.chooseIcon}
              aria-label={t.chooseIcon}
              aria-expanded={showCatIcons}
              onClick={() => setShowCatIcons((v) => !v)}
            >
              {catIcon}
            </button>
            <input
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder={t.newCategoryPlaceholder}
              maxLength={30}
            />
            <button className="btn primary" onClick={createCategory} disabled={!p.signedIn || busy !== null}>
              {busy === 'cat' ? '…' : t.addCategory}
            </button>
          </div>
          {showCatIcons && (
            <EmojiGrid
              options={CATEGORY_EMOJIS}
              value={catIcon}
              onPick={(e) => {
                setCatIcon(e);
                setShowCatIcons(false);
              }}
            />
          )}
          {msg && msg.key === 'cat' && <div className={`banner ${msg.kind}`}>{msg.text}</div>}
        </section>

        {LANG_SWITCH_ENABLED && (
          <section>
            <h3>{t.languageTitle}</h3>
            <LangSwitch />
          </section>
        )}

        <section>
          <h3>{t.dataTitle}</h3>
          <div className="link-list">
            <a href={`https://docs.google.com/spreadsheets/d/${p.spreadsheetId}`} target="_blank" rel="noreferrer">
              {t.openSheet}
            </a>
            {p.settings?.rootFolderId && (
              <a href={`https://drive.google.com/drive/folders/${p.settings.rootFolderId}`} target="_blank" rel="noreferrer">
                {t.openFolder}
              </a>
            )}
          </div>
        </section>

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
