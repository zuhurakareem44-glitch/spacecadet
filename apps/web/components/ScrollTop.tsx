'use client';

/**
 * Guaranteed scroll-to-top on navigation.
 *
 * Next.js normally restores scroll on back-navigation, but with
 * `scroll-behavior: smooth` on <html> the automatic jump to the top of a
 * NEW page animates through ~any depth and often stops short (the user
 * lands part-way down the next page). This component forces an instant,
 * verified jump: on every pathname change it scrolls to (0,0) with
 * behavior:'instant', waits a frame, and re-asserts — guaranteeing the
 * viewport ACTUALLY reaches the top. Hash navigation is respected: a
 * link like /space#saved scrolls to its section instead.
 */
import { useEffect } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

function scrollToTopInstant(): void {
  const scroller = document.scrollingElement ?? document.documentElement;
  scroller.scrollTop = 0;
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  document.body.scrollTop = 0;
  document.documentElement.scrollTop = 0;
}

export function ScrollTop() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const hash = window.location.hash;
    if (hash) {
      // Hash target: let the browser/anchor semantics handle it, but ensure
      // it settles after the new page paints.
      const id = decodeURIComponent(hash.slice(1));
      const raf = requestAnimationFrame(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: 'auto', block: 'start' });
      });
      return () => cancelAnimationFrame(raf);
    }

    scrollToTopInstant();
    // Re-assert after layout settles: fonts/images/lazy chunks can shift
    // the page between the first jump and first paint, leaving the
    // viewport stranded part-way down. One extra frame + a short timer
    // covers both.
    const raf = requestAnimationFrame(scrollToTopInstant);
    const timer = window.setTimeout(scrollToTopInstant, 60);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [pathname, searchParams]);

  return null;
}
