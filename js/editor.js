const editor = document.getElementById("editor");
const toolbar = document.querySelector(".toolbar");
const textTypeSelect = document.getElementById("text-type");
const fontFamilySelect = document.getElementById("font-family");
const fontSizeInput = document.getElementById("font-size");
const fontSizeDecrease = document.getElementById("font-size-decrease");
const fontSizeIncrease = document.getElementById("font-size-increase");
const lineHeightSelect = document.getElementById("line-height");
const textColorInput = document.getElementById("text-color");
const highlightColorInput = document.getElementById("highlight-color");
const textColorBar = document.getElementById("text-color-bar");
const highlightColorBar = document.getElementById("highlight-color-bar");
const toolbarPrint = document.getElementById("toolbar-print");
const formatButtons = document.querySelectorAll(".toolbar button[data-cmd]");

// Comandos cuyo estado activo se puede reflejar en la barra
const stateCommands = [
  "bold",
  "italic",
  "underline",
  "strikeThrough",
  "justifyLeft",
  "justifyCenter",
  "justifyRight",
  "justifyFull",
  "insertUnorderedList",
  "insertOrderedList",
];

const MIN_FONT_SIZE = 8;
const MAX_FONT_SIZE = 96;
const DEFAULT_FONT_SIZE = 16;
const LEGACY_FONT_SIZES = { 1: 10, 2: 13, 3: 16, 4: 18, 5: 24, 6: 32, 7: 48 };
const CUSTOM_TEXT_TYPES = {
  h7: "heading-7",
  h8: "heading-8",
  h9: "heading-9",
  h10: "heading-10",
  subtitle: "subtitle",
};
const CUSTOM_TEXT_CLASSES = Object.values(CUSTOM_TEXT_TYPES);

let savedRange = null;
let pendingFontSize = null;
let pendingFontSnapshot = null;

function isInsideEditor(node) {
  return Boolean(node && editor.contains(node));
}

function saveSelection() {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return;
  if (isInsideEditor(selection.anchorNode)) {
    savedRange = selection.getRangeAt(0).cloneRange();
  }
}

function restoreSelection() {
  if (!savedRange) return;
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(savedRange);
}

function runCommand(command, value = null) {
  editor.focus();
  restoreSelection();
  document.execCommand(command, false, value);
  saveSelection();
  syncToolbarState();
}

/* ---------- Tamaño de letra (±1 px) ---------- */

function clampFontSize(value) {
  const number = Number(value);
  const fallback =
    value === "" || value === null || !Number.isFinite(number) ? DEFAULT_FONT_SIZE : number;
  return Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, Math.round(fallback)));
}

function getSelectedFontSize() {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return null;

  let node = selection.anchorNode;
  if (!node) return null;
  if (node.nodeType === Node.TEXT_NODE) node = node.parentElement;
  if (!node || !isInsideEditor(node)) return null;

  const size = parseFloat(window.getComputedStyle(node).fontSize);
  return Number.isFinite(size) ? Math.round(size) : null;
}

function updateFontSizeButtons() {
  const value = Number(fontSizeInput.value) || DEFAULT_FONT_SIZE;
  fontSizeDecrease.disabled = value <= MIN_FONT_SIZE;
  fontSizeIncrease.disabled = value >= MAX_FONT_SIZE;
}

// Convierte los nodos que acaba de crear execCommand a un tamaño en píxeles
function convertNewFontNodes(size, snapshot) {
  editor.querySelectorAll('font[size="7"]').forEach((element) => {
    const previous = snapshot.get(element);
    const current = `${element.getAttribute("size") || ""}|${element.style.fontSize || ""}`;
    if (previous === undefined || previous !== current) {
      element.removeAttribute("size");
      element.style.fontSize = `${size}px`;
    }
  });

  editor.querySelectorAll('span[style*="font-size"]').forEach((element) => {
    const previous = snapshot.get(element);
    const current = `${element.getAttribute("size") || ""}|${element.style.fontSize || ""}`;
    if (previous !== undefined && previous === current) return;

    const cssSize = element.style.fontSize;
    if (cssSize === "xxx-large" || cssSize === "-webkit-xxx-large" || cssSize === "48px") {
      element.style.fontSize = `${size}px`;
    }
  });
}

