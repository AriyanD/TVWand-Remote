interface IconProps {
  name: string;
  size?: number;
  className?: string;
}

/** Material Symbols (Outlined) glyph, referenced by ligature name. */
export function Icon({ name, size = 20, className }: IconProps) {
  return (
    <span
      className={`material-symbols-outlined ${className ?? ''}`}
      style={{ fontSize: size }}
      aria-hidden="true"
    >
      {name}
    </span>
  );
}
