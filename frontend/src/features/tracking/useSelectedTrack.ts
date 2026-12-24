/*
 * Sled izbranega satelita. Globus (risanje in animacija) in stranska plosca (stevilke)
 * uporabljata isto kljuko, zato oba kazeta isti trenutek iste sledi iz enega samega klica.
 */
import { useMemo } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { useSatellitePositions, type ReaderOptions, type SatellitePositions } from "@/api/queries";
import type { ApiError, ApiResult } from "@/api/problem";
import { buildTrack, type Track } from "@/lib/geo";
import { useUi } from "@/state/ui";

export interface SelectedTrack {
  /** null, dokler pozicije niso nalozene ali ce je klic spodletel. */
  track: Track | null;
  /**
   * Trenutek prejema odgovora (Date.now()). Animacija tece od tega trenutka: po t sekundah je
   * satelit na tocki sledi, ki ustreza t sekundam (najvec 290 s).
   */
  receivedAt: number | null;
  query: UseQueryResult<ApiResult<SatellitePositions>, ApiError>;
}

export function useSelectedTrack(options: ReaderOptions = {}): SelectedTrack {
  const selectedNoradId = useUi((state) => state.selectedNoradId);
  const query = useSatellitePositions(selectedNoradId, options);
  const data = query.data;

  const track = useMemo(() => (data === undefined ? null : buildTrack(data.data)), [data]);

  return { track, receivedAt: data?.meta.receivedAt ?? null, query };
}