function applyFontSize(value) {
  const size = clampFontSize(value);
  fontSizeInput.value = String(size);
  updateFontSizeButtons();

  editor.focus();
  restoreSelection();

  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return;

  const collapsed = selection.getRangeAt(0).collapsed;

  // Guardamos el estado actual para distinguir los nodos nuevos
  const snapshot = new Map();
  editor.querySelectorAll('font[size], span[style*="font-size"]').forEach((element) => {
    snapshot.set(
      element,
      `${element.getAttribute("size") || ""}|${element.style.fontSize || ""}`
    );
  });

  // execCommand solo acepta 1-7; usamos el 7 como marcador temporal
  try {
    document.execCommand("fontSize", false, "7");
  } catch {
    return;
  }

  if (collapsed) {
    // Con el cursor (sin selección) el nodo aparece al escribir
    pendingFontSize = size;
    pendingFontSnapshot = snapshot;
    return;
  }

  convertNewFontNodes(size, snapshot);
  saveSelection();
  syncToolbarState();
}

function commitPendingFontSize() {
  if (pendingFontSize === null) return;

  const size = pendingFontSize;
  const snapshot = pendingFontSnapshot || new Map();
  pendingFontSize = null;
  pendingFontSnapshot = null;

  convertNewFontNodes(size, snapshot);
  saveSelection();
  syncToolbarState();
}

function stepFontSize(delta) {
  const selected = getSelectedFontSize();
  const base = selected ?? (Number(fontSizeInput.value) || DEFAULT_FONT_SIZE);
  applyFontSize(base + delta);
}

/* ---------- Tipo de texto (Normal, Títulos y Subtítulo) ---------- */

function resolveTextType(value) {
  if (CUSTOM_TEXT_TYPES[value]) {
    return { tag: "p", className: CUSTOM_TEXT_TYPES[value] };
  }
  if (/^h[1-6]$/.test(value)) {
    return { tag: value, className: null };
  }
  return { tag: "p", className: null };
}

function getSelectedBlocks() {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return [];

  const range = selection.getRangeAt(0);
  if (!isInsideEditor(range.startContainer) && !isInsideEditor(range.endContainer)) {
    return [];
  }

  const selector = "p, div, li, h1, h2, h3, h4, h5, h6, blockquote";
  const blocks = Array.from(editor.querySelectorAll(selector)).filter((block) =>
    range.intersectsNode(block)
  );

  if (blocks.length === 0) {
    const current = getCurrentBlock();
    if (current) blocks.push(current);
  }

  // Quedarse solo con los bloques más internos
  return blocks.filter(
    (block) => !blocks.some((other) => other !== block && block.contains(other))
  );
}

function applyTextType(value) {
  editor.focus();
  restoreSelection();

  const config = resolveTextType(value);

  try {
    document.execCommand("formatBlock", false, `<${config.tag}>`);
  } catch {
    return;
  }

  getSelectedBlocks().forEach((block) => {
    block.classList.remove(...CUSTOM_TEXT_CLASSES);
    if (config.className) block.classList.add(config.className);
  });

  saveSelection();
  syncToolbarState();
}

function getCurrentTextType() {
  const block = getCurrentBlock();
  if (!block) return "p";

  const tag = block.tagName.toLowerCase();
  if (/^h[1-6]$/.test(tag)) return tag;

  for (const [type, className] of Object.entries(CUSTOM_TEXT_TYPES)) {
    if (block.classList.contains(className)) return type;
  }

  return "p";
}

// Convierte los tamaños antiguos (font size="1".."7") a píxeles
function migrateLegacyFontSizes() {
  editor.querySelectorAll("font[size]").forEach((element) => {
    const pixels = LEGACY_FONT_SIZES[element.getAttribute("size")];
    if (pixels) element.style.fontSize = `${pixels}px`;
    element.removeAttribute("size");
  });
}

