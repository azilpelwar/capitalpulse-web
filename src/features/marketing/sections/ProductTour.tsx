import { useEffect, useRef, useState } from 'react';
import { Eyebrow, btnPrimaryClass, sectionClass } from '@/features/marketing/publicUi';

const LOOP_SRC = '/media/capitalpulse-loop.mp4';
const TOUR_SRC = '/media/capitalpulse-tour.mp4';
const CAPTIONS_SRC = '/media/capitalpulse-tour.en.vtt';
const POSTER_SRC = '/media/capitalpulse-tour-poster.jpg';

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/**
 * Landing "Product tour": a silent ~30s loop of real app screens plays inline;
 * "Watch the full tour" (or clicking the loop itself) swaps the same player to the
 * narrated ~90s tour with controls and captions.
 */
export function ProductTour() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [mode, setMode] = useState<'loop' | 'tour'>('loop');
  const [reducedMotion] = useState(prefersReducedMotion);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || mode !== 'tour') return;
    video.muted = false;
    video.currentTime = 0;
    // play() can reject if the browser blocks audio; the controls stay usable.
    void video.play()?.catch(() => {});
  }, [mode]);

  const isTour = mode === 'tour';

  return (
    <section id="product-tour" aria-labelledby="product-tour-title" className={`${sectionClass} scroll-mt-6 pb-20`}>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <Eyebrow>Product tour</Eyebrow>
          <h2
            id="product-tour-title"
            className="m-0 mt-2.5 text-pretty text-[26px] font-medium leading-tight tracking-[-0.01em] sm:text-[30px]"
          >
            See CapitalPulse in under 90 seconds
          </h2>
          <p className="m-0 mt-2.5 max-w-[560px] text-[15px] leading-[1.6] text-cp-muted">
            Recorded from the live app with a real portfolio: multi-currency totals, the net-worth
            chart, holdings, read-only broker connections, and the AI assistant.
          </p>
        </div>
        {!isTour && (
          <button type="button" onClick={() => setMode('tour')} className={`${btnPrimaryClass} w-full sm:w-auto`}>
            <span aria-hidden="true">▶</span> Watch the full tour
          </button>
        )}
      </div>

      <div className="relative aspect-video overflow-hidden rounded-cp-lg border border-cp-border bg-cp-card">
        <video
          key={mode}
          ref={videoRef}
          data-testid="product-tour-video"
          src={isTour ? TOUR_SRC : LOOP_SRC}
          poster={POSTER_SRC}
          muted={!isTour}
          loop={!isTour}
          autoPlay={!isTour && !reducedMotion}
          controls={isTour || reducedMotion}
          playsInline
          preload={isTour ? 'auto' : 'metadata'}
          aria-label={
            isTour
              ? 'CapitalPulse product tour with narration'
              : 'Silent preview of CapitalPulse: overview, currency switch, net-worth chart, holdings and AI chat'
          }
          className="block h-full w-full bg-cp-canvas object-cover"
        >
          {isTour && <track kind="captions" src={CAPTIONS_SRC} srcLang="en" label="English" />}
        </video>
        {!isTour && (
          <button
            type="button"
            data-testid="product-tour-overlay"
            aria-label="Play the tour with sound"
            onClick={() => setMode('tour')}
            className="group absolute inset-0 flex h-full w-full cursor-pointer items-center justify-center border-0 bg-transparent p-0"
          >
            <span
              aria-hidden="true"
              className="flex h-16 w-16 items-center justify-center rounded-full bg-cp-text pl-1 text-2xl text-cp-card opacity-60 transition-opacity duration-200 group-hover:opacity-80 group-focus-visible:opacity-80"
            >
              ▶
            </span>
          </button>
        )}
      </div>
    </section>
  );
}
