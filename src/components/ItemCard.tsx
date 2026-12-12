import { categoryInfo, type Item } from '../inventory';
import { expiryLabel, formatDate, type ExpiryStatus } from '../dates';
import { usePhotoUrl } from '../photos';
import { useT } from '../i18n';

interface Props {
  item: Item;
  status: ExpiryStatus;
  photoRetryKey: unknown;
  busy: boolean;
  onOpen: () => void;
  onConsume: () => void;
}

export function wholeQuantity(q: string): number | null {
  const t = q.trim();
  return /^\d+$/.test(t) ? parseInt(t, 10) : null;
}

export function ItemCard({ item, status, photoRetryKey, busy, onOpen, onConsume }: Props) {
  const t = useT();
  const url = usePhotoUrl(item.photoId, photoRetryKey);
  const cat = categoryInfo(item.category);
  const n = wholeQuantity(item.quantity);
  const decrement = n !== null && n > 1;

  return (
    <div className={`card status-${status}`}>
      <button type="button" className="card-main" onClick={onOpen}>
        <div className="thumb">{url ? <img src={url} alt="" loading="lazy" /> : <span>{cat.icon}</span>}</div>
        <div className="card-body">
          <div className="card-title">{item.name}</div>
          <div className="card-meta">
            {t.categories[cat.key]}
            {item.quantity && <> · {item.quantity}</>}
          </div>
          <div className={`expiry expiry-${status}`}>
            {expiryLabel(item.expiry)}
            {item.expiry && <span className="muted"> · {formatDate(item.expiry)}</span>}
          </div>
        </div>
      </button>
      <button
        type="button"
        className="consume"
        onClick={onConsume}
        disabled={busy}
        title={decrement ? t.usedOne : t.usedUpRemove}
      >
        {busy ? '…' : decrement ? '−1' : '✓'}
      </button>
    </div>
  );
}
