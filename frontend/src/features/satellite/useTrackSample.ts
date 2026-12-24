/*
 * Trenutni polozaj satelita na sledi za prikaz stevilk v plosci.
 *
 * Pogodba prepoveduje ponavljanje klica, zato premik samo simuliramo: iz casa od prejema
 * odgovora izracunamo tocko na sledi (sampleTrack). Globus uporablja isto funkcijo, zato
 * stevilke v plosci in oznaka na globusu kazeta isti trenutek.
 */
import { useEffect, useState } from "react";
import { elapsedSince, sampleTrack, type Track, type TrackSample } from "@/lib/geo";

/** Cetrt sekunde je dovolj gladko za stevilke in ne obremenjuje brskalnika. */
const TICK_MS = 250;

export interface TrackProgress {
  sample: TrackSample;
  /** Sekunde od prejema odgovora, omejene na trajanje sledi. */
  elapsedSeconds: number;
}

export function useTrackSample(track: Track | null, receivedAt: number | null): TrackProgress | null {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (track === null || receivedAt === null) {
      return;
    }
    setNow(Date.now());
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      // Ko je satelit na koncu sledi, se nic vec ne spreminja; interval ustavimo.
      if (elapsedSince(receivedAt, current) >= track.durationSeconds) {
        window.clearInterval(timer);
      }
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, [track, receivedAt]);

  if (track === null || receivedAt === null) {
    return null;
  }
  const elapsed = elapsedSince(receivedAt, now);
  return {
    sample: sampleTrack(track, elapsed),
    elapsedSeconds: Math.min(elapsed, track.durationSeconds),
  };
}
