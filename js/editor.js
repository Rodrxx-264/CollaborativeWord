const editor = document.getElementById("editor");
const fontFamilySelect = document.getElementById("font-family");
const fonstSizeSelect = document.getElementById("font-size");
const textColorInput = document.getElementById("text-color");
const formatButtons = document.querySelectorAll(".toolbar button[data-cmd]");

function runCommand(command, value = null) {
  editor.focus();
  document.execCommand(command, false, value);
}

formatButtons.forEach((button) => {
  button.addEventListener("click", () => {
    runCommand(button.dataset.cmd);
  });
});

fontFamilySelect.addEventListener("change", () => {
  runCommand("fontName", fontFamilySelect.value);
});

fontFamilySelect.addEventListener("change", () => {
  runCommand("fontSize", fonstSizeSelect.value);
});

textColorInput.addEventListener("input", () => {
  runCommand("foreColor", textColorInput.value);
});
