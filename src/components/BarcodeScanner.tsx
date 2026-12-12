import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { cameraAvailable, detectInImage, getDetector } from '../barcode';
import { useT } from '../i18n';

interface Props {
  onDetected: (code: string) => void;
  onCancel: () => void;
}

type Status = 'starting' | 'live' | 'no-camera';

/**
 * Live camera view that reports the first barcode it sees. If the camera cannot be used (no camera, permission
 * denied, old browser), the user can still take or pick a photo of the barcode.
 */
export function BarcodeScanner({ onDetected, onCancel }: Props) {
  const t = useT();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<Status>(cameraAvailable() ? 'starting' : 'no-camera');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const detectedRef = useRef(onDetected);
  detectedRef.current = onDetected;

  useEffect(() => {
    if (!cameraAvailable()) return;
    let stream: MediaStream | null = null;
    let stopped = false;
    let timer = 0;

    (async () => {
      try {
        const [detector, media] = await Promise.all([
          getDetector(),
          navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }),
        ]);
        stream = media;
        if (stopped) {
          // Closed while the camera was starting: the cleanup below ran before `stream` existed.
          media.getTracks().forEach((track) => track.stop());
          return;
        }
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = media;
        await video.play();
        setStatus('live');

        const tick = async () => {
          if (stopped) return;
          try {
            const codes = await detector.detect(video);
            if (codes.length && codes[0].rawValue) {
              stopped = true;
              detectedRef.current(codes[0].rawValue);
              return;
            }
          } catch {
            /* frame not ready yet */
          }
          timer = window.setTimeout(tick, 200);
        };
        void tick();
      } catch {
        if (!stopped) setStatus('no-camera');
      }
    })();

    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  async function onPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoBusy(true);
    setPhotoError(null);
    try {
      const code = await detectInImage(file);
      if (code) detectedRef.current(code);
      else setPhotoError(t.barcodeNotInPhoto);
    } catch {
      setPhotoError(t.barcodeNotInPhoto);
    } finally {
      setPhotoBusy(false);
    }
  }

  return (
    <div className="scanner">
      {status === 'no-camera' ? (
        <div className="banner warn">{t.cameraError}</div>
      ) : (
        <div className="scanner-view">
          <video ref={videoRef} muted playsInline />
          {status === 'starting' && (
            <div className="scanner-overlay">
              <span className="spinner" aria-hidden="true" /> {t.startingCamera}
            </div>
          )}
        </div>
      )}
      {status === 'live' && <p className="muted small">{t.scanHint}</p>}

      <label className={`btn ${status === 'no-camera' ? 'primary' : 'ghost'}`}>
        {photoBusy ? (
          <>
            <span className="spinner" aria-hidden="true" /> {t.readingBarcode}
          </>
        ) : (
          t.scanFromPhoto
        )}
        <input type="file" accept="image/*" capture="environment" onChange={onPhoto} hidden disabled={photoBusy} />
      </label>
      {photoError && <div className="banner error">{photoError}</div>}

      <button type="button" className="btn ghost" onClick={onCancel}>
        {t.cancel}
      </button>
    </div>
  );
}
