import { useEffect, useRef, useState } from 'react';
import { createDetector } from '../barcode';
import { useT } from '../i18n';

interface Props {
  onDetected: (code: string) => void;
  onCancel: () => void;
}

/** Live camera view that reports the first barcode it sees. Only shown where barcodeSupported() is true. */
export function BarcodeScanner({ onDetected, onCancel }: Props) {
  const t = useT();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const detectedRef = useRef(onDetected);
  detectedRef.current = onDetected;

  useEffect(() => {
    let stream: MediaStream | null = null;
    let stopped = false;
    let timer = 0;

    (async () => {
      try {
        const detector = createDetector();
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        if (stopped) {
          // Closed while the camera was starting: the cleanup below ran before `stream` existed.
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();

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
          timer = window.setTimeout(tick, 250);
        };
        void tick();
      } catch {
        if (!stopped) setError(t.cameraError);
      }
    })();

    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="scanner">
      {error ? (
        <div className="banner error">{error}</div>
      ) : (
        <>
          <video ref={videoRef} muted playsInline />
          <p className="muted small">{t.scanHint}</p>
        </>
      )}
      <button type="button" className="btn ghost" onClick={onCancel}>
        {t.cancel}
      </button>
    </div>
  );
}
