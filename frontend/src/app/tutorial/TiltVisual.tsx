const WHITE_KEYS = [0, 1, 2, 3, 4, 5, 6, 7];
const BLACK_KEYS = [0, 1, 3, 4, 5];
const ROW = 5;

/** A laptop, side on, tilting its lid until the camera sees the paper. */
export default function TiltVisual() {
  return (
    <svg
      role="img"
      aria-label="A laptop lid tilts down until its camera sees the paper piano"
      viewBox="0 0 360 196"
      className="ms-tilt"
    >
      <clipPath id="ms-tilt-frame"><rect width="360" height="196" /></clipPath>
      <rect x="0" y="136" width="360" height="60" fill="var(--color-divider-subtle)" />

      <g transform="translate(212 142) skewX(10)">
        <rect width="112" height="46" rx="1" fill="var(--color-white)" stroke="var(--color-control-border)" />
        {WHITE_KEYS.map((i) => (
          <rect key={i} x="20" y={3 + i * ROW} width="72" height={ROW} fill="var(--color-white)" stroke="var(--color-ink)" strokeWidth="0.6" />
        ))}
        {BLACK_KEYS.map((i) => (
          <rect key={i} x="20" y={6.2 + i * ROW} width="43" height="3.4" fill="var(--color-ink)" />
        ))}
        {[[4, 3], [98, 3], [4, 33], [98, 33]].map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="10" height="10" fill="var(--color-ink)" />
        ))}
        <rect className="ms-tilt-seen" x="-3" y="-3" width="118" height="52" rx="4" fill="none" stroke="var(--color-green)" strokeWidth="4" />
      </g>

      <path d="M88 156H188L196 168H80Z" fill="var(--color-ink-muted)" />
      <path d="M80 168H196V173H80Z" fill="var(--color-ink)" />

      <g clipPath="url(#ms-tilt-frame)">
        <g className="ms-tilt-lid">
          <path d="M92 56L420 -78V190Z" fill="var(--color-blue)" fillOpacity="0.2" />
          <rect x="80" y="50" width="9" height="108" rx="3" fill="var(--color-ink)" />
          <circle cx="90" cy="56" r="4.5" fill="var(--color-blue)" />
        </g>
      </g>
    </svg>
  );
}
