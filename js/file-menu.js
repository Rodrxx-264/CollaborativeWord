/* ============================================================
   Nombre del documento + menú Archivo (Markdown, PDF, DOCX, imprimir)
   ============================================================ */

const editorEl = document.getElementById("editor");
const docTitleButton = document.getElementById("doc-title-button");
const docTitleText = document.getElementById("doc-title-text");
const docTitleInput = document.getElementById("doc-title-input");
const fileMenu = document.getElementById("file-menu");
const fileMenuTrigger = document.getElementById("file-menu-trigger");
const fileMenuDropdown = document.getElementById("file-menu-dropdown");
const toast = document.getElementById("toast");
const collabTrigger = document.getElementById("collab-trigger");
const collabOverlay = document.getElementById("collab-overlay");
const collabDialog = document.getElementById("collab-dialog");
const collabClose = document.getElementById("collab-close");
const collabLink = document.getElementById("collab-link");
const collabQr = document.getElementById("collab-qr-svg");

const PDF_LIB_URL = "https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js";
const DOCX_LIB_URL = "https://unpkg.com/html-docx-js@0.3.1/dist/html-docx.js";
const TITLE_STORAGE_KEY = "collabdocs:title";
const DEFAULT_DOCUMENT_NAME = docTitleText.textContent.trim() || "Documento sin título";

const storedTitle = readStoredTitle();
let documentName = storedTitle && storedTitle !== "Sin título" ? storedTitle : DEFAULT_DOCUMENT_NAME;
let busy = false;
let toastTimer = null;
const loadedScripts = new Map();

/* ---------- Utilidades ---------- */

function readStoredTitle() {
  try {
    return localStorage.getItem(TITLE_STORAGE_KEY);
  } catch {
    return null;
  }
}

function storeTitle(value) {
  try {
    localStorage.setItem(TITLE_STORAGE_KEY, value);
  } catch {
    /* almacenamiento no disponible */
  }
}

function safeFilename(name) {
  const cleaned = String(name || "documento")
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  return cleaned || "documento";
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => {
    const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
    return map[character];
  });
}

function showToast(message, duration = 2400) {
  if (!toast) return;
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.classList.add("is-visible");
  if (duration > 0) {
    toastTimer = setTimeout(() => toast.classList.remove("is-visible"), duration);
  }
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function loadScript(src) {
  if (loadedScripts.has(src)) return loadedScripts.get(src);

  const promise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      loadedScripts.delete(src);
      reject(new Error(`No se pudo cargar ${src}`));
    };
    document.head.appendChild(script);
  });

  loadedScripts.set(src, promise);
  return promise;
}

/* ---------- Nombre del documento ---------- */

function setDocumentName(name, persist = true) {
  documentName = name || DEFAULT_DOCUMENT_NAME;
  docTitleText.textContent = documentName;
  docTitleInput.value = documentName;
  document.title = documentName;
  docTitleButton.title = `Haz clic para cambiar el nombre: ${documentName}`;
  if (persist) storeTitle(documentName);
}

function startEditingTitle() {
  docTitleInput.value = documentName;
  docTitleButton.hidden = true;
  docTitleInput.hidden = false;
  docTitleInput.focus();
  docTitleInput.select();
}

function finishEditingTitle() {
  const nextName = docTitleInput.value.trim() || DEFAULT_DOCUMENT_NAME;
  setDocumentName(nextName);
  docTitleInput.hidden = true;
  docTitleButton.hidden = false;
  docTitleButton.focus();
}

docTitleButton.addEventListener("click", startEditingTitle);

docTitleInput.addEventListener("blur", finishEditingTitle);

docTitleInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    finishEditingTitle();
  } else if (event.key === "Escape") {
    event.preventDefault();
    docTitleInput.value = documentName;
    finishEditingTitle();
  }
});

/* ---------- Menú Archivo ---------- */

function openFileMenu() {
  fileMenuDropdown.hidden = false;
  fileMenuTrigger.setAttribute("aria-expanded", "true");
}

function closeFileMenu() {
  fileMenuDropdown.hidden = true;
  fileMenuTrigger.setAttribute("aria-expanded", "false");
}

function toggleFileMenu() {
  if (fileMenuDropdown.hidden) {
    openFileMenu();
  } else {
    closeFileMenu();
  }
}

function getMenuItems() {
  return Array.from(fileMenuDropdown.querySelectorAll(".file-menu-item:not(:disabled)"));
}

fileMenuTrigger.addEventListener("click", (event) => {
  event.stopPropagation();
  toggleFileMenu();
});

fileMenuTrigger.addEventListener("keydown", (event) => {
  if (event.key === "ArrowDown") {
    event.preventDefault();
    openFileMenu();
    getMenuItems()[0]?.focus();
  }
});

