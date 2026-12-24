import { QueryClient } from "@tanstack/react-query";
import { useAuth } from "@/state/auth";

/*
 * Skupne nastavitve React Query.
 *
 * Prva storitev dovoli le 20 zahtevkov na minuto na IP, zato:
 *  - retry: false         -> neuspelega zahtevka ne ponavljamo sami; ponovitev bi porabila
 *                            kvoto in prikrila statusno kodo, ki jo zelimo pokazati,
 *  - refetchOnWindowFocus -> preklop med okni ne sme sprozati novih klicev,
 *  - staleTime            -> podatke minuto obravnavamo kot sveze.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      staleTime: 60_000,
    },
    mutations: { retry: false },
  },
});

// Ob odjavi (ali poteku seje) iz pomnilnika odstranimo opomnike prejsnjega uporabnika. Kljuc
// poizvedbe sicer ze vsebuje uporabnika, a zasebni podatki po odjavi nimajo kaj ostajati.
useAuth.subscribe((state, previous) => {
  if (previous.user !== null && state.user?.subject !== previous.user.subject) {
    queryClient.removeQueries({ queryKey: ["notification", "live"] });
  }
});
