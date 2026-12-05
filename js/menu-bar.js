(() => {
  const editor = document.getElementById("editor");
  const menuBar = document.querySelector(".menu-bar");
  const imageInput = document.getElementById("image-file-input");

  function closeMenus() {
    menuBar.querySelectorAll(".menu-bar-trigger").forEach((trigger) => trigger.setAttribute("aria-expanded", "false"));
  }
  menuBar.querySelectorAll(".menu-bar-item").forEach((item) => {
    const trigger = item.querySelector(".menu-bar-trigger");
    trigger.addEventListener("click", (event) => {
      event.stopPropagation();
      const open = trigger.getAttribute("aria-expanded") === "true";
      closeMenus();
      trigger.setAttribute("aria-expanded", String(!open));
    });
  });
  document.addEventListener("click", (event) => { if (!menuBar.contains(event.target)) closeMenus(); });
  document.addEventListener("keydown", (event) => { if (event.key === "Escape") closeMenus(); });

  menuBar.querySelectorAll("[data-action]").forEach((button) => button.addEventListener("click", () => {
    const legacy = document.querySelector(`#file-menu-dropdown [data-action="${button.dataset.action}"]`);
    legacy?.click();
    closeMenus();
  }));

  menuBar.querySelectorAll("[data-edit]").forEach((button) => button.addEventListener("click", async () => {
    const action = button.dataset.edit;
    editor.focus();
    if (action === "copy") document.execCommand("copy");
    if (action === "paste") {
      try { editor.ownerDocument.execCommand("paste"); } catch { /* permisos del navegador */ }
    }
    if (action === "pastePlain") {
      try {
        const text = await navigator.clipboard.readText();
        document.execCommand("insertText", false, text);
      } catch { /* permisos del navegador */ }
    }
    if (action === "selectAll") document.execCommand("selectAll");
    closeMenus();
  }));

  menuBar.querySelector("[data-insert=\"image\"]").addEventListener("click", () => { imageInput.click(); closeMenus(); });
  imageInput.addEventListener("change", () => {
    const file = imageInput.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      editor.focus();
      document.execCommand("insertHTML", false, `<img src="${reader.result}" alt="${file.name.replace(/[&<>\"]/g, "")}" style="max-width:100%;height:auto;">`);
    };
    reader.readAsDataURL(file);
    imageInput.value = "";
  });

  menuBar.querySelectorAll("[data-page-size]").forEach((button) => button.addEventListener("click", () => {
    editor.dataset.pageSize = button.dataset.pageSize;
    editor.classList.remove("page-letter", "page-legal", "page-a4", "page-a5", "page-executive", "page-tabloid");
    editor.classList.add(`page-${button.dataset.pageSize}`);
    window.dispatchEvent(new CustomEvent("page-size-changed", { detail: { size: button.dataset.pageSize, orientation: editor.dataset.orientation || "portrait" } }));
    closeMenus();
  }));
})();