fileMenuDropdown.addEventListener("keydown", (event) => {
  const items = getMenuItems();
  if (!items.length) return;
  const index = items.indexOf(document.activeElement);

  if (event.key === "ArrowDown") {
    event.preventDefault();
    items[(index + 1) % items.length].focus();
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    items[(index - 1 + items.length) % items.length].focus();
  } else if (event.key === "Home") {
    event.preventDefault();
    items[0].focus();
  } else if (event.key === "End") {
    event.preventDefault();
    items[items.length - 1].focus();
  } else if (event.key === "Escape") {
    event.preventDefault();
    closeFileMenu();
    fileMenuTrigger.focus();
  }
});

document.addEventListener("click", (event) => {
  if (!fileMenu.contains(event.target)) closeFileMenu();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !fileMenuDropdown.hidden) {
    closeFileMenu();
    fileMenuTrigger.focus();
  }
});

/* ---------- Ventana visual de colaboración ---------- */

function drawSampleQr() {
  // Patrón ilustrativo: no codifica una invitación real.
  const cells = new Set();
  let seed = 47291;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const addFinder = (left, top) => {
    for (let y = 0; y < 7; y += 1) {
      for (let x = 0; x < 7; x += 1) {
        if (x === 0 || y === 0 || x === 6 || y === 6 || (x >= 2 && x <= 4 && y >= 2 && y <= 4)) {
          cells.add(`${left + x},${top + y}`);
        }
      }
    }
  };
  addFinder(0, 0);
  addFinder(14, 0);
  addFinder(0, 14);
  for (let y = 0; y < 21; y += 1) {
    for (let x = 0; x < 21; x += 1) {
      const inFinder = (x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12);
      if (!inFinder && random() > 0.52) cells.add(`${x},${y}`);
    }
  }
  collabQr.innerHTML = [...cells].map((cell) => {
    const [x, y] = cell.split(",");
    return `<rect x="${x}" y="${y}" width="1" height="1" rx="0.08"/>`;
  }).join("");
}

function openCollabDialog() {
  closeFileMenu();
  collabOverlay.hidden = false;
  collabClose.focus();
}

function closeCollabDialog() {
  collabOverlay.hidden = true;
  collabTrigger.focus();
}

collabTrigger.addEventListener("click", openCollabDialog);
collabClose.addEventListener("click", closeCollabDialog);
collabOverlay.addEventListener("click", (event) => {
  if (event.target === collabOverlay) closeCollabDialog();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !collabOverlay.hidden) closeCollabDialog();
});

function setBusy(value) {
  busy = value;
  fileMenuDropdown.querySelectorAll(".file-menu-item").forEach((item) => {
    item.disabled = value;
  });
}

/* ---------- Conversión a Markdown ---------- */

function htmlToMarkdown(root) {
  function walk(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      return node.nodeValue.replace(/\u00a0/g, " ");
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return "";

    const tag = node.tagName.toLowerCase();
    const children = () => Array.from(node.childNodes).map(walk).join("");

    // Títulos 7-10 y subtítulo (Markdown solo llega hasta h6)
    if (node.classList.contains("subtitle")) {
      return `\n${children().trim()}\n\n`;
    }
    for (let level = 7; level <= 10; level += 1) {
      if (node.classList.contains(`heading-${level}`)) {
        return `\n###### ${children().trim()}\n\n`;
      }
    }

    switch (tag) {
      case "br":
        return "  \n";

      case "strong":
      case "b": {
        const text = children().trim();
        return text ? `**${text}**` : "";
      }

      case "em":
      case "i": {
        const text = children().trim();
        return text ? `*${text}*` : "";
      }

      case "del":
      case "s":
      case "strike": {
        const text = children().trim();
        return text ? `~~${text}~~` : "";
      }

      case "u": {
        const text = children();
        return text.trim() ? `<u>${text}</u>` : "";
      }

      case "code": {
        const text = children();
        return text.includes("\n") ? `\`\`\`\n${text}\n\`\`\`` : `\`${text}\``;
      }

      case "pre":
        return `\n\`\`\`\n${children().replace(/\n$/, "")}\n\`\`\`\n\n`;

      case "a": {
        const text = children();
        const href = node.getAttribute("href") || "";
        return href ? `[${text}](${href})` : text;
      }

      case "img": {
        const alt = node.getAttribute("alt") || "";
        const src = node.getAttribute("src") || "";
        return src ? `![${alt}](${src})` : "";
      }

      case "h1":
      case "h2":
      case "h3":
      case "h4":
      case "h5":
      case "h6": {
        const level = Number(tag[1]);
        return `\n${"#".repeat(level)} ${children().trim()}\n\n`;
      }

      case "blockquote": {
        const text = children()
          .trim()
          .split("\n")
          .map((line) => `> ${line}`)
          .join("\n");
        return `\n${text}\n\n`;
      }

      case "ul":
      case "ol": {
        const items = Array.from(node.children).filter((child) => child.tagName === "LI");
        const ordered = tag === "ol";
        const start = Number(node.getAttribute("start")) || 1;
        const lines = items.map((item, index) => {
          const content = walk(item)
            .trim()
            .replace(/\n{2,}/g, "\n")
            .replace(/\n/g, "\n  ");
          return ordered ? `${start + index}. ${content}` : `- ${content}`;
        });
        return `\n${lines.join("\n")}\n\n`;
      }

      case "li":
        return children();

      case "hr":
        return "\n---\n\n";

      case "tr": {
        const cells = Array.from(node.children).map((cell) =>
          walk(cell).trim().replace(/\n/g, " ")
        );
        return `| ${cells.join(" | ")} |\n`;
      }

      case "table":
        return `\n${children().trim()}\n\n`;

      case "td":
      case "th":
        return children();

      case "p":
      case "div":
      case "section":
      case "article":
      case "header":
      case "footer": {
        const text = children().trim();
        return text ? `${text}\n\n` : "";
      }

      default:
        return children();
    }
  }

  return walk(root)
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .concat("\n");
}

