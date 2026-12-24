/// <reference types="vitest/config" />
import { defineConfig, type ProxyOptions } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath, URL } from "node:url";

/*
 * Zakaj proxy: nobena od mikrostoritev nima nastavljenega CORS-a, zalednega dela pa ne smemo
 * spreminjati. Brskalnik zato klice samo izvor dev streznika (localhost:5173), Vite pa zahtevek
 * posreduje naprej. Predpona /api/<storitev> se zamenja z /v1, ker je quarkus.rest.path=/v1.
 */
function backendProxy(name: string, target: string, prefix: string): ProxyOptions {
  return {
    target,
    changeOrigin: true,
    rewrite: (path) => path.replace(prefix, "/v1"),
    configure(proxy) {
      // Ce zaledje ne tece, bi Vite vrnil golo napako 500. To bi bilo zavajajoce, ker je ni
      // vrnila storitev. Zato vrnemo Problem Details in posebno glavo, po kateri vmesnik ve,
      // da odgovor prihaja iz proxyja in ne iz mikrostoritve.
      proxy.on("error", (error, _request, response) => {
        if (!("writeHead" in response) || response.headersSent) {
          return;
        }
        response.writeHead(502, {
          "Content-Type": "application/problem+json",
          "X-Satellix-Proxy": "unreachable",
        });
        // Node ob zavrnjeni povezavi pogosto ne poda sporocila, ima pa kodo (npr. ECONNREFUSED).
        const reason = (error as NodeJS.ErrnoException).code ?? error.message;
        response.end(
          JSON.stringify({
            type: "about:blank",
            title: "Bad Gateway",
            status: 502,
            detail: `The dev proxy could not reach the ${name} at ${target}${reason ? ` (${reason})` : ""}.`,
          }),
        );
      });
    },
  };
}

export default defineConfig(() => {
  // Naslova zaledij sta nastavljiva prek okolja (.env.example), privzeto pa veljata vrednosti
  // iz obeh application.properties (8080 in 8081).
  const satelliteTarget = process.env.SATELLIX_SATELLITE_API ?? "http://localhost:8080";
  const notificationTarget = process.env.SATELLIX_NOTIFICATION_API ?? "http://localhost:8081";

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
    server: {
      port: 5173,
      // Keycloak dovoli vrnitev samo na http://localhost:5173/ (infra/keycloak/satellix-realm.json).
      // Ce so vrata zasedena, naj se zagon ustavi z napako; Vite bi sicer tiho izbral 5174 in
      // prijava bi padla z "Invalid parameter: redirect_uri".
      strictPort: true,
      proxy: {
        "/api/satellite": backendProxy("satellite service", satelliteTarget, "/api/satellite"),
        "/api/notification": backendProxy(
          "notification service",
          notificationTarget,
          "/api/notification",
        ),
      },
    },
    test: {
      environment: "jsdom",
      globals: true,
      setupFiles: ["./src/test/setup.ts"],
      css: false,
      // V testih ni WebGL-a, zato 3D prizorov ne nalagamo (glej src/test/setup.ts).
      environmentOptions: { jsdom: { url: "http://localhost:5173/" } },
    },
  };
});
