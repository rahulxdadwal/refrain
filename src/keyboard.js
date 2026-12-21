// YouTube's capture listeners see the shadow host instead of the focused input.
// Keep Space local without cancelling the browser's native text insertion.
function keepTyping(event) {
  if (event.key !== " " && event.code !== "Space") return;
  const field = event.composedPath()[0];
  if (
    field?.getRootNode?.().host?.id === "refrain" &&
    (field.matches("input, textarea") || field.isContentEditable)
  ) {
    event.stopImmediatePropagation();
  }
}

for (const type of ["keydown", "keypress", "keyup"]) {
  window.addEventListener(type, keepTyping, true);
}
