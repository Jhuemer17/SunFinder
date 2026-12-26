import { useEffect, useState } from 'react';
import { prefersReducedMotion } from './motion';

/** Text, der bei einer Änderung kurz weich aus- und wieder einblendet */
export function useSwap(text: string): { text: string; className: string } {
  const [shown, setShown] = useState(text);
  const changing = shown !== text;
  useEffect(() => {
    if (!changing) return;
    const timer = setTimeout(() => setShown(text), shown && !prefersReducedMotion() ? 170 : 0);
    return () => clearTimeout(timer);
  }, [changing, shown, text]);
  // Der erste Text steht sofort da
  return { text: shown || text, className: changing && shown ? 'swap out' : 'swap' };
}
