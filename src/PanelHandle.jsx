import { useRef } from "preact/hooks";

export function PanelHandle({ side, value, onChange }) {
  const drag = useRef(null);
  const left = side === "left";
  const direction = left ? 1 : -1;
  const label = left ? "Library panel" : "Video and queue panel";
  const clamp = (n) => Math.max(0, Math.min(100, Math.round(n)));
  function start(e) {
    if (e.button !== 0 || !e.isPrimary) return;
    const panel = e.currentTarget.parentElement.querySelector(left ? "nav" : "aside");
    const width = panel.getBoundingClientRect().width;
    if (!width) return;
    drag.current = { id: e.pointerId, x: e.clientX, width, value };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const distance = (e.clientX - d.x) * direction;
    if (Math.abs(distance) > 3) d.moved = true;
    if (d.moved) onChange(clamp(d.value + (distance * 100) / d.width));
  }
  function finish(e) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (e.type === "pointercancel") onChange(d.value);
    else if (!d.moved) onChange(d.value ? 0 : 100);
    else onChange(d.value + ((e.clientX - d.x) * direction * 100) / d.width < 50 ? 0 : 100);
  }
  function key(e) {
    const values = {
      Home: 0,
      End: 100,
      ArrowLeft: left ? 0 : 100,
      ArrowRight: left ? 100 : 0,
      Enter: value ? 0 : 100,
      " ": value ? 0 : 100,
    };
    if (Object.hasOwn(values, e.key)) {
      e.preventDefault();
      onChange(values[e.key]);
    }
  }
  return (
    <div
      class={"panelHandle " + side}
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      tabIndex={0}
      title={label + " — drag or click to " + (value ? "hide" : "restore")}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={finish}
      onPointerCancel={finish}
      onKeyDown={key}
    />
  );
}
