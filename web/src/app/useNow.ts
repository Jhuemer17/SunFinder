import { useEffect, useState } from 'react';
import { MINUTE } from '../core/time';
import { now } from '../data/clock';

/** Aktuelle Zeit, einmal je Minute neu und sofort beim Zurückkehren in die App */
export function useNow(): number {
  const [value, setValue] = useState(now);
  useEffect(() => {
    let timer = 0;
    const schedule = () => {
      clearTimeout(timer);
      timer = window.setTimeout(tick, MINUTE - (now() % MINUTE) + 50);
    };
    const tick = () => {
      setValue(now());
      schedule();
    };
    const onVisible = () => {
      if (!document.hidden) tick();
    };
    schedule();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
  return value;
}
