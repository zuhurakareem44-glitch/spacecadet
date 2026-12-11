'use client';

/**
 * Hero dimensional geometry: CSS-3D cuboids, wireframe rings and a
 * perspective floor grid, lit lime→emerald→forest. Pure transform
 * animation (GPU-composited), pointer-reactive on fine pointers via
 * rAF-throttled handlers, and completely inert to input — the layer is
 * aria-hidden and pointer-events-none, sitting behind the headline/search.
 *
 * Reduced motion: CSS kills the loops; JS skips pointer tracking.
 */
import { useEffect, useRef } from 'react';
import { BoxGrid } from './BoxGrid';

type Face = 'front' | 'back' | 'right' | 'left' | 'top' | 'bottom';

const FACE_TRANSFORMS: Record<Face, string> = {
  front: 'translateZ(calc(var(--d) / 2))',
  back: 'rotateY(180deg) translateZ(calc(var(--d) / 2))',
  right: 'rotateY(90deg) translateZ(calc(var(--d) / 2))',
  left: 'rotateY(-90deg) translateZ(calc(var(--d) / 2))',
  top: 'rotateX(90deg) translateZ(calc(var(--d) / 2))',
  bottom: 'rotateX(-90deg) translateZ(calc(var(--d) / 2))',
};

function Cuboid({
  d,
  fill,
  delay = '0s',
}: {
  d: number;
  fill: 'wire' | 'lime' | 'emerald' | 'forest' | 'ink';
  delay?: string;
}) {
  const styles: Record<string, React.CSSProperties> = {
    wire: { border: '1px solid rgba(21,155,99,0.55)', background: 'rgba(197,243,107,0.06)' },
    lime: { background: 'linear-gradient(140deg, rgba(197,243,107,0.95), rgba(119,207,91,0.75))' },
    emerald: { background: 'linear-gradient(140deg, rgba(21,155,99,0.9), rgba(7,92,59,0.8))' },
    forest: { background: 'linear-gradient(140deg, rgba(7,92,59,0.95), rgba(5,64,42,0.9))' },
    ink: { background: 'linear-gradient(140deg, rgba(17,21,18,0.95), rgba(8,13,10,0.9))' },
  };
  const faces: Face[] = ['front', 'back', 'right', 'left', 'top', 'bottom'];
  return (
    <div
      className="sc-hero-bob absolute left-1/2 top-1/2"
      style={{ width: d, height: d, marginLeft: -d / 2, marginTop: -d / 2, transformStyle: 'preserve-3d', animationDelay: delay }}
    >
      <div className="sc-hero-spin absolute inset-0" style={{ transformStyle: 'preserve-3d', ['--d' as string]: `${d}px` }}>
        {faces.map((f) => (
          <div
            key={f}
            className="absolute inset-0"
            style={{ transform: FACE_TRANSFORMS[f], ...styles[fill] }}
          />
        ))}
      </div>
    </div>
  );
}

function Ring({ size, delay }: { size: number; delay: string }) {
  return (
    <div
      className="absolute left-1/2 top-1/2 rounded-full"
      style={{
        width: size,
        height: size,
        marginLeft: -size / 2,
        marginTop: -size / 2,
        border: '1px dashed rgba(21,155,99,0.45)',
        transform: 'rotateX(72deg)',
        animationDelay: delay,
      }}
      aria-hidden="true"
    />
  );
}

export function HeroGeometry() {
  const sceneRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const targetRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

    const host = scene.parentElement;
    if (!host) return;

    function onMove(e: PointerEvent) {
      const r = host!.getBoundingClientRect();
      targetRef.current = {
        x: ((e.clientX - r.left) / r.width - 0.5) * 2,
        y: ((e.clientY - r.top) / r.height - 0.5) * 2,
      };
      if (rafRef.current === null) {
        rafRef.current = requestAnimationFrame(() => {
          rafRef.current = null;
          const { x, y } = targetRef.current;
          if (scene) {
            scene.style.transform = `translate3d(${x * 14}px, ${y * 10}px, 0) rotateX(${y * -4}deg) rotateY(${x * 6}deg)`;
          }
        });
      }
    }
    function onLeave() {
      targetRef.current = { x: 0, y: 0 };
      if (scene) scene.style.transform = '';
    }

    host.addEventListener('pointermove', onMove);
    host.addEventListener('pointerleave', onLeave);
    return () => {
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerleave', onLeave);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {/* Real box field in the Render manner: square bordered cells,
          flat behind the hero, on plain white. Content sits on its own
          panel above it; cells are hover targets only. */}
      <div
        className="absolute inset-0 overflow-hidden"
        style={{
          maskImage: 'linear-gradient(to bottom, transparent 0%, black 18%, black 78%, transparent 100%)',
          WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, black 18%, black 78%, transparent 100%)',
        }}
      >
        <BoxGrid className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" />
      </div>
      {/* Whisper of green — barely-there tint, never a wash */}
      <div
        aria-hidden="true"
        className="absolute left-1/2 top-[16%] h-72 w-[42rem] max-w-[90vw] -translate-x-1/2 rounded-full"
        style={{ background: 'radial-gradient(ellipse at center, rgba(197,243,107,0.10) 0%, rgba(119,207,91,0.04) 45%, transparent 72%)' }}
      />

      {/* 3D scene — right weighted on desktop, centred backdrop on mobile */}
      <div
        ref={sceneRef}
        className="absolute inset-0 transition-transform duration-300 ease-out will-change-transform"
        style={{ perspective: '1100px', transformStyle: 'preserve-3d' }}
      >
        {/* Main cluster — inset from the right edge so rings never clip;
            on mobile it tucks into the top-right corner, clear of the type */}
        <div className="absolute right-[10%] top-[6%] scale-[0.45] opacity-70 sm:right-[15%] sm:top-[30%] sm:scale-100 sm:opacity-100" style={{ transformStyle: 'preserve-3d' }}>
          <Cuboid d={132} fill="wire" />
          <Cuboid d={80} fill="lime" delay="0.8s" />
          <Cuboid d={46} fill="emerald" delay="1.6s" />
        </div>
        {/* Secondary cluster — low right, clear of all copy */}
        <div className="absolute bottom-[6%] right-[23%] hidden lg:block" style={{ transformStyle: 'preserve-3d' }}>
          <Cuboid d={62} fill="forest" delay="1.2s" />
          <Cuboid d={30} fill="lime" delay="2s" />
        </div>
        {/* Small accent */}
        <div className="absolute right-[26%] top-[13%] hidden md:block" style={{ transformStyle: 'preserve-3d' }}>
          <Cuboid d={26} fill="ink" delay="2.4s" />
        </div>
        {/* Orbit rings around the main cluster */}
        <div className="absolute right-[10%] top-[6%] scale-[0.45] opacity-70 sm:right-[15%] sm:top-[30%] sm:scale-100 sm:opacity-100" style={{ transformStyle: 'preserve-3d' }}>
          <Ring size={240} delay="0s" />
          <Ring size={320} delay="0.6s" />
        </div>
      </div>

      {/* Bottom fade so the geometry never fights the section below */}
      <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-white/70 to-transparent" />
    </div>
  );
}
