import { useEffect } from "react";
import { Hourglass } from "lucide-react";
import { useRateLimit } from "@/state/rateLimit";
import { useCountdown } from "./useCountdown";

/**
 * Pasica, ki se pokaze po odgovoru 429 in odsteva do casa iz glave Retry-After.
 * Omejitev velja za celo satelitsko storitev, zato je obvestilo globalno in ne v eni sekciji.
 */
export function RateLimitBanner() {
  const blockedUntil = useRateLimit((state) => state.blockedUntil);
  const clear = useRateLimit((state) => state.clear);
  const secondsLeft = useCountdown(blockedUntil);

  useEffect(() => {
    if (blockedUntil !== null && secondsLeft === 0) {
      clear();
    }
  }, [blockedUntil, clear, secondsLeft]);

  if (blockedUntil === null || secondsLeft === 0) {
    return null;
  }

  return (
    <div
      role="status"
      className="glass flex animate-slide-up items-center gap-2.5 border-warn/40 px-3.5 py-2 text-[12px] text-warn"
    >
      <Hourglass size={14} aria-hidden />
      <span>
        <span className="num font-semibold">429</span> Rate limit reached. You can send requests again in{" "}
        <span className="num font-semibold">{secondsLeft} s</span>.
      </span>
    </div>
  );
}
