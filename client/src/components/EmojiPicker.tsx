import { useState } from 'react';
import { EMOJI_CATEGORIES } from '../lib/emojis';

interface EmojiPickerProps {
  onPick: (emoji: string) => void;
}

/** Lightweight categorized emoji grid — no external dependency. */
export default function EmojiPicker({ onPick }: EmojiPickerProps) {
  const [category, setCategory] = useState(0);

  return (
    <div className="flex h-72 w-80 max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-hairline bg-surface shadow-2xl dark:border-hairline-dark dark:bg-panel-dark animate-pop-in">
      <div className="flex border-b border-hairline px-1 dark:border-hairline-dark">
        {EMOJI_CATEGORIES.map((c, i) => (
          <button
            key={c.name}
            title={c.name}
            onClick={() => setCategory(i)}
            className={`flex-1 py-2 text-lg transition ${
              i === category
                ? 'border-b-2 border-accent'
                : 'opacity-50 hover:opacity-100'
            }`}
          >
            {c.icon}
          </button>
        ))}
      </div>
      <div className="grid flex-1 grid-cols-8 content-start gap-0.5 overflow-y-auto p-2">
        {EMOJI_CATEGORIES[category].emojis.map((emoji) => (
          <button
            key={emoji}
            onClick={() => onPick(emoji)}
            className="rounded-lg p-1 text-xl transition hover:bg-gray-100 active:scale-90 dark:hover:bg-white/10"
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}
