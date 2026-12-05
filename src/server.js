const http = require("http");
const path = require("path");
const fs = require("fs");
const { WebSocketServer } = require("ws");
const { createRoomStore } = require("./services/room-store");
const { attachCollaborationSockets } = require("./sockets/collaboration");

const PORT = Number(process.env.PORT) || 3000;
const ROOT = path.resolve(__dirname, "..");
const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
};

const server = http.createServer((request, response) => {
  const pathname = decodeURIComponent(new URL(request.url, `http://${request.headers.host}`).pathname);
  if (pathname === "/api/config") {
    response.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    response.end(JSON.stringify({
      supabaseUrl: process.env.SUPABASE_URL || "",
      supabaseAnonKey: process.env.SUPABASE_ANON_KEY || "",
      googleClientId: process.env.GOOGLE_CLIENT_ID || "",
    }));
    return;
  }
  const requestedPath = pathname === "/" ? "/index.html" : pathname;
  const filePath = path.resolve(ROOT, `.${requestedPath}`);
  if (!filePath.startsWith(`${ROOT}${path.sep}`) && filePath !== ROOT) {
    response.writeHead(403).end("Forbidden");
    return;
  }
  fs.readFile(filePath, (error, contents) => {
    if (error) {
      response.writeHead(error.code === "ENOENT" ? 404 : 500).end("Not found");
      return;
    }
    response.writeHead(200, { "Content-Type": MIME_TYPES[path.extname(filePath)] || "application/octet-stream" });
    response.end(contents);
  });
});

const roomStore = createRoomStore(path.join(ROOT, "data", "rooms.json"));
const webSocketServer = new WebSocketServer({ server });
attachCollaborationSockets(webSocketServer, roomStore);
let portErrorReported = false;
webSocketServer.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    if (!portErrorReported) console.error(`El puerto ${PORT} ya está en uso. Cierra la instancia anterior o inicia con PORT=3187 npm start.`);
    portErrorReported = true;
    process.exitCode = 1;
    return;
  }
  console.error("Error del servidor WebSocket:", error.message);
});

server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    if (!portErrorReported) console.error(`El puerto ${PORT} ya está en uso. Cierra la instancia anterior o inicia con PORT=3187 npm start.`);
    portErrorReported = true;
    process.exitCode = 1;
    return;
  }
  console.error("No se pudo iniciar el servidor:", error.message);
  process.exitCode = 1;
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Collaborative Docs disponible en http://localhost:${PORT}`);
});
