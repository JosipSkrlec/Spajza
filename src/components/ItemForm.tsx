import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { allCategories, categoryInfo, categoryLabel, type Category, type CategoryDef, type Item } from '../inventory';
import { addDays, addMonths, expiryLabel, formatDate } from '../dates';
import { compressImage, usePhotoUrl } from '../photos';
import { FOOD_EMOJIS, suggestEmoji } from '../emoji';
import { UNITS, formatQuantity, parseQuantity, stepAmount, tryParseQuantity, type Unit } from '../quantity';
import { fetchProductImage, lookupProduct } from '../barcode';
import { useT } from '../i18n';
import { Modal } from './Modal';
import { EmojiGrid } from './EmojiGrid';
import { BarcodeScanner } from './BarcodeScanner';

export interface Draft {
  name: string;
  category: Category;
  quantity: string;
  expiry: string;
  note: string;
  icon: string;
}

interface Props {
  item: Item | null;
  categories: CategoryDef[];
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

type Notice = { kind: 'busy' | 'ok' | 'warn' | 'error'; text: string };

export function ItemForm({ item, categories, signedIn, photoRetryKey, onSignIn, onSave, onDelete, onClose }: Props) {
  const t = useT();
  const initialQty = parseQuantity(item?.quantity ?? '1');

  const [name, setName] = useState(item?.name ?? '');
  const [category, setCategory] = useState<Category>(item ? categoryInfo(item.category, categories).key : 'fridge');
  const [amount, setAmount] = useState(initialQty.amount);
  const [unit, setUnit] = useState<Unit>(initialQty.unit);
  const [expiry, setExpiry] = useState(item?.expiry ?? '');
  const [note, setNote] = useState(item?.note ?? '');
  // Until the user picks an emoji themselves, it follows the name ("mlijeko" → 🥛).
  const [pickedIcon, setPickedIcon] = useState(item?.icon ?? '');
  const [iconTouched, setIconTouched] = useState(!!item?.icon);
  const [showEmojis, setShowEmojis] = useState(false);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [productPhotoLoading, setProductPhotoLoading] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const icon = iconTouched ? pickedIcon : suggestEmoji(name);
  const existingUrl = usePhotoUrl(item?.photoId, photoRetryKey);
  const shownPhoto = preview ?? (removePhoto ? null : existingUrl);
  const hasPhoto = !!preview || (!!item?.photoId && !removePhoto);

  const previewRef = useRef<string | null>(null);
  useEffect(() => () => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
  }, []);

  async function applyPhoto(source: Blob) {
    setProcessing(true);
    setError(null);
    try {
      const blob = await compressImage(source);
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

  function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) void applyPhoto(file);
  }

  function clearPhoto() {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = null;
    setPhoto(null);
    setPreview(null);
    setRemovePhoto(true);
  }

  function pickIcon(e: string) {
    setPickedIcon(e);
    setIconTouched(true);
    setShowEmojis(false);
  }

  async function onBarcode(code: string) {
    setScanning(false);
    setNotice({ kind: 'busy', text: t.lookingUp });
    try {
      const product = await lookupProduct(code);
      if (!product) {
        setNotice({ kind: 'warn', text: t.productNotFound(code) });
        return;
      }
      setName(product.name);
      const q = tryParseQuantity(product.quantity);
      if (q) {
        setAmount(q.amount);
        setUnit(q.unit);
      }
      setNotice({ kind: 'ok', text: t.productFound(product.name) });
      if (!hasPhoto && product.imageUrl) {
        // The database's image server can be slow: show a spinner in the photo box meanwhile.
        setProductPhotoLoading(true);
        try {
          const img = await fetchProductImage(product.imageUrl);
          if (img) await applyPhoto(img);
        } finally {
          setProductPhotoLoading(false);
        }
      }
    } catch {
      setNotice({ kind: 'error', text: t.lookupFailed });
    }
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
      await onSave(
        { name: name.trim(), category, quantity: formatQuantity(amount, unit), expiry, note: note.trim(), icon },
        photo,
        removePhoto,
      );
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
        {scanning ? (
          <BarcodeScanner onDetected={(code) => void onBarcode(code)} onCancel={() => setScanning(false)} />
        ) : (
          <button
            type="button"
            className="btn"
            onClick={() => {
              setNotice(null);
              setScanning(true);
            }}
            disabled={notice?.kind === 'busy' || productPhotoLoading}
          >
            {t.scanBarcode}
          </button>
        )}
        {notice && (
          <div className={`banner ${notice.kind === 'busy' ? 'warn' : notice.kind}`}>
            <span>
              {notice.kind === 'busy' && <span className="spinner" aria-hidden="true" />} {notice.text}
            </span>
          </div>
        )}

        <div className="photo-box">
          {productPhotoLoading || processing ? (
            <div className="photo-empty">
              <span className="spinner big" aria-hidden="true" />
              {productPhotoLoading ? t.loadingProductPhoto : t.processingPhoto}
            </div>
          ) : shownPhoto ? (
            <img src={shownPhoto} alt="" />
          ) : hasPhoto ? (
            <div className="photo-empty">{t.loadingPhoto}</div>
          ) : icon ? (
            <div className="photo-empty photo-emoji">{icon}</div>
          ) : (
            <div className="photo-empty">{t.noPhoto}</div>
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
            <button
              type="button"
              className={`btn ${showEmojis ? 'primary' : ''}`}
              onClick={() => setShowEmojis((v) => !v)}
              aria-expanded={showEmojis}
            >
              {icon ? `${icon} Emoji` : t.emojiButton}
            </button>
            {hasPhoto && (
              <button type="button" className="btn ghost" onClick={clearPhoto}>
                {t.removePhoto}
              </button>
            )}
          </div>
          {showEmojis && <EmojiGrid options={FOOD_EMOJIS} value={icon} onPick={pickIcon} noneLabel={t.noEmoji} />}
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
            {allCategories(categories).map((c) => (
              <button
                key={c.key}
                type="button"
                className={category === c.key ? 'active' : ''}
                onClick={() => setCategory(c.key)}
              >
                {c.icon} {categoryLabel(c)}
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
            <button type="button" className="btn" onClick={() => setAmount(stepAmount(amount, unit, -1, t.locale))}>
              −
            </button>
            <input
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={t.quantityPlaceholder}
              inputMode="decimal"
            />
            <button type="button" className="btn" onClick={() => setAmount(stepAmount(amount, unit, 1, t.locale))}>
              +
            </button>
          </div>
          <div className="chips">
            {UNITS.map((u) => (
              <button
                key={u}
                type="button"
                className={`chip ${unit === u ? 'active' : ''}`}
                aria-pressed={unit === u}
                onClick={() => setUnit(u)}
              >
                {u === 'kom' ? t.pcs : u}
              </button>
            ))}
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
          <button
            type="submit"
            className="btn primary"
            disabled={locked || processing || productPhotoLoading || !signedIn}
          >
            {busy === 'save' ? (photo ? t.uploadingPhoto : t.saving) : t.save}
          </button>
        </div>
      </form>
    </Modal>
  );
}
