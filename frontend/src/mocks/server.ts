import { setupServer } from "msw/node";
import { handlers } from "./handlers";

/** Ista pravila kot v brskalniku, le da v testih (Node) prestrezajo fetch brez service workerja. */
export const server = setupServer(...handlers);
