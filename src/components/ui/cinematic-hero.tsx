import React, { useEffect, useRef } from 'react'
import { gsap } from 'gsap'
import { cn } from '@/lib/utils'

const INJECTED_STYLES = `
  .cinematic-hero__grain {
    position: absolute; inset: 0; width: 100%; height: 100%;
    pointer-events: none; z-index: 50; opacity: 0.05; mix-blend-mode: overlay;
    background: url('data:image/svg+xml;utf8,<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg"><filter id="noiseFilter"><feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="3" stitchTiles="stitch"/></filter><rect width="100%" height="100%" filter="url(%23noiseFilter)"/></svg>');
  }

  .cinematic-hero__grid {
    background-size: 60px 60px;
    background-image:
      linear-gradient(to right, color-mix(in srgb, var(--color-foreground) 5%, transparent) 1px, transparent 1px),
      linear-gradient(to bottom, color-mix(in srgb, var(--color-foreground) 5%, transparent) 1px, transparent 1px);
    mask-image: radial-gradient(ellipse at center, black 0%, transparent 70%);
    -webkit-mask-image: radial-gradient(ellipse at center, black 0%, transparent 70%);
  }

  .cinematic-hero__text-silver {
    background: linear-gradient(180deg, var(--color-foreground) 0%, color-mix(in srgb, var(--color-foreground) 40%, transparent) 100%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
    transform: translateZ(0);
    filter:
      drop-shadow(0px 10px 20px color-mix(in srgb, var(--color-foreground) 15%, transparent))
      drop-shadow(0px 2px 4px color-mix(in srgb, var(--color-foreground) 10%, transparent));
  }

  .cinematic-hero__text-card-silver {
    background: linear-gradient(180deg, #FFFFFF 0%, #A1A1AA 100%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
    transform: translateZ(0);
    filter:
      drop-shadow(0px 12px 24px rgba(0,0,0,0.8))
      drop-shadow(0px 4px 8px rgba(0,0,0,0.6));
  }

  .cinematic-hero__depth-card {
    background: linear-gradient(145deg, #162C6D 0%, #0A101D 100%);
    box-shadow:
      0 40px 100px -20px rgba(0, 0, 0, 0.9),
      0 20px 40px -20px rgba(0, 0, 0, 0.8),
      inset 0 1px 2px rgba(255, 255, 255, 0.2),
      inset 0 -2px 4px rgba(0, 0, 0, 0.8);
    border: 1px solid rgba(255, 255, 255, 0.04);
    position: relative;
  }

  .cinematic-hero__card-sheen {
    position: absolute; inset: 0; border-radius: inherit; pointer-events: none; z-index: 50;
    background: radial-gradient(800px circle at var(--mouse-x, 50%) var(--mouse-y, 50%), rgba(255,255,255,0.06) 0%, transparent 40%);
    mix-blend-mode: screen; transition: opacity 0.3s ease;
  }

  .cinematic-hero__slide {
    visibility: hidden;
    will-change: transform, opacity, filter;
  }
`

export type CoreValueSlide = { title: string; subtitle?: string }

export interface CinematicHeroProps extends React.HTMLAttributes<HTMLDivElement> {
  slides: CoreValueSlide[]
  brandName?: string
  brandTag?: string
  slideDurationMs?: number
  onIntroComplete?: () => void
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function CinematicHero({
  slides,
  brandName = 'NEXT',
  brandTag = 'nextventures.io',
  slideDurationMs = 1200,
  onIntroComplete,
  className,
  ...props
}: CinematicHeroProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mainCardRef = useRef<HTMLDivElement>(null)
  const slideRefs = useRef<(HTMLDivElement | null)[]>([])
  const endStateRef = useRef<HTMLDivElement>(null)
  const requestRef = useRef<number>(0)

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!mainCardRef.current) return

