interface Props {
  options: string[];
  value: string;
  onPick: (emoji: string) => void;
  /** If given, adds a button that clears the choice. */
  noneLabel?: string;
}

/** A grid of emoji buttons. */
export function EmojiGrid({ options, value, onPick, noneLabel }: Props) {
  return (
    <div className="emoji-grid">
      {noneLabel && (
        <button type="button" className={`emoji-none ${value ? '' : 'active'}`} onClick={() => onPick('')}>
          {noneLabel}
        </button>
      )}
      {options.map((e) => (
        <button
          key={e}
          type="button"
          className={value === e ? 'active' : ''}
          aria-label={e}
          aria-pressed={value === e}
          onClick={() => onPick(e)}
        >
          {e}
        </button>
      ))}
    </div>
  );
}
