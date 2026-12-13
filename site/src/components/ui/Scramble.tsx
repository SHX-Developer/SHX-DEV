import { useInView, useReducedMotion } from 'framer-motion';
import { useEffect, useRef } from 'react';

const GLYPHS = '01<>/\\[]{}#$%&*+=?~';

/** Text that "decodes" from random glyphs the first time it scrolls into view. */
export const Scramble = ({ text, duration = 900 }: { text: string; duration?: number }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.6 });
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const element = ref.current;
    if (!element || !inView || reducedMotion) return;

    let frame = 0;
    const start = performance.now();

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const revealed = Math.floor(progress * text.length);
      let output = '';
      for (let i = 0; i < text.length; i += 1) {
        const char = text[i];
        output +=
          i < revealed || char === ' ' ? char : GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
      }
      element.textContent = progress < 1 ? output : text;
      if (progress < 1) frame = window.requestAnimationFrame(tick);
    };

    frame = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(frame);
      element.textContent = text;
    };
  }, [duration, inView, reducedMotion, text]);

  return <span ref={ref}>{text}</span>;
};
