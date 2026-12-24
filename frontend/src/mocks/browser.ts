import { setupWorker } from "msw/browser";
import { handlers } from "./handlers";

/** Service worker, ki v brskalniku prestreze zahtevke na /api/* in jih preda handlerjem. */
export const worker = setupWorker(...handlers);
