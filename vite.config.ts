import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import basicSsl from "@vitejs/plugin-basic-ssl";
import { HOME_COLORS } from "./src/core/homeColors";
import type { IncomingMessage, ServerResponse } from "node:http";

type Handler = (req: unknown, res: unknown) => Promise<unknown> | unknown;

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

function homeColors(): Plugin {
  return {
    name: "aura-home-colors",
    transformIndexHtml: {
      order: "pre",
      handler: (html) => html.replaceAll("__HOME_SURFACE__", HOME_COLORS.surface),
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), homeColors(), apiDevServer(), ...(mode === "https" ? [basicSsl()] : [])],
}));
