/*
 * Izbira lokacije opazovalca: lokacija brskalnika, klik na globus ali rocni vnos.
 *
 * Lokacija je v skupnem stanju (useUi), ker jo nastavlja tudi globus (klik v nacinu izbire)
 * in ker jo zelimo ohraniti med izbiro razlicnih satelitov.
 */
import { useCallback } from "react";
import { Globe2, LocateFixed, Loader2, MapPin, MousePointerClick, X } from "lucide-react";
import { Field, type FieldFeedback } from "@/components/Field";
import { LIMITS } from "@/lib/validation";
import { useUi, type ObserverSource } from "@/state/ui";
import { roundCoordinate, useGeolocation, type GeoCoordinates } from "./useGeolocation";

export type LocationField = "latitude" | "longitude" | "altitudeMeters";

interface LocationPickerProps {
  feedback: Record<LocationField, FieldFeedback>;
}

const SOURCE_LABEL: Record<ObserverSource, string> = {
  default: "Default · Ljubljana",
  geolocation: "Your location",
  globe: "Picked on the globe",
  manual: "Entered by hand",
};

export function LocationPicker({ feedback }: LocationPickerProps) {
  const observer = useUi((state) => state.observer);
  const setObserver = useUi((state) => state.setObserver);
  const pickMode = useUi((state) => state.pickMode);
  const setPickMode = useUi((state) => state.setPickMode);
  const flyTo = useUi((state) => state.flyTo);

  const onLocated = useCallback(
    (coordinates: GeoCoordinates) => {
      const latitude = roundCoordinate(coordinates.latitude);
      const longitude = roundCoordinate(coordinates.longitude);
      setObserver({
        latitude,
        longitude,
        altitudeMeters: coordinates.altitude === null ? "0" : String(Math.round(coordinates.altitude)),
        source: "geolocation",
      });
      setPickMode(false);
      flyTo(Number(latitude), Number(longitude));
    },
    [flyTo, setObserver, setPickMode],
  );
  const geolocation = useGeolocation(onLocated);
  const locating = geolocation.state.status === "locating";

  // "Show on globe" ima smisel samo, ce sta koordinati veljavni stevili.
  const canShow = feedback.latitude.state === undefined && feedback.longitude.state === undefined;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn" onClick={geolocation.locate} disabled={locating}>
          {locating ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <LocateFixed size={14} aria-hidden />}
          {locating ? "Locating…" : "Use my location"}
        </button>
        <button
          type="button"
          className={`btn ${pickMode ? "border-accent/60 bg-accent/15 text-accent" : ""}`}
          onClick={() => setPickMode(!pickMode)}
          aria-pressed={pickMode}
        >
          {pickMode ? <X size={14} aria-hidden /> : <MousePointerClick size={14} aria-hidden />}
          {pickMode ? "Cancel picking" : "Pick on globe"}
        </button>
      </div>

      {pickMode && (
        <p role="status" className="flex items-center gap-2 rounded-lg border border-accent/30 bg-accent/[0.07] px-2.5 py-2 text-[12px] text-ink">
          <MapPin size={13} className="shrink-0 text-accent" aria-hidden />
          Click anywhere on Earth to set your location. Press Esc to stop.
        </p>
      )}

      {geolocation.state.status === "error" && (
        <div role="alert" className="flex items-start gap-2 rounded-lg border border-warn/35 bg-warn/[0.06] px-2.5 py-2 text-[12px] text-ink">
          <LocateFixed size={13} className="mt-0.5 shrink-0 text-warn" aria-hidden />
          <p className="flex-1">{geolocation.state.message}</p>
          <button type="button" className="btn btn-ghost btn-sm btn-icon -my-1 -mr-1" onClick={geolocation.dismiss} aria-label="Dismiss location message">
            <X size={12} aria-hidden />
          </button>
        </div>
      )}

      <div className="flex items-center justify-between gap-2">
        <span className="chip">
          <MapPin size={11} aria-hidden />
          {SOURCE_LABEL[observer.source]}
        </span>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={!canShow}
          onClick={() => flyTo(Number(observer.latitude), Number(observer.longitude))}
        >
          <Globe2 size={13} aria-hidden />
          Show on globe
        </button>
      </div>

      <div className="grid grid-cols-[1fr_1fr_0.8fr] gap-2">
        <CoordinateInput
          id="observer-latitude"
          label="Latitude"
          hint={`${LIMITS.latitude.min} to ${LIMITS.latitude.max}`}
          value={observer.latitude}
          feedback={feedback.latitude}
          onChange={(latitude) => setObserver({ latitude, source: "manual" })}
        />
        <CoordinateInput
          id="observer-longitude"
          label="Longitude"
          hint={`${LIMITS.longitude.min} to ${LIMITS.longitude.max}`}
          value={observer.longitude}
          feedback={feedback.longitude}
          onChange={(longitude) => setObserver({ longitude, source: "manual" })}
        />
        <CoordinateInput
          id="observer-altitude"
          label="Altitude (m)"
          hint={`${LIMITS.altitudeMeters.min} to ${LIMITS.altitudeMeters.max}`}
          value={observer.altitudeMeters}
          feedback={feedback.altitudeMeters}
          onChange={(altitudeMeters) => setObserver({ altitudeMeters, source: "manual" })}
        />
      </div>
    </div>
  );
}

interface CoordinateInputProps {
  id: string;
  label: string;
  hint: string;
  value: string;
  feedback: FieldFeedback;
  onChange: (value: string) => void;
}

/**
 * Besedilno polje (ne type="number"): brskalnik bi neveljaven vnos tiho zavrgel, mi pa ga
 * moramo ob izklopljenem preverjanju poslati takega, kot je, da streznik vrne 400.
 */
export function CoordinateInput({ id, label, hint, value, feedback, onChange }: CoordinateInputProps) {
  const hasMessage = feedback.message !== null;
  return (
    <Field label={label} htmlFor={id} feedback={feedback} hint={hint}>
      <input
        id={id}
        className="input num text-[12px]"
        inputMode="decimal"
        autoComplete="off"
        spellCheck={false}
        value={value}
        data-state={feedback.state}
        aria-invalid={feedback.state === "error" ? true : undefined}
        aria-describedby={hasMessage ? `${id}-message` : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}
