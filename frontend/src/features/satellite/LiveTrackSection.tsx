/*
 * Trenutni polozaj in sled iz GET /satellites/{noradId}/positions.
 *
 * Odgovor vsebuje polozaj zdaj in tocke za naslednjih najvec 290 sekund. Satelit se po sledi
 * premika simulirano (brez novih klicev), ker pogodba prepoveduje samodejno ponavljanje.
 * Novo napoved uporabnik zahteva sam z gumbom Refresh.
 */
import { Crosshair, Orbit, RotateCw, Satellite } from "lucide-react";
import { formatCoordinate, formatSeconds, formatUtcTime } from "@/lib/format";
import { isStationary, type Track } from "@/lib/geo";
import { ProblemCard } from "@/features/status/ProblemCard";
import { useSelectedTrack } from "@/features/tracking/useSelectedTrack";
import { useUi } from "@/state/ui";
import { PanelSection } from "./PanelSection";
import { QueryBadge } from "./QueryBadge";
import { useTrackSample, type TrackProgress } from "./useTrackSample";

export function LiveTrackSection() {
  const { track, receivedAt, query } = useSelectedTrack();
  const progress = useTrackSample(track, receivedAt);
  const refresh = () => void query.refetch();

  return (
    <PanelSection
      id="sat-track"
      title="Live position"
      icon={Orbit}
      badge={<QueryBadge data={query.data} error={query.error} isFetching={query.isFetching} />}
    >
      {query.error !== null ? (
        <ProblemCard
          error={query.error}
          heading="Could not load the live position"
          onRetry={refresh}
          retrying={query.isFetching}
        />
      ) : track === null || progress === null ? (
        <TrackSkeleton />
      ) : (
        <TrackBody track={track} progress={progress} fetching={query.isFetching} onRefresh={refresh} />
      )}
    </PanelSection>
  );
}

interface TrackBodyProps {
  track: Track;
  progress: TrackProgress;
  fetching: boolean;
  onRefresh: () => void;
}

function TrackBody({ track, progress, fetching, onRefresh }: TrackBodyProps) {
  const flyTo = useUi((state) => state.flyTo);
  const { sample, elapsedSeconds } = progress;
  const stationary = isStationary(track);

  return (
    <div className="space-y-3">
      {/* Stevilke se spreminjajo stirikrat na sekundo, zato tu ni aria-live: bralnik bi jih bral brez konca. */}
      <div className="grid grid-cols-3 gap-2">
        <Readout label="Latitude" value={formatCoordinate(sample.latitude, "latitude", 3)} />
        <Readout label="Longitude" value={formatCoordinate(sample.longitude, "longitude", 3)} />
        <Readout label="Altitude" value={`${Math.round(track.altitudeKm).toLocaleString("en-US")} km`} />
      </div>

      <p className="text-[11px] text-ink-faint">
        Prediction starts at <span className="num text-ink-dim">{formatUtcTime(track.startTimestamp)}</span>
      </p>

      {stationary ? (
        <div className="flex gap-2.5 rounded-xl border border-line bg-white/[0.03] p-3 text-[12px] text-ink-dim">
          <Satellite size={15} className="mt-0.5 shrink-0 text-accent" aria-hidden />
          <p>
            <span className="font-medium text-ink">Appears stationary.</span> This satellite is geostationary: it
            circles Earth once a day, so it stays above the same point on the equator.
          </p>
        </div>
      ) : (
        <TrackProgressBar elapsedSeconds={elapsedSeconds} totalSeconds={track.durationSeconds} />
      )}

      {sample.finished && !stationary && (
        <div className="animate-fade-in rounded-xl border border-accent/30 bg-accent/[0.06] p-3" role="status">
          <p className="text-[12px] text-ink">Track ended — refresh for a new prediction.</p>
          <button type="button" className="btn btn-primary btn-sm mt-2" onClick={onRefresh} disabled={fetching}>
            <RotateCw size={13} className={fetching ? "animate-spin" : ""} aria-hidden />
            Refresh position
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => flyTo(sample.latitude, sample.longitude)}
        >
          <Crosshair size={13} aria-hidden />
          Centre on satellite
        </button>
        {/* Pri mirujocem satelitu ni poziva "Track ended", zato mora Refresh ostati tukaj. */}
        {(stationary || !sample.finished) && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={onRefresh} disabled={fetching}>
            <RotateCw size={13} className={fetching ? "animate-spin" : ""} aria-hidden />
            Refresh
          </button>
        )}
      </div>

      <p className="text-[11px] leading-snug text-ink-faint">
        Orbit height on the globe is not to scale: low orbits are raised and high orbits pulled in so every
        satellite stays in view.
      </p>
    </div>
  );
}

function Readout({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-space-950/40 px-2.5 py-2">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-faint">{label}</p>
      <p className="num mt-0.5 truncate text-[13px] text-ink">{value}</p>
    </div>
  );
}

function TrackProgressBar({ elapsedSeconds, totalSeconds }: { elapsedSeconds: number; totalSeconds: number }) {
  const percent = totalSeconds === 0 ? 100 : (elapsedSeconds / totalSeconds) * 100;
  const label = `${formatSeconds(Math.floor(elapsedSeconds))} of ${formatSeconds(totalSeconds)}`;
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-[11px]">
        <span className="text-ink-faint">Simulated movement along the track</span>
        <span className="num whitespace-nowrap text-ink-dim">{label}</span>
      </div>
      <div
        role="progressbar"
        aria-label="Track progress"
        aria-valuemin={0}
        aria-valuemax={totalSeconds}
        aria-valuenow={Math.floor(elapsedSeconds)}
        aria-valuetext={label}
        className="h-1.5 overflow-hidden rounded-full bg-space-700"
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-accent-strong to-accent"
          style={{ width: `${Math.min(100, percent)}%` }}
        />
      </div>
    </div>
  );
}

function TrackSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading live position">
      <div className="grid grid-cols-3 gap-2">
        {[0, 1, 2].map((index) => (
          <div key={index} className="skeleton h-[50px]" />
        ))}
      </div>
      <div className="skeleton h-3 w-40" />
      <div className="skeleton h-1.5 w-full" />
    </div>
  );
}
