const fs = require("fs");
const path = require("path");

function createRoomStore(filePath) {
  const rooms = new Map();
  try {
    const saved = JSON.parse(fs.readFileSync(filePath, "utf8"));
    for (const [pin, room] of Object.entries(saved)) rooms.set(pin, room);
  } catch (error) {
    if (error.code !== "ENOENT") console.error("No se pudo leer data/rooms.json:", error.message);
  }

  let writeQueue = Promise.resolve();
  function persist() {
    const snapshot = JSON.stringify(Object.fromEntries(rooms), null, 2);
    writeQueue = writeQueue.then(async () => {
      await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
      const temporaryPath = `${filePath}.tmp`;
      await fs.promises.writeFile(temporaryPath, snapshot, "utf8");
      await fs.promises.rename(temporaryPath, filePath);
    }).catch((error) => console.error("No se pudo guardar data/rooms.json:", error.message));
    return writeQueue;
  }

  return {
    get(pin) { return rooms.get(pin) || null; },
    has(pin) { return rooms.has(pin); },
    create(pin, html) {
      const room = { html, version: 0, updatedAt: new Date().toISOString() };
      rooms.set(pin, room);
      persist();
      return room;
    },
    update(pin, html) {
      const current = rooms.get(pin);
      if (!current) return null;
      const room = { html, version: current.version + 1, updatedAt: new Date().toISOString() };
      rooms.set(pin, room);
      persist();
      return room;
    },
  };
}

module.exports = { createRoomStore };
