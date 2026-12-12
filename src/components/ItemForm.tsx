import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { CATEGORIES, type Category, type Item } from '../inventory';
import { addDays, addMonths, expiryLabel, formatDate } from '../dates';
import { compressImage, usePhotoUrl } from '../photos';
import { Modal } from './Modal';
import { wholeQuantity } from './ItemCard';
import { useT } from '../i18n';

export interface Draft {
  name: string;
  category: Category;
  quantity: string;
  expiry: string;
  note: string;
}

interface Props {
  item: Item | null;
  signedIn: boolean;
  photoRetryKey: unknown;
  onSignIn: () => void;
  onSave: (draft: Draft, photo: Blob | null, removePhoto: boolean) => Promise<void>;
  onDelete: (item: Item) => Promise<void>;
  onClose: () => void;
}

/** Quick expiry buttons; their labels are `quickDates` in i18n.tsx, in the same order. */
const QUICK_DATES: (() => string)[] = [
  () => addDays(3),
  () => addDays(7),
  () => addDays(14),
  () => addMonths(1),
  () => addMonths(3),
  () => addMonths(6),
  () => addMonths(12),
];

export function ItemForm({ item, signedIn, photoRetryKey, onSignIn, onSave, onDelete, onClose }: Props) {
  const t = useT();
  const [name, setName] = useState(item?.name ?? '');
  const [category, setCategory] = useState<Category>(item?.category ?? 'fridge');
  const [quantity, setQuantity] = useState(item?.quantity ?? '1');
  const [expiry, setExpiry] = useState(item?.expiry ?? '');
  const [note, setNote] = useState(item?.note ?? '');
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const existingUrl = usePhotoUrl(item?.photoId, photoRetryKey);
  const shownPhoto = preview ?? (removePhoto ? null : existingUrl);
  const hasPhoto = !!preview || (!!item?.photoId && !removePhoto);

  const previewRef = useRef<string | null>(null);
  useEffect(() => () => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
  }, []);

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProcessing(true);
    setError(null);
    try {
      const blob = await compressImage(file);
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
      const url = URL.createObjectURL(blob);
      previewRef.current = url;
      setPhoto(blob);
      setPreview(url);
      setRemovePhoto(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.photoLoadFailed);
    } finally {
      setProcessing(false);
    }
  }

  function clearPhoto() {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = null;
    setPhoto(null);
    setPreview(null);
    setRemovePhoto(true);
  }

  function stepQuantity(delta: number) {
    const n = wholeQuantity(quantity) ?? (quantity.trim() === '' ? 0 : null);
    if (n === null) return;
    setQuantity(String(Math.max(1, n + delta)));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError(t.enterName);
      return;
    }
    setBusy('save');
    setError(null);
    try {
      await onSave({ name: name.trim(), category, quantity: quantity.trim(), expiry, note: note.trim() }, photo, removePhoto);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(null);
    }
  }

  async function remove() {
    if (!item) return;
    if (!confirm(t.confirmRemove(item.name))) return;
    setBusy('delete');
    setError(null);
    try {
      await onDelete(item);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(null);
    }
  }

  const locked = busy !== null;

  return (
    <Modal title={item ? t.editItem : t.newItem} onClose={onClose} locked={locked}>
      <form onSubmit={submit} className="form">
        <div className="photo-box">
          {shownPhoto ? (
            <img src={shownPhoto} alt="" />
          ) : (
            <div className="photo-empty">{processing ? t.processingPhoto : hasPhoto ? t.loadingPhoto : t.noPhoto}</div>
          )}
          <div className="photo-actions">
            <label className="btn">
              {t.takePhoto}
              <input type="file" accept="image/*" capture="environment" onChange={onFile} hidden />
            </label>
            <label className="btn">
              {t.gallery}
              <input type="file" accept="image/*" onChange={onFile} hidden />
            </label>
            {hasPhoto && (
              <button type="button" className="btn ghost" onClick={clearPhoto}>
                {t.removePhoto}
              </button>
            )}
          </div>
        </div>

        <label className="field">
          <span>{t.nameLabel}</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t.namePlaceholder}
            enterKeyHint="next"
          />
        </label>

        <div className="field">
          <span>{t.whereLabel}</span>
          <div className="segmented">
            {CATEGORIES.map((c) => (
              <button
                key={c.key}
                type="button"
                className={category === c.key ? 'active' : ''}
                onClick={() => setCategory(c.key)}
              >
                {c.icon} {t.categories[c.key]}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <span>
            {t.expiryLabel} {expiry && <em className="muted">({expiryLabel(expiry).toLowerCase()})</em>}
          </span>
          <input type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} />
          <div className="chips">
            {QUICK_DATES.map((fn, i) => (
              <button key={i} type="button" className="chip" onClick={() => setExpiry(fn())}>
                {t.quickDates[i]}
              </button>
            ))}
            <button type="button" className={`chip ${expiry ? '' : 'active'}`} onClick={() => setExpiry('')}>
              {t.noExpiry}
            </button>
          </div>
        </div>

        <div className="field">
          <span>{t.quantityLabel}</span>
          <div className="qty">
            <button type="button" className="btn" onClick={() => stepQuantity(-1)}>
              −
            </button>
            <input value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder={t.quantityPlaceholder} />
            <button type="button" className="btn" onClick={() => stepQuantity(1)}>
              +
            </button>
          </div>
        </div>

        <label className="field">
          <span>{t.noteLabel}</span>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t.notePlaceholder} />
        </label>

        {item?.addedBy && (
          <p className="muted small">{t.addedBy(item.addedBy, item.addedAt ? formatDate(item.addedAt) : '')}</p>
        )}

        {!signedIn && (
          <div className="banner warn">
            {t.sessionExpired}
            <button type="button" className="btn small" onClick={onSignIn}>
              {t.signIn}
            </button>
          </div>
        )}
        {error && <div className="banner error">{error}</div>}

        <div className="form-actions">
          {item && (
            <button type="button" className="btn danger" onClick={remove} disabled={locked || !signedIn}>
              {busy === 'delete' ? t.removing : t.usedUp}
            </button>
          )}
          <button type="submit" className="btn primary" disabled={locked || processing || !signedIn}>
            {busy === 'save' ? (photo ? t.uploadingPhoto : t.saving) : t.save}
          </button>
        </div>
      </form>
    </Modal>
  );
}
