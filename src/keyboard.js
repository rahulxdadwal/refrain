// YouTube's capture listeners see the shadow host instead of the focused input.
// Stop player shortcuts while typing in Refrain text fields without cancelling
// native text insertion, IME composition, paste, cursor movement, or form keys.
const nonTextInput = /^(?:range|checkbox|radio|button|submit|reset|file|color|image|hidden)$/i;

function isTextEditor(field) {
  if (!field || field.getRootNode?.().host?.id !== "refrain") return false;
  if (field.isContentEditable) return true;
  if (field.matches?.("textarea")) return true;
  return Boolean(field.matches?.("input") && !nonTextInput.test(field.type || "text"));
}

function keepTyping(event) {
  const field = event.composedPath?.()[0];
  if (!isTextEditor(field)) return;
  const composing = Boolean(event.isComposing || event.keyCode === 229);
  if (!composing) {
    if (event.key === "Escape" || event.key === "Tab" || event.key === "Enter") return;
    if ((event.metaKey || event.ctrlKey) && !event.altKey) return;
  }
  event.stopImmediatePropagation();
}

for (const type of ["keydown", "keypress", "keyup"]) {
  window.addEventListener(type, keepTyping, true);
}
