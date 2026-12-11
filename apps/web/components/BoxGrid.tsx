/**
 * Box field in the Render manner: a real grid of square cells, each an
 * actual bordered box — not a lines pattern. The field sits flat behind
 * content at a whisper of hairline; on hover a cell warms its border and
 * a small wireframe cube tumbles on every axis in place — its position
 * never moves, so the grid never reflows. Pure CSS, aria-hidden and
 * pointer-inert except as the hover trigger; reduced motion kills the
 * tumble via the global media query.
 */
export function BoxGrid({
  dark = false,
  cell = 72,
  className = '',
}: {
  dark?: boolean;
  cell?: number;
  className?: string;
}) {
  const border = dark ? 'border-white/10' : 'border-sc-neutral-200/70';
  const half = cell / 4; // cube edge = cell/2, face offset = cell/4
  const cube = cell / 2;

  return (
    <div className={`grid ${className}`} aria-hidden="true">
      {Array.from({ length: 120 }, (_, i) => (
        <div
          key={i}
          className={`sc-box-cell relative border ${border} ${dark ? 'bg-white/[0.015]' : 'bg-white/40'}`}
          style={{ width: cell, height: cell }}
        >
          <span
            className="sc-box-cube pointer-events-none absolute left-1/2 top-1/2"
            style={{
              width: cube,
              height: cube,
              marginLeft: -cube / 2,
              marginTop: -cube / 2,
              transformStyle: 'preserve-3d',
              // Per-face offset rides a custom property so the six faces
              // stay concentric whatever the cell size.
              ['--sc-box-half' as string]: `${half}px`,
            }}
          >
            <span className="sc-box-face" data-face="front" />
            <span className="sc-box-face" data-face="back" />
            <span className="sc-box-face" data-face="right" />
            <span className="sc-box-face" data-face="left" />
            <span className="sc-box-face" data-face="top" />
            <span className="sc-box-face" data-face="bottom" />
          </span>
        </div>
      ))}
    </div>
  );
}
