import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';

interface Props {
  children: ReactNode;
  /** Accessible name of the slider, e.g. "Scroll categories". */
  label: string;
}

/**
 * A horizontally scrolling row with a visible slider underneath. The thumb's width shows how much of the row is
 * visible; it can be dragged (touch or mouse), and tapping the track jumps there. Phones hide normal scrollbars
 * and do not let you grab them, so this is drawn by hand. Hidden when everything fits.
 */
export function ScrollRow({ children, label }: Props) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ startX: number; startScroll: number } | null>(null);
  const [metrics, setMetrics] = useState({ ratio: 1, pos: 0 });

  useEffect(() => {
    const viewport = viewportRef.current;
    const track = trackRef.current;
    if (!viewport || !track) return;
    const update = () => {
      const max = viewport.scrollWidth - viewport.clientWidth;
      setMetrics({
        ratio: viewport.scrollWidth > 0 ? Math.min(1, viewport.clientWidth / viewport.scrollWidth) : 1,
        pos: max > 0 ? viewport.scrollLeft / max : 0,
      });
    };
    update();
    viewport.addEventListener('scroll', update, { passive: true });
    // The track grows when chips are added or their counts change; the viewport changes with the window.
    const ro = new ResizeObserver(update);
    ro.observe(viewport);
    ro.observe(track);
    return () => {
      viewport.removeEventListener('scroll', update);
      ro.disconnect();
    };
  }, []);

  const overflow = metrics.ratio < 0.999;

  /** Scroll distance per pixel of thumb movement. */
  function scale() {
    const viewport = viewportRef.current!;
    const rail = railRef.current!;
    const thumb = rail.firstElementChild as HTMLElement;
    const travel = rail.clientWidth - thumb.offsetWidth;
    return travel > 0 ? (viewport.scrollWidth - viewport.clientWidth) / travel : 0;
  }

  function onThumbDown(e: ReactPointerEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { startX: e.clientX, startScroll: viewportRef.current!.scrollLeft };
  }

  function onThumbMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    viewportRef.current!.scrollLeft = drag.current.startScroll + (e.clientX - drag.current.startX) * scale();
  }

  function onThumbUp() {
    drag.current = null;
  }

  /** Tap on the track: centre the thumb on that spot. */
  function onRailDown(e: ReactPointerEvent<HTMLDivElement>) {
    const viewport = viewportRef.current!;
    const rect = railRef.current!.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const pos = Math.min(1, Math.max(0, (x - metrics.ratio / 2) / (1 - metrics.ratio)));
    viewport.scrollTo({ left: pos * (viewport.scrollWidth - viewport.clientWidth), behavior: 'smooth' });
  }

  function onKey(e: KeyboardEvent) {
    const viewport = viewportRef.current!;
    const step = viewport.clientWidth * 0.6;
    if (e.key === 'ArrowRight') viewport.scrollBy({ left: step, behavior: 'smooth' });
    else if (e.key === 'ArrowLeft') viewport.scrollBy({ left: -step, behavior: 'smooth' });
    else return;
    e.preventDefault();
  }

  return (
    <div className="scroll-row">
      <div className="scroll-row-viewport" ref={viewportRef}>
        <div className="scroll-row-track" ref={trackRef}>
          {children}
        </div>
      </div>
      {overflow && (
        <div
          className="scroll-rail"
          ref={railRef}
          onPointerDown={onRailDown}
          role="scrollbar"
          aria-orientation="horizontal"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(metrics.pos * 100)}
          tabIndex={0}
          onKeyDown={onKey}
        >
          <div
            className="scroll-thumb"
            // At least 24px wide so it stays easy to grab; always kept inside the track.
            style={{
              width: `max(${metrics.ratio * 100}%, 24px)`,
              left: `calc((100% - max(${metrics.ratio * 100}%, 24px)) * ${metrics.pos})`,
            }}
            onPointerDown={onThumbDown}
            onPointerMove={onThumbMove}
            onPointerUp={onThumbUp}
            onPointerCancel={onThumbUp}
          />
        </div>
      )}
    </div>
  );
}
