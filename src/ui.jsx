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
export function Cover({ song, large }) {
  return (
    <span class="cover">
      <Icon name="Music2" />
      <img
        key={song.id}
        src={art(song, large)}
        alt=""
        onError={(e) => {
          const img = e.currentTarget;
          if (large && img.src !== art(song)) img.src = art(song);
          else img.hidden = true;
        }}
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