      cancelAnimationFrame(requestRef.current)
      requestRef.current = requestAnimationFrame(() => {
        const rect = mainCardRef.current!.getBoundingClientRect()
        mainCardRef.current!.style.setProperty('--mouse-x', `${e.clientX - rect.left}px`)
        mainCardRef.current!.style.setProperty('--mouse-y', `${e.clientY - rect.top}px`)
      })
    }

    window.addEventListener('mousemove', handleMouseMove)
    return () => {
      window.removeEventListener('mousemove', handleMouseMove)
      cancelAnimationFrame(requestRef.current)
    }
  }, [])

  useEffect(() => {
    if (!containerRef.current || slides.length === 0) return

    const reduced = prefersReducedMotion()
    const slideEls = slideRefs.current.filter(Boolean) as HTMLDivElement[]
    const endEl = endStateRef.current

    if (reduced) {
      slideEls.forEach((el) => gsap.set(el, { autoAlpha: 0 }))
      if (endEl) gsap.set(endEl, { autoAlpha: 1 })
      onIntroComplete?.()
      return
    }

    const ctx = gsap.context(() => {
      gsap.set(slideEls, { autoAlpha: 0, y: 48, scale: 0.92, filter: 'blur(16px)' })
      if (endEl) gsap.set(endEl, { autoAlpha: 0, scale: 0.95 })

      const tl = gsap.timeline({
        onComplete: () => {
          onIntroComplete?.()
        },
      })

      const enterDur = slideDurationMs / 1000 * 0.35
      const holdDur = slideDurationMs / 1000 * 0.45
      const exitDur = slideDurationMs / 1000 * 0.2

      slideEls.forEach((el, i) => {
        tl.to(el, {
          autoAlpha: 1,
          y: 0,
          scale: 1,
          filter: 'blur(0px)',
          duration: enterDur,
          ease: 'expo.out',
        })
        tl.to(el, { duration: holdDur })
        tl.to(el, {
          autoAlpha: 0,
          y: -32,
          scale: 0.96,
          filter: 'blur(12px)',
          duration: exitDur,
          ease: 'power2.in',
        })
        if (i < slideEls.length - 1) {
          tl.set(el, { visibility: 'hidden' })
        }
      })

      if (endEl) {
        tl.set(slideEls, { autoAlpha: 0, visibility: 'hidden' })
        tl.to(endEl, {
          autoAlpha: 1,
          scale: 1,
          duration: 1.2,
          ease: 'expo.out',
        })
      }
    }, containerRef)

    return () => ctx.revert()
  }, [slides, slideDurationMs, onIntroComplete])

  return (
    <div
      ref={containerRef}
      className={cn(
        'relative w-full h-full overflow-hidden flex items-center justify-center bg-background text-foreground font-sans antialiased',
        className,
      )}
      {...props}
    >
      <style dangerouslySetInnerHTML={{ __html: INJECTED_STYLES }} />
      <div className="cinematic-hero__grain" aria-hidden="true" />
      <div
        className="cinematic-hero__grid absolute inset-0 z-0 pointer-events-none opacity-50"
        aria-hidden="true"
      />

      <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none px-6">
        <div
          ref={mainCardRef}
          className="cinematic-hero__depth-card relative w-full max-w-4xl min-h-[280px] md:min-h-[340px] rounded-[32px] md:rounded-[40px] flex items-center justify-center overflow-hidden"
        >
          <div className="cinematic-hero__card-sheen" aria-hidden="true" />

          <div className="relative z-10 w-full h-full min-h-[200px] px-6 md:px-12 py-10 text-center">
            {slides.map((slide, i) => (
              <div
                key={`${slide.title}-${i}`}
                ref={(el) => {
                  slideRefs.current[i] = el
                }}
                className="cinematic-hero__slide absolute inset-0 flex flex-col items-center justify-center px-4"
                aria-hidden={true}
              >
                <h2 className="cinematic-hero__text-card-silver text-2xl md:text-4xl lg:text-5xl font-bold tracking-tight mb-3 md:mb-4">
                  {slide.title}
                </h2>
                {slide.subtitle && (
                  <p className="text-blue-100/70 text-sm md:text-base lg:text-lg max-w-xl leading-relaxed font-normal">
                    {slide.subtitle}
                  </p>
                )}
              </div>
            ))}

            <div
              ref={endStateRef}
              className="cinematic-hero__slide absolute inset-0 flex flex-col items-center justify-center px-4"
            >
              <p className="text-blue-200/60 text-xs md:text-sm uppercase tracking-[0.2em] font-semibold mb-3">
                {brandTag}
              </p>
              <h2 className="cinematic-hero__text-card-silver text-5xl md:text-7xl lg:text-8xl font-black uppercase tracking-tighter mb-4">
                {brandName}
              </h2>
              <p className="text-blue-100/60 text-sm md:text-base max-w-md leading-relaxed">
                Building World-Class Tools for Traders Worldwide.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
