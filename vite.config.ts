import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import basicSsl from "@vitejs/plugin-basic-ssl";
import type { IncomingMessage, ServerResponse } from "node:http";

type Handler = (req: unknown, res: unknown) => Promise<unknown> | unknown;

/**
 * Em desenvolvimento, serve as funções de `api/` direto pelo Vite,
 * imitando o formato da Vercel. Assim `npm run dev` já funciona completo,
 * sem precisar do `vercel dev`.
 */
function apiDevServer(): Plugin {
  return {
    name: "aura-api-dev",
    configureServer(server) {
      server.middlewares.use(async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
        if (!req.url?.startsWith("/api/")) return next();
        const url = new URL(req.url, "http://localhost");
        const name = url.pathname.replace(/^\/api\//, "").replace(/\/$/, "");
        if (!/^[a-z-]+$/.test(name)) return next();

        try {
          const mod = (await server.ssrLoadModule(`/api/${name}.ts`)) as { default: Handler };
          const vercelReq = Object.assign(req, { query: Object.fromEntries(url.searchParams), body: undefined });
          const vercelRes = Object.assign(res, {
            status(code: number) {
              res.statusCode = code;
              return vercelRes;
            },
            json(data: unknown) {
              res.setHeader("Content-Type", "application/json; charset=utf-8");
              res.end(JSON.stringify(data));
              return vercelRes;
            },
            send(data: unknown) {
              res.end(data);
              return vercelRes;
            },
          });
          await mod.default(vercelReq, vercelRes);
        } catch (error) {
          server.ssrFixStacktrace(error as Error);
          console.error(`[api/${name}]`, error);
          res.statusCode = 500;
          res.end("Erro na função de API");
        }
      });
    },
  };
}

// https://vite.dev/config/
// `npm run dev:https` serve com um certificado local: o celular na mesma rede
// precisa de HTTPS para liberar a câmera do leitor.
export default defineConfig(({ mode }) => ({
  plugins: [react(), apiDevServer(), ...(mode === "https" ? [basicSsl()] : [])],
}));
