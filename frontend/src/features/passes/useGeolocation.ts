/*
 * Lokacija iz brskalnika (Geolocation API) za "Use my location".
 *
 * Vsak neuspeh (zavrnjeno dovoljenje, lokacija ni znana, predolgo cakanje, brskalnik ne podpira)
 * vrne razumljivo sporocilo, ker tiha napaka pusti uporabnika brez odgovora, zakaj se nic ne zgodi.
 */
import { useCallback, useState } from "react";

export interface GeoCoordinates {
  latitude: number;
  longitude: number;
  /** Nadmorska visina v metrih; mnoge naprave je ne poznajo (null). */
  altitude: number | null;
}

export type GeolocationState =
  | { status: "idle" }
  | { status: "locating" }
  | { status: "error"; message: string };

const TIMEOUT_MS = 10_000;

/** Sporocila po kodah GeolocationPositionError (1, 2, 3). */
function messageFor(code: number): string {
  switch (code) {
    case 1:
      return "Location access is blocked. Allow it in your browser's site settings, or pick a point on the globe.";
    case 2:
      return "Your location could not be determined. Try again, or pick a point on the globe.";
    case 3:
      return "Finding your location took too long. Try again, or pick a point on the globe.";
    default:
      return "Your location is not available. Pick a point on the globe or type coordinates instead.";
  }
}

export function useGeolocation(onLocated: (coordinates: GeoCoordinates) => void) {
  const [state, setState] = useState<GeolocationState>({ status: "idle" });

  const locate = useCallback(() => {
    // jsdom in nekateri brskalniki objekta geolocation sploh nimajo.
    if (typeof navigator === "undefined" || navigator.geolocation === undefined) {
      setState({
        status: "error",
        message: "This browser cannot share your location. Pick a point on the globe or type coordinates instead.",
      });
      return;
    }
    setState({ status: "locating" });
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setState({ status: "idle" });
        onLocated({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          altitude: position.coords.altitude,
        });
      },
      (error) => setState({ status: "error", message: messageFor(error.code) }),
      // Za napoved preletov zadostuje natancnost nekaj kilometrov, zato ne zahtevamo GPS-a.
      { enableHighAccuracy: false, timeout: TIMEOUT_MS, maximumAge: 5 * 60_000 },
    );
  }, [onLocated]);

  const dismiss = useCallback(() => setState({ status: "idle" }), []);

  return { state, locate, dismiss };
}

/** Na 4 decimalke (priblizno 11 m), kot v primeru iz pogodbe; nicle na koncu odrezemo. */
export function roundCoordinate(value: number): string {
  return String(Math.round(value * 10_000) / 10_000);
}
