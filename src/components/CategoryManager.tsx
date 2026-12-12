import { useState } from 'react';
import { addCategory, removeCategory, type CategoryDef } from '../inventory';
import { CATEGORY_EMOJIS } from '../emoji';
import { useT } from '../i18n';
import { Modal } from './Modal';
import { EmojiGrid } from './EmojiGrid';

interface Props {
  spreadsheetId: string;
  categories: CategoryDef[];
  signedIn: boolean;
  onSignIn: () => void;
  onChanged: (categories: CategoryDef[]) => void;
  onClose: () => void;
}

type Msg = { kind: 'ok' | 'error'; text: string };

/** Add / delete custom categories. Opened from the "+" chip at the end of the category row. */
export function CategoryManager({ spreadsheetId, categories, signedIn, onSignIn, onChanged, onClose }: Props) {
  const t = useT();
  const [name, setName] = useState('');
  const [icon, setIcon] = useState(CATEGORY_EMOJIS[0]);
  const [showIcons, setShowIcons] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg | null>(null);

  async function run(fn: () => Promise<string>) {
    setBusy(true);
    setMsg(null);
    try {
      setMsg({ kind: 'ok', text: await fn() });
    } catch (e) {
      setMsg({ kind: 'error', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  const create = () =>
    run(async () => {
      const label = name.trim();
      if (!label) throw new Error(t.enterCategoryName);
      onChanged(await addCategory(spreadsheetId, label, icon));
      setName('');
      setShowIcons(false);
      return t.categoryAdded(label);
    });

  function remove(c: CategoryDef) {
    const label = c.label ?? c.key;
    if (!confirm(t.confirmRemoveCategory(label))) return;
    void run(async () => {
      onChanged(await removeCategory(spreadsheetId, c.key));
      return t.categoryRemoved(label);
    });
  }

  return (
    <Modal title={t.categoriesTitle} onClose={onClose} locked={busy}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          void create();
        }}
      >
        <p className="muted small">{t.categoriesNote}</p>

        {!signedIn && (
          <div className="banner warn">
            {t.signInToChange}
            <button type="button" className="btn small" onClick={onSignIn}>
              {t.signIn}
            </button>
          </div>
        )}

        <div className="field">
          <span>{t.newCategoryLabel}</span>
          <div className="row">
            <button
              type="button"
              className={`btn icon-pick ${showIcons ? 'primary' : ''}`}
              title={t.chooseIcon}
              aria-label={t.chooseIcon}
              aria-expanded={showIcons}
              onClick={() => setShowIcons((v) => !v)}
            >
              {icon}
            </button>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t.newCategoryPlaceholder}
              maxLength={30}
              enterKeyHint="done"
            />
            <button type="submit" className="btn primary" disabled={!signedIn || busy}>
              {busy ? '…' : t.addCategory}
            </button>
          </div>
          {showIcons && (
            <EmojiGrid
              options={CATEGORY_EMOJIS}
              value={icon}
              onPick={(e) => {
                setIcon(e);
                setShowIcons(false);
              }}
            />
          )}
        </div>

        {msg && <div className={`banner ${msg.kind}`}>{msg.text}</div>}

        {categories.length > 0 && (
          <div className="field">
            <span>{t.yourCategories}</span>
            <ul className="category-list">
              {categories.map((c) => (
                <li key={c.key}>
                  <span>
                    {c.icon} {c.label}
                  </span>
                  <button
                    type="button"
                    className="icon-btn"
                    title={t.deleteCategory}
                    aria-label={`${t.deleteCategory}: ${c.label}`}
                    onClick={() => remove(c)}
                    disabled={!signedIn || busy}
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </form>
    </Modal>
  );
}
