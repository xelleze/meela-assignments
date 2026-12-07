// Development server: serves the app with hot reloading and proxies /api to the backend,
// so the client uses the same relative /api paths as in production.
import index from "./index.html";

const apiOrigin = process.env.API_ORIGIN ?? "http://localhost:3005";

const server = Bun.serve({
  port: Number(process.env.PORT ?? 3000),
  development: true,
  routes: {
    "/api/*": async (request) => {
      const url = new URL(request.url);
      const proxied = new Request(new URL(url.pathname + url.search, apiOrigin), request);
      proxied.headers.delete("host");
      try {
        return await fetch(proxied, { redirect: "manual" });
      } catch {
        return Response.json({ error: `API unavailable at ${apiOrigin}` }, { status: 502 });
      }
    },
    "/*": index,
  },
});

console.log(`Frontend: ${server.url} (API: ${apiOrigin})`);