function syncToolbarState() {
  formatButtons.forEach((button) => {
    const command = button.dataset.cmd;
    if (!stateCommands.includes(command)) return;

    let active = false;
    try {
      active = document.queryCommandState(command);
    } catch {
      active = false;
    }

    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });

  if (document.activeElement === editor) {
    const selectedSize = getSelectedFontSize();
    if (selectedSize !== null) {
      fontSizeInput.value = String(clampFontSize(selectedSize));
    }
    textTypeSelect.value = getCurrentTextType();
  }
  updateFontSizeButtons();
}

// Evita que al pulsar un botón se pierda la selección del editor
toolbar.addEventListener("mousedown", (event) => {
  if (event.target.closest("button")) {
    event.preventDefault();
  }
});

formatButtons.forEach((button) => {
  button.addEventListener("click", () => {
    runCommand(button.dataset.cmd);
  });
});

textTypeSelect.addEventListener("change", () => {
  applyTextType(textTypeSelect.value);
});

fontFamilySelect.addEventListener("change", () => {
  runCommand("fontName", fontFamilySelect.value);
  // Vista previa de la fuente elegida en el propio selector
  fontFamilySelect.style.fontFamily = fontFamilySelect.value;
});

fontSizeInput.addEventListener("change", () => {
  applyFontSize(fontSizeInput.value);
});

fontSizeInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    applyFontSize(fontSizeInput.value);
    fontSizeInput.blur();
  } else if (event.key === "Escape") {
    event.preventDefault();
    const selected = getSelectedFontSize();
    if (selected !== null) fontSizeInput.value = String(selected);
    fontSizeInput.blur();
  }
});

fontSizeDecrease.addEventListener("click", () => stepFontSize(-1));
fontSizeIncrease.addEventListener("click", () => stepFontSize(1));

if (toolbarPrint) {
  toolbarPrint.addEventListener("click", () => window.print());
}

editor.addEventListener("input", commitPendingFontSize);

textColorInput.addEventListener("input", () => {
  textColorBar.style.background = textColorInput.value;
  runCommand("foreColor", textColorInput.value);
});

highlightColorInput.addEventListener("input", () => {
  highlightColorBar.style.background = highlightColorInput.value;
  // styleWithCSS hace que el resaltado funcione de forma consistente
  try {
    document.execCommand("styleWithCSS", false, true);
  } catch {
    /* noop */
  }
  runCommand("hiliteColor", highlightColorInput.value);
});

function getCurrentBlock() {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return null;

  let node = selection.anchorNode;
  if (!node) return null;

  if (node.nodeType === Node.TEXT_NODE) {
    node = node.parentElement;
  }

  while (node && node !== editor) {
    if (["P", "DIV", "LI", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE"].includes(node.tagName)) {
      return node;
    }
    node = node.parentElement;
  }

  return null;
}

function applyLineHeight(value) {
  editor.focus();
  const block = getCurrentBlock();

  if (block) {
    block.style.lineHeight = value;
    return;
  }

  // Si el texto aún no está envuelto en un bloque, envolvemos la selección actual
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return;

  const range = selection.getRangeAt(0);
  const wrapper = document.createElement("div");
  wrapper.style.lineHeight = value;

  try {
    range.surroundContents(wrapper);
    selection.removeAllRanges();
    const newRange = document.createRange();
    newRange.selectNodeContents(wrapper);
    newRange.collapse(false);
    selection.addRange(newRange);
  } catch {
    editor.style.lineHeight = value;
  }
}

if (lineHeightSelect) {
  lineHeightSelect.addEventListener("change", () => {
    applyLineHeight(lineHeightSelect.value);
  });
}

// Mantiene los botones activos sincronizados con la posición del cursor
document.addEventListener("selectionchange", () => {
  saveSelection();
  syncToolbarState();
});

editor.addEventListener("keyup", syncToolbarState);
editor.addEventListener("mouseup", syncToolbarState);

migrateLegacyFontSizes();
updateFontSizeButtons();
