import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";

const root = new URL("../", import.meta.url);
const contentTypes = {
  ".css": "text/css",
  ".html": "text/html",
  ".js": "text/javascript",
  ".json": "application/json",
};
const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, "http://localhost");
  if (pathname === "/") {
    res.writeHead(302, { location: "/examples/" }).end();
    return;
  }
  let path = pathname.slice(1);
  if (path.endsWith("/")) path += "index.html";
  if (!/^(src|examples|test)\/[a-z0-9.-]+\.(css|html|js|json)$/.test(path)) {
    res.writeHead(404).end();
    return;
  }
  try {
    const content = await readFile(new URL(path, root));
    res.writeHead(200, {
      "content-type": contentTypes[extname(path)] + "; charset=utf-8",
      "cache-control": "no-store",
    }).end(content);
  } catch {
    res.writeHead(404).end();
  }
});
const port = Number(process.env.CONSENT_DEMO_PORT ?? 4173);
server.listen(port, "127.0.0.1", () => {
  console.log("Consent demo at http://127.0.0.1:" + port + "/");
});