/* ---------- Exportadores ---------- */

function exportMarkdown() {
  const markdown = htmlToMarkdown(editorEl);
  const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
  downloadBlob(blob, `${safeFilename(documentName)}.md`);
  showToast("Markdown descargado");
}

function buildDocxHtml() {
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>${escapeHtml(documentName)}</title>
<style>
  body { font-family: Arial, Helvetica, sans-serif; font-size: 12pt; line-height: 1.5; color: #171717; }
  h1 { font-size: 22pt; }
  h2 { font-size: 18pt; }
  h3 { font-size: 15pt; }
  h4 { font-size: 13pt; }
  h5 { font-size: 12pt; }
  h6 { font-size: 11pt; }
  .heading-7 { font-size: 11pt; font-weight: bold; }
  .heading-8 { font-size: 10.5pt; font-weight: bold; }
  .heading-9 { font-size: 10pt; font-weight: bold; }
  .heading-10 { font-size: 9.5pt; font-weight: bold; }
  .subtitle { font-size: 12pt; font-style: italic; color: #52525b; }
  blockquote { margin-left: 24pt; color: #52525b; }
  table { border-collapse: collapse; }
  td, th { border: 1px solid #cbd5e1; padding: 4pt; }
</style>
</head>
<body>${editorEl.innerHTML}</body>
</html>`;
}

async function exportDocx() {
  showToast("Generando Word…", 0);
  try {
    await loadScript(DOCX_LIB_URL);
    if (!window.htmlDocx) throw new Error("html-docx-js no está disponible");
    const blob = window.htmlDocx.asBlob(buildDocxHtml());
    downloadBlob(blob, `${safeFilename(documentName)}.docx`);
    showToast("Word (.docx) descargado");
  } catch (error) {
    console.error("Error al generar DOCX:", error);
    try {
      // Alternativa compatible con Word si la librería no carga
      const blob = new Blob(["\ufeff", buildDocxHtml()], {
        type: "application/msword;charset=utf-8",
      });
      downloadBlob(blob, `${safeFilename(documentName)}.doc`);
      showToast("Word (.doc) descargado");
    } catch (fallbackError) {
      console.error("Error al generar DOC:", fallbackError);
      showToast("No se pudo generar el archivo de Word");
    }
  }
}

async function exportPdf() {
  showToast("Generando PDF…", 0);
  try {
    await loadScript(PDF_LIB_URL);
    if (!window.html2pdf) throw new Error("html2pdf no está disponible");

    const wrapper = document.createElement("div");
    wrapper.className = "pdf-export";

    const clone = editorEl.cloneNode(true);
    clone.removeAttribute("id");
    clone.removeAttribute("contenteditable");
    wrapper.appendChild(clone);
    document.body.appendChild(wrapper);

    try {
      await window
        .html2pdf()
        .set({
          margin: [15, 15, 15, 15],
          filename: `${safeFilename(documentName)}.pdf`,
          image: { type: "jpeg", quality: 0.98 },
          html2canvas: { scale: 2, useCORS: true, backgroundColor: "#ffffff" },
          jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
          pagebreak: { mode: ["css", "legacy"] },
        })
        .from(clone)
        .save();
      showToast("PDF descargado");
    } finally {
      wrapper.remove();
    }
  } catch (error) {
    console.error("Error al generar PDF:", error);
    showToast("No se pudo generar el PDF. Abriendo el diálogo de impresión…", 3000);
    window.print();
  }
}

function printDocument() {
  closeFileMenu();
  window.print();
}

/* ---------- Acciones del menú ---------- */

async function runFileAction(action) {
  if (busy) return;
  closeFileMenu();
  setBusy(true);

  try {
    if (action === "markdown") {
      exportMarkdown();
    } else if (action === "pdf") {
      await exportPdf();
    } else if (action === "docx") {
      await exportDocx();
    } else if (action === "print") {
      printDocument();
    }
  } finally {
    setBusy(false);
  }
}

fileMenuDropdown.addEventListener("click", (event) => {
  const item = event.target.closest(".file-menu-item[data-action]");
  if (!item) return;
  runFileAction(item.dataset.action);
});

/* ---------- Inicio ---------- */

setDocumentName(documentName, false);
