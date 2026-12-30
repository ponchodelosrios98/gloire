import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

/** Paper speech bubble that rotates through lines. */
export function SpeechBubble({ lines, interval = 12000, small, className = '' }: { lines: readonly string[]; interval?: number; small?: boolean; className?: string }) {
  const [i, setI] = useState(() => Math.floor(Math.random() * lines.length));
  useEffect(() => {
    if (lines.length < 2) return;
    const id = setInterval(() => setI((x) => (x + 1) % lines.length), interval);
    return () => clearInterval(id);
  }, [lines, interval]);
  const text = lines[i % lines.length] ?? '';
  return (
    <div className={`bubble ${small ? 'small' : ''} ${className}`}>
      <AnimatePresence mode="wait">
        <motion.span key={text} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.2 }}>
          {text}
        </motion.span>
      </AnimatePresence>
    </div>
  );
}
