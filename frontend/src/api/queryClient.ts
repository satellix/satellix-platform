import { QueryClient } from "@tanstack/react-query";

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
