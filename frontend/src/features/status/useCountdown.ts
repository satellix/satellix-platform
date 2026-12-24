import { useEffect, useState } from "react";

/**
 * Stevilo sekund do trenutka `until` (Date.now() enote); 0, ko je cas potekel ali ni podan.
 * Uporablja se za odstevanje glave Retry-After.
 */
export function useCountdown(until: number | null): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (until === null || until <= Date.now()) {
      return;
    }
    // Interval tece samo, dokler odstevanje traja, nato se sam ustavi.
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= until) {
        window.clearInterval(timer);
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [until]);

  if (until === null) {
    return 0;
  }
  return Math.max(0, Math.ceil((until - now) / 1000));
}
