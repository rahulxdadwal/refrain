import {
  Shield,
  AudioLines,
  Maximize,
  FoldHorizontal,
  UnfoldHorizontal,
  Minimize,
  MessageSquareQuote,
  House,
  Heart,
  Clock3,
  ListMusic,
  Plus,
  Search,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat1,
  Volume2,
  VolumeX,
  ArrowUpRight,
  ListPlus,
  Ellipsis,
  Check,
  X,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Menu,
  Music2,
  ArrowDown,
  ArrowUp,
  Sun,
  Moon,
} from "lucide";
const icons = {
  Shield,
  AudioLines,
  Maximize,
  FoldHorizontal,
  UnfoldHorizontal,
  Minimize,
  MessageSquareQuote,
  House,
  Heart,
  Clock3,
  ListMusic,
  Plus,
  Search,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat1,
  Volume2,
  VolumeX,
  ArrowUpRight,
  ListPlus,
  Ellipsis,
  Check,
  X,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Menu,
  Music2,
  ArrowDown,
  ArrowUp,
  Sun,
  Moon,
};
export function Icon({ name, size = 19, filled }) {
  const shape = icons[name];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      {shape.map(([Tag, props]) => (
        <Tag {...props} />
      ))}
    </svg>
  );
}
export function Button({ icon, label, size, filled, children, ...props }) {
  return (
    <button type="button" title={label} aria-label={label} {...props}>
      {icon && <Icon name={icon} size={size} filled={filled} />}
      {children}
    </button>
  );
}
export const art = (song, large = false) =>
  "https://i.ytimg.com/vi/" + song.id + "/" + (large ? "maxresdefault" : "hqdefault") + ".jpg";
// A centered 54px square in a 96×54 frame leaves 21px on each side.
// Only crop when both side bands are flat and end at the square's edges.
function detectSquareCover(img) {
  if (img.naturalWidth === img.naturalHeight) {
    img.dataset.square = "";
    return;
  }
  const canvas = document.createElement("canvas");
  canvas.width = 96;
  canvas.height = 54;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  // hqdefault has an extra black strip above and below the video frame.
  const height = Math.min(img.naturalHeight, (img.naturalWidth * 9) / 16);
  ctx.drawImage(img, 0, (img.naturalHeight - height) / 2, img.naturalWidth, height, 0, 0, 96, 54);
  const { data } = ctx.getImageData(0, 0, 96, 54);
  const differs = (a, b) => [0, 1, 2].some((c) => Math.abs(data[a + c] - data[b + c]) > 12);
  for (const side of [0, 95]) {
    const reference = (96 * 27 + side) * 4;
    let edge = 0;
    const step = side ? -4 : 4;
    for (let y = 2; y < 52; y++) {
      const start = (96 * y + side) * 4;
      for (const x of [2, 10, 19]) {
        if (differs(start + x * step, reference)) return;
      }
      if (differs(start + 22 * step, reference)) edge++;
    }
    if (edge < 10) return;
  }
  img.dataset.square = "";
}

export function Cover({ song, large, album }) {
  function retryCover(img) {
    if (img.src === art(song, true)) img.src = art(song);
    else if (img.src === art(song)) img.src = art(song).replace("hqdefault", "mqdefault");
    else img.hidden = true;
  }
  return (
    <span class="cover">
      <Icon name="Music2" />
      <img
        key={song.id + (large ? "-large" : "")}
        crossOrigin={album ? "anonymous" : undefined}
        onLoad={({ currentTarget: img }) => {
          // YouTube can return a decodable 120×90 placeholder for a missing size.
          if (img.naturalWidth <= 120 && img.naturalHeight <= 90) retryCover(img);
          else if (album) detectSquareCover(img);
        }}
        src={art(song, large)}
        alt=""
        onError={(e) => retryCover(e.currentTarget)}
      />
    </span>
  );
}
export function Label({ song }) {
  return (
    <span class="label">
      <strong>{song.title}</strong>
      <small>{song.artist}</small>
    </span>
  );
}
