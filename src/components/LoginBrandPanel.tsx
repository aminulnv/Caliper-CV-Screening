import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { gsap } from 'gsap'
import type { CoreValueSlide } from '@/components/ui/cinematic-hero'
import { assets } from '@/config/assets'

type LoginBrandPanelProps = {
  slides: CoreValueSlide[]
  slideDurationMs?: number
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function LoginBrandPanel({ slides, slideDurationMs = 2600 }: LoginBrandPanelProps) {
  const stageRef = useRef<HTMLDivElement>(null)
  const slideRefs = useRef<(HTMLDivElement | null)[]>([])
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!stageRef.current || slides.length === 0) return

    const reduced = prefersReducedMotion()
    const slideEls = slideRefs.current.filter(Boolean) as HTMLDivElement[]
    const endEl = endRef.current

    if (reduced) {
      slideEls.forEach((el) => gsap.set(el, { autoAlpha: 0, visibility: 'hidden' }))
      if (endEl) gsap.set(endEl, { autoAlpha: 1, visibility: 'visible', y: 0, filter: 'blur(0px)' })
      return
    }

    const ctx = gsap.context(() => {
      gsap.set(slideEls, {
        autoAlpha: 0,
        y: 14,
        scale: 0.985,
        filter: 'blur(6px)',
        visibility: 'visible',
      })
      if (endEl) {
        gsap.set(endEl, {
          autoAlpha: 0,
          y: 12,
          scale: 0.99,
          filter: 'blur(4px)',
          visibility: 'visible',
        })
      }

      const tl = gsap.timeline()
      const totalSec = slideDurationMs / 1000
      const enterDur = totalSec * 0.42
      const holdDur = totalSec * 0.48
      const exitDur = totalSec * 0.38
      const crossfadeOverlap = exitDur * 0.55

      slideEls.forEach((el, i) => {
        const enterAt = i === 0 ? 0 : `-=${crossfadeOverlap}`

        tl.to(
          el,
          {
            autoAlpha: 1,
            y: 0,
            scale: 1,
            filter: 'blur(0px)',
            duration: enterDur,
            ease: 'power2.out',
          },
          enterAt,
        )
        tl.to(el, { duration: holdDur })
        tl.to(el, {
          autoAlpha: 0,
          y: -10,
          scale: 0.992,
          filter: 'blur(5px)',
          duration: exitDur,
          ease: 'power2.inOut',
        })
        if (i < slideEls.length - 1) {
          tl.set(el, { visibility: 'hidden' })
        }
      })

      if (endEl) {
        tl.set(slideEls, { autoAlpha: 0, visibility: 'hidden' })
        tl.to(endEl, {
          autoAlpha: 1,
          y: 0,
          scale: 1,
          filter: 'blur(0px)',
          duration: 1.65,
          ease: 'power2.out',
        })
      }
    }, stageRef)

    return () => ctx.revert()
  }, [slides, slideDurationMs])

  return (
    <div className="login-split__brand-inner">
      <div className="login-split__logo">
        <img src={assets.logoUrl} alt="" aria-hidden />
      </div>
      <p className="login-split__eyebrow">NEXT Ventures · Internal hiring</p>

      <div className="login-split__values-stage" ref={stageRef}>
        {slides.map((slide, i) => (
          <div
            key={`${slide.title}-${i}`}
            ref={(el) => {
              slideRefs.current[i] = el
            }}
            className="login-split__values-slide"
            aria-hidden={true}
          >
            <h1 className="login-split__title login-split__values-title">{slide.title}</h1>
            {slide.subtitle && (
              <p className="login-split__lead login-split__values-lead">{slide.subtitle}</p>
            )}
          </div>
        ))}

        <div ref={endRef} className="login-split__values-slide login-split__values-end">
          <h1 className="login-split__title">Caliper</h1>
          <p className="login-split__lead">
            Screen CVs against your criteria and shortlist with a clear score spectrum.
          </p>
          <p className="login-split__org">
            <span className="login-split__org-label">We are NEXT</span>
            <span className="login-split__org-url">nextventures.io</span>
          </p>
          <Link to="/" className="login-split__home-link">
            Back to product overview
          </Link>
        </div>
      </div>
    </div>
  )
}
