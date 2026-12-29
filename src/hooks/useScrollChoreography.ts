"use client";

import { useCallback, useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  FINE_POINTER_QUERY,
  PORTRAIT_PHONE_QUERY,
  REDUCED_MOTION_QUERY,
  TOUCH_OR_MOBILE_QUERY,
  WIDE_JOURNEY_QUERY,
} from "./useMediaQuery";

const DESKTOP_SCRUB_QUERY = "(min-width: 1024px) and (pointer: fine)";

export interface ScrollChoreographyControls {
  readonly startIntro: () => void;
  readonly scrollToHash: (hash: string) => void;
  readonly refreshTriggers: () => void;
}

export function useScrollChoreography(): ScrollChoreographyControls {
  const introRef = useRef<gsap.core.Timeline | null>(null);
  const introStartedRef = useRef(false);

  useEffect(() => {
    const reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY).matches;
    if (reducedMotion) {
      return;
    }

    gsap.registerPlugin(ScrollTrigger);
    ScrollTrigger.config({ ignoreMobileResize: true, limitCallbacks: true });

    const isTouchOrMobile = window.matchMedia(TOUCH_OR_MOBILE_QUERY).matches;
    const pointerCleanups: Array<() => void> = [];

    const setPageHiddenAttr = (hidden: boolean) => {
      if (hidden) {
        document.documentElement.dataset.pageHidden = "true";
      } else {
        delete document.documentElement.dataset.pageHidden;
      }
    };
    const onGlobalVisibility = () => setPageHiddenAttr(document.hidden);
    const onGlobalPageHide = () => setPageHiddenAttr(true);
    const onGlobalPageShow = () => setPageHiddenAttr(document.hidden);
    document.addEventListener("visibilitychange", onGlobalVisibility);
    window.addEventListener("pagehide", onGlobalPageHide, { passive: true });
    window.addEventListener("pageshow", onGlobalPageShow, { passive: true });
    pointerCleanups.push(() => {
      document.removeEventListener("visibilitychange", onGlobalVisibility);
      window.removeEventListener("pagehide", onGlobalPageHide);
      window.removeEventListener("pageshow", onGlobalPageShow);
      delete document.documentElement.dataset.pageHidden;
    });

    const ctx = gsap.context(() => {
      const isPortrait = window.matchMedia(PORTRAIT_PHONE_QUERY).matches;
      const sliceOffsets = isPortrait
        ? [-34, 28, -24, 38, -20]
        : [-64, 52, -44, 68, -36];
      const wordStage = document.querySelector<HTMLElement>("[data-hero-wordstage]");

      const intro = gsap.timeline({ paused: true });

      intro
        .set("[data-hero-giant], [data-hero-tick]", { opacity: 0 }, 0)
        .set("[data-hero-slices]", { opacity: 1, display: "block" }, 0)
        .fromTo(
          "[data-hero-slice]",
          {
            x: (index: number) => sliceOffsets[index] ?? 0,
            opacity: 0,
            force3D: true,
          },
          {
            keyframes: [
              {
                x: (index: number) => -(sliceOffsets[index] ?? 0) * 0.22,
                opacity: 1,
                duration: 0.23,
              },
              {
                x: 0,
                opacity: 1,
                duration: 0.15,
              },
            ],
            stagger: 0.02,
            ease: "steps(5)",
            force3D: true,
          },
          0.02
        )
        .set("[data-hero-giant], [data-hero-tick]", { opacity: 1, clearProps: "opacity" }, 0.49)
        .set("[data-hero-slices]", { display: "none", opacity: 0 }, 0.49)
        .call(
          () => {
            if (wordStage) {
              wordStage.dataset.sheen = "play";
            }
          },
          [],
          0.49
        )
        .fromTo(
          "[data-anchor='hero'] picture",
          {
            opacity: 0,
            filter: "brightness(1.5) contrast(0.78)",
          },
          {
            opacity: 1,
            filter: "brightness(1) contrast(1)",
            duration: 0.44,
            ease: "power2.out",
            clearProps: "filter,opacity",
          },
          0.06
        )
        .fromTo(
          "[data-hero-echo]",
          {
            xPercent: (index: number) => (index ? 6 : -6),
            opacity: 0,
            force3D: true,
          },
          {
            xPercent: 0,
            opacity: 1,
            duration: 0.52,
            stagger: 0.06,
            ease: "power3.out",
            force3D: true,
            clearProps: "transform,opacity",
          },
          0.16
        )
        .fromTo(
          "[data-kicker-lead-line]",
          { scaleX: 0, transformOrigin: "100% 50%" },
          { scaleX: 1, duration: 0.48, ease: "power3.out", clearProps: "transform" },
          0.2
        )
        .fromTo(
          "[data-hero-kicker] i:not([data-kicker-lead-line])",
          { scaleX: 0, transformOrigin: "0 50%" },
          { scaleX: 1, duration: 0.48, ease: "power3.out", clearProps: "transform" },
          0.2
        )
        .fromTo(
          "[data-hero-kicker] b, [data-hero-kicker] small",
          { opacity: 0, y: 10, force3D: true },
          {
            opacity: 1,
            y: 0,
            duration: 0.52,
            stagger: 0.05,
            ease: "power4.out",
            force3D: true,
            clearProps: "transform,opacity",
          },
          0.24
        )
        .fromTo(
          "[data-main-nav]",
          { opacity: 0 },
          {
            opacity: 1,
            duration: 0.54,
            ease: "power3.out",
            clearProps: "opacity",
          },
          0.36
        )
        .fromTo(
          "[data-hero-intro] > div",
          { y: 12, opacity: 0, force3D: true },
          {
            y: 0,
            opacity: 1,
            duration: 0.62,
            ease: "power4.out",
            force3D: true,
            clearProps: "transform,opacity",
          },
          0.52
        );

      if (!isPortrait) {
        intro
          .fromTo(
            "[data-hero-hcopy]",
            { y: 18, opacity: 0, force3D: true },
            {
              y: 0,
              opacity: 1,
              duration: 0.62,
              ease: "power4.out",
              force3D: true,
              clearProps: "transform,opacity",
            },
            0.48
          )
          .fromTo(
            "[data-hero-hcopy] > div",
            { y: 10, opacity: 0, force3D: true },
            {
              y: 0,
              opacity: 1,
              duration: 0.5,
              stagger: 0.055,
              ease: "power3.out",
              force3D: true,
              clearProps: "transform,opacity",
            },
            0.56
          )
          .fromTo(
            "[data-hero-count]",
            { y: 20, opacity: 0, force3D: true },
            {
              y: 0,
              opacity: 1,
              duration: 0.64,
              ease: "power4.out",
              force3D: true,
              clearProps: "transform,opacity",
            },
            0.62
          );
      }

      introRef.current = intro;
      if (introStartedRef.current) {
        intro.play();
      }

      const revealY = isTouchOrMobile ? 14 : 22;
      const revealDuration = isTouchOrMobile ? 0.56 : 0.78;
      const revealStart = isTouchOrMobile ? "top 95%" : "top 91%";

      // Headings: word-by-word upward mask reveal (lightweight once: true)
      document.querySelectorAll<HTMLElement>("h2.title").forEach((heading) => {
        const spans = heading.querySelectorAll<HTMLElement>(".w > span");
        if (spans.length === 0) return;
        gsap.from(spans, {
          yPercent: isTouchOrMobile ? 48 : 82,
          opacity: 0,
          duration: isTouchOrMobile ? 0.58 : 0.85,
          ease: "power4.out",
          stagger: isTouchOrMobile ? 0.035 : 0.055,
          force3D: true,
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: heading,
            start: isTouchOrMobile ? "top 94%" : "top 87%",
            once: true,
          },
        });
      });

      // Rise-in blocks (excluding sticky cards)
      document.querySelectorAll<HTMLElement>("[data-rise]").forEach((el) => {
        if (window.getComputedStyle(el).position === "sticky") return;
        gsap.from(el, {
          y: revealY,
          opacity: 0,
          duration: revealDuration,
          ease: "power4.out",
          force3D: true,
          clearProps: "transform,opacity",
          scrollTrigger: { trigger: el, start: revealStart, once: true },
        });
      });

      // Animated counters
      document.querySelectorAll<HTMLElement>("[data-count]").forEach((el) => {
        const target = Number(el.dataset.count ?? 0);
        const state = { value: 0 };
        gsap.to(state, {
          value: target,
          duration: isTouchOrMobile ? 0.9 : 1.4,
          ease: "power3.out",
          onUpdate: () => {
            el.textContent = String(Math.round(state.value)).padStart(2, "0");
          },
          scrollTrigger: {
            trigger: el,
            start: isTouchOrMobile ? "top 95%" : "top 92%",
            once: true,
          },
        });
      });

      // Stats items entrance (restrained architectural settle)
      const statsRow = document.querySelector<HTMLElement>("[data-stats]");
      if (statsRow) {
        gsap.from("[data-stats] li", {
          y: isTouchOrMobile ? 14 : 20,
          opacity: 0,
          stagger: 0.06,
          duration: isTouchOrMobile ? 0.52 : 0.75,
          ease: "power4.out",
          force3D: true,
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: statsRow,
            start: isTouchOrMobile ? "top 95%" : "top 90%",
            once: true,
          },
        });
      }

      // Partner card inner elements entrance
      const partnerCard = document.querySelector<HTMLElement>("[data-partner-card]");
      if (partnerCard) {
        const parts = partnerCard.querySelectorAll<HTMLElement>(
          ".label, h3, [data-partner-row]"
        );
        gsap.from(parts, {
          y: isTouchOrMobile ? 14 : 20,
          opacity: 0,
          duration: isTouchOrMobile ? 0.56 : 0.78,
          ease: "power4.out",
          stagger: isTouchOrMobile ? 0.05 : 0.08,
          force3D: true,
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: partnerCard,
            start: isTouchOrMobile ? "top 92%" : "top 78%",
            once: true,
          },
        });
      }

      // Marquee scroll velocity & direction (no velocity boost on touch/mobile)
      const marqueeEl = document.querySelector<HTMLElement>("[data-marquee]");
      const marqueeTrack = document.querySelector<HTMLElement>("[data-marquee-track]");
      if (marqueeEl && marqueeTrack) {
        let x = 0;
        let dir = -1;
        let boost = 0;
        let half = 0;
        let active = false;

        const tickMarquee = () => {
          if (!active || document.hidden) return;
          half = half || marqueeTrack.scrollWidth / 2;
          x += dir * (0.8 + boost);
          boost *= 0.93;
          if (x < -half) x += half;
          if (x > 0) x -= half;
          marqueeTrack.style.transform = `translate3d(${x}px,0,0)`;
        };

        let marqueeSuspended = false;
        const syncMarqueeTicker = () => {
          if (active && !document.hidden && !marqueeSuspended) {
            gsap.ticker.add(tickMarquee);
          } else {
            gsap.ticker.remove(tickMarquee);
          }
        };

        ScrollTrigger.create({
          trigger: marqueeEl,
          start: "top bottom",
          end: "bottom top",
          onToggle: (self) => {
            active = self.isActive;
            syncMarqueeTicker();
          },
          onUpdate: (self) => {
            if (isTouchOrMobile) return;
            dir = self.direction > 0 ? -1 : 1;
            boost = Math.min(14, Math.abs(self.getVelocity()) / 160);
          },
        });

        const onMarqueeVisibility = () => {
          marqueeSuspended = document.hidden;
          syncMarqueeTicker();
        };
        const onMarqueePageHide = () => {
          marqueeSuspended = true;
          syncMarqueeTicker();
        };
        const onMarqueePageShow = () => {
          marqueeSuspended = document.hidden;
          syncMarqueeTicker();
        };
        const resetHalf = () => {
          half = 0;
        };
        document.addEventListener("visibilitychange", onMarqueeVisibility);
        window.addEventListener("pagehide", onMarqueePageHide, { passive: true });
        window.addEventListener("pageshow", onMarqueePageShow, { passive: true });
        window.addEventListener("resize", resetHalf, { passive: true });
        pointerCleanups.push(() => {
          document.removeEventListener("visibilitychange", onMarqueeVisibility);
          window.removeEventListener("pagehide", onMarqueePageHide);
          window.removeEventListener("pageshow", onMarqueePageShow);
          window.removeEventListener("resize", resetHalf);
          gsap.ticker.remove(tickMarquee);
        });
      }

      // Responsive matchMedia choreography
      const mm = gsap.matchMedia();

      // Desktop-only scrubbed, scale-zoom, and sticky-sheet choreography
      mm.add(DESKTOP_SCRUB_QUERY, () => {
        document
          .querySelectorAll<HTMLElement>("h2.title em")
          .forEach((em) => {
            const spans = em.querySelectorAll<HTMLElement>(".w > span");
            if (spans.length === 0) return;
            gsap.fromTo(
              spans,
              { opacity: 0.18 },
              {
                opacity: 1,
                stagger: 0.15,
                ease: "none",
                scrollTrigger: {
                  trigger: em,
                  start: "top 80%",
                  end: "top 45%",
                  scrub: true,
                },
              }
            );
          });

        const statementP = document.querySelector<HTMLElement>("[data-statement-p]");
        if (statementP) {
          const wordSpans = statementP.querySelectorAll<HTMLElement>("[data-statement-word]");
          gsap.fromTo(
            wordSpans,
            { opacity: 0.13 },
            {
              opacity: 1,
              ease: "none",
              stagger: 0.1,
              scrollTrigger: {
                trigger: statementP,
                start: "top 82%",
                end: "bottom 52%",
                scrub: true,
              },
            }
          );
        }

        const drift = (
          target: Element | string,
          from: gsap.TweenVars,
          to: gsap.TweenVars,
          trigger: Element | string
        ) =>
          gsap.fromTo(target, from, {
            ...to,
            ease: "none",
            scrollTrigger: {
              trigger,
              start: "top bottom",
              end: "bottom top",
              scrub: true,
              invalidateOnRefresh: true,
            },
          });

        const ctaStage = document.querySelector<HTMLElement>("[data-cta-stage]");
        const ctaSection = ctaStage ?? document.querySelector<HTMLElement>("#registration");
        const ctaRun = document.querySelector<HTMLElement>("[data-cta-run]");

        if (ctaSection && ctaRun) {
          gsap.fromTo(
            ctaRun,
            { xPercent: 2, force3D: true },
            {
              xPercent: -18,
              force3D: true,
              ease: "none",
              scrollTrigger: {
                trigger: ctaSection,
                start: "top bottom",
                end: "bottom top",
                scrub: true,
                invalidateOnRefresh: true,
              },
            }
          );
        }

        document.querySelectorAll<HTMLElement>(".bgword").forEach((word) => {
          const sec = word.closest("section");
          if (sec) {
            drift(
              word,
              { x: 0, y: 90, force3D: true },
              { x: 0, y: -40, force3D: true },
              sec
            );
          }
        });

        if (partnerCard) {
          gsap.fromTo(
            partnerCard,
            { scale: 0.92 },
            {
              scale: 1,
              ease: "none",
              scrollTrigger: {
                trigger: partnerCard,
                start: "top bottom",
                end: "top 45%",
                scrub: true,
              },
            }
          );
        }
      });

      mm.add(`${DESKTOP_SCRUB_QUERY} and (min-height: 540px)`, () => {
        const ctaStage = document.querySelector<HTMLElement>("[data-cta-stage]");
        const ctaSurface = document.querySelector<HTMLElement>("[data-cta-surface]");
        const ctaFocal = document.querySelector<HTMLElement>("[data-cta-focal]");
        const faqSheet = document.querySelector<HTMLElement>("[data-faq-sheet]");

        if (ctaStage && ctaFocal) {
          gsap.fromTo(
            ctaFocal,
            { y: 28, scale: 0.97, opacity: 0.78, force3D: true },
            {
              y: 0,
              scale: 1,
              opacity: 1,
              force3D: true,
              ease: "none",
              scrollTrigger: {
                trigger: ctaStage,
                start: "top 88%",
                end: "top 6%",
                scrub: true,
                invalidateOnRefresh: true,
              },
            }
          );
        }

        if (faqSheet) {
          gsap.fromTo(
            faqSheet,
            { y: 44, opacity: 0.86, force3D: true },
            {
              y: 0,
              opacity: 1,
              force3D: true,
              ease: "none",
              immediateRender: false,
              scrollTrigger: {
                trigger: faqSheet,
                start: "top bottom",
                end: "top 32%",
                scrub: true,
                invalidateOnRefresh: true,
              },
            }
          );
        }

        if (ctaSurface && faqSheet) {
          gsap.fromTo(
            ctaSurface,
            { scale: 1, opacity: 1, yPercent: 0, force3D: true },
            {
              scale: 0.965,
              opacity: 0.72,
              yPercent: -2,
              force3D: true,
              ease: "none",
              immediateRender: false,
              scrollTrigger: {
                trigger: faqSheet,
                start: "top bottom",
                end: "top top",
                scrub: true,
                invalidateOnRefresh: true,
                onUpdate: (self) => {
                  const nextPe = self.progress >= 0.99 ? "none" : "";
                  if (ctaSurface.style.pointerEvents !== nextPe) {
                    ctaSurface.style.pointerEvents = nextPe;
                  }
                },
                onLeaveBack: () => {
                  if (ctaSurface.style.pointerEvents !== "") {
                    ctaSurface.style.pointerEvents = "";
                  }
                },
                onRefresh: (self) => {
                  const nextPe = self.progress >= 0.99 ? "none" : "";
                  if (ctaSurface.style.pointerEvents !== nextPe) {
                    ctaSurface.style.pointerEvents = nextPe;
                  }
                },
              },
            }
          );

          return () => {
            ctaSurface.style.pointerEvents = "";
          };
        }
      });

      mm.add(WIDE_JOURNEY_QUERY, () => {
        const heroTrigger = {
          trigger: "#home",
          start: "top top",
          end: "bottom top",
          scrub: true,
          invalidateOnRefresh: true,
        };
        gsap.fromTo(
          "[data-hero-lock]",
          { y: 0, opacity: 1 },
          {
            y: () => window.innerHeight * 0.2,
            opacity: 0,
            ease: "none",
            immediateRender: false,
            scrollTrigger: { ...heroTrigger, end: "bottom 25%", invalidateOnRefresh: true },
          }
        );
        gsap.utils.toArray<HTMLElement>("[data-hero-echo]").forEach((el, index) => {
          gsap.fromTo(
            el,
            { x: 0 },
            {
              x: () => (index ? 1 : -1) * window.innerWidth * 0.22,
              ease: "none",
              immediateRender: false,
              scrollTrigger: heroTrigger,
            }
          );
        });
        gsap.fromTo(
          "[data-hero-hcopy], [data-hero-count]",
          { autoAlpha: 1, y: 0 },
          {
            autoAlpha: 0,
            y: -50,
            ease: "none",
            immediateRender: false,
            scrollTrigger: {
              trigger: "#home",
              start: "top -2%",
              end: "+=30%",
              scrub: true,
              invalidateOnRefresh: true,
            },
          }
        );

        return () => {
          gsap.set("[data-hero-hcopy], [data-hero-count]", {
            clearProps: "opacity,visibility,transform",
          });
        };
      });

      mm.add(`(min-aspect-ratio:6/5) and ${DESKTOP_SCRUB_QUERY}`, () => {
        gsap.fromTo(
          "[data-guide-dragon]",
          { yPercent: 9, scale: 1.12 },
          {
            yPercent: -7,
            scale: 1,
            ease: "none",
            scrollTrigger: {
              trigger: "#guideline",
              start: "top bottom",
              end: "bottom top",
              scrub: true,
            },
          }
        );
        gsap.fromTo(
          "[data-guide-beast]",
          { opacity: 0.35, yPercent: 6, force3D: true },
          {
            opacity: 1,
            yPercent: 0,
            force3D: true,
            ease: "none",
            scrollTrigger: {
              trigger: "[data-guide-wrap]",
              start: "top 92%",
              end: "top 40%",
              scrub: true,
            },
          }
        );
      });

      mm.add(PORTRAIT_PHONE_QUERY, () => {
        if (!intro.progress()) {
          intro
            .fromTo(
              "[data-hero-mloop] p",
              {
                xPercent: (index: number) => (index ? 6 : -6),
                opacity: 0,
                force3D: true,
              },
              {
                xPercent: 0,
                opacity: 1,
                duration: 0.52,
                stagger: 0.06,
                ease: "power3.out",
                force3D: true,
                clearProps: "transform,opacity",
              },
              0.16
            )
            .fromTo(
              "[data-hero-console]",
              { y: 16, opacity: 0, force3D: true },
              {
                y: 0,
                opacity: 1,
                duration: 0.64,
                ease: "power4.out",
                force3D: true,
                clearProps: "transform,opacity",
              },
              0.48
            );
        }

        if (isTouchOrMobile) {
          gsap.fromTo(
            "[data-hero-mloop]",
            { opacity: 1, y: 0, force3D: true },
            {
              opacity: 0,
              y: -20,
              ease: "none",
              force3D: true,
              immediateRender: false,
              scrollTrigger: {
                trigger: "[data-hero-first]",
                start: "top top",
                end: "bottom 35%",
                scrub: true,
              },
            }
          );
          gsap.fromTo(
            "[data-hero-lock]",
            { y: 0, opacity: 1, force3D: true },
            {
              y: -18,
              opacity: 0.25,
              ease: "none",
              force3D: true,
              immediateRender: false,
              scrollTrigger: {
                trigger: "[data-hero-first]",
                start: "top top",
                end: "bottom 35%",
                scrub: true,
              },
            }
          );
        } else {
          gsap.fromTo(
            "[data-guide-dragon]",
            { scale: 1.08 },
            {
              scale: 1,
              ease: "none",
              scrollTrigger: {
                trigger: "[data-guide-wrap]",
                start: "top bottom",
                end: "top top",
                scrub: 0.6,
              },
            }
          );

          const firstTrigger = {
            trigger: "[data-hero-first]",
            start: "top top",
            end: "bottom top",
            scrub: 0.4,
          };
          gsap.fromTo(
            "[data-hero-lock]",
            { y: 0, opacity: 1 },
            { y: 90, opacity: 0.1, ease: "none", immediateRender: false, scrollTrigger: firstTrigger }
          );
          gsap.fromTo(
            "[data-hero-mloop]",
            { y: 0 },
            { y: -50, ease: "none", immediateRender: false, scrollTrigger: firstTrigger }
          );

          document.querySelectorAll<HTMLElement>(".ico").forEach((iconEl) => {
            gsap.from(iconEl, {
              rotate: -90,
              scale: 0.3,
              duration: 0.9,
              ease: "expo.out",
              scrollTrigger: { trigger: iconEl, start: "top 88%", once: true },
            });
          });

          gsap.fromTo(
            ".solo .anchor",
            { scale: 0.82 },
            {
              scale: 1,
              transformOrigin: "50% 100%",
              ease: "none",
              scrollTrigger: {
                trigger: ".solo",
                start: "top bottom",
                end: "bottom 55%",
                scrub: 0.5,
              },
            }
          );
        }

        gsap.from("[data-hero-org] img", {
          y: isTouchOrMobile ? 10 : 14,
          opacity: 0,
          duration: isTouchOrMobile ? 0.52 : 0.72,
          ease: "power4.out",
          force3D: true,
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: "[data-hero-org]",
            start: isTouchOrMobile ? "top 95%" : "top 92%",
            once: true,
          },
        });
      });

      // Mobile & tablet: restore main's section/scroll choreography with GPU-only transforms
      mm.add(TOUCH_OR_MOBILE_QUERY, () => {
        document.querySelectorAll<HTMLElement>("h2.title em").forEach((em) => {
          const spans = em.querySelectorAll<HTMLElement>(".w > span");
          if (spans.length === 0) return;
          gsap.fromTo(
            spans,
            { opacity: 0.22 },
            {
              opacity: 1,
              duration: 0.6,
              stagger: 0.08,
              ease: "power2.out",
              clearProps: "opacity",
              scrollTrigger: {
                trigger: em,
                start: "top 90%",
                once: true,
              },
            }
          );
        });

        // Mobile sticky dragon watermark stays pure CSS (opacity controlled in GuidelinesSection.module.css).

        const ctaFocal = document.querySelector<HTMLElement>("[data-cta-focal]");
        if (ctaFocal) {
          gsap.fromTo(
            ctaFocal,
            { y: 14, opacity: 0, force3D: true },
            {
              y: 0,
              opacity: 1,
              duration: 0.56,
              ease: "power4.out",
              force3D: true,
              clearProps: "transform,opacity",
              scrollTrigger: {
                trigger: ctaFocal,
                start: "top 90%",
                once: true,
              },
            }
          );
        }

        const ctaSection = document.querySelector<HTMLElement>("#registration");
        const ctaRun = document.querySelector<HTMLElement>("[data-cta-run]");
        if (ctaSection && ctaRun) {
          gsap.fromTo(
            ctaRun,
            { xPercent: 4, force3D: true },
            {
              xPercent: -10,
              force3D: true,
              ease: "none",
              scrollTrigger: {
                trigger: ctaSection,
                start: "top bottom",
                end: "bottom top",
                scrub: true,
              },
            }
          );
        }

        const soloAnchor = document.querySelector<HTMLElement>(".solo .anchor");
        if (soloAnchor) {
          gsap.fromTo(
            soloAnchor,
            { y: 14, opacity: 0, force3D: true },
            {
              y: 0,
              opacity: 1,
              duration: 0.56,
              ease: "power4.out",
              force3D: true,
              clearProps: "transform,opacity",
              scrollTrigger: {
                trigger: soloAnchor,
                start: "top 92%",
                once: true,
              },
            }
          );
        }

        document.querySelectorAll<HTMLElement>(".ico").forEach((iconEl) => {
          gsap.fromTo(
            iconEl,
            { scale: 0.9, opacity: 0, force3D: true },
            {
              scale: 1,
              opacity: 1,
              duration: 0.56,
              ease: "power4.out",
              force3D: true,
              clearProps: "transform,opacity",
              scrollTrigger: {
                trigger: iconEl,
                start: "top 92%",
                once: true,
              },
            }
          );
        });
      });
    });

    // Pointer depth on fine pointers (clean up listeners on unmount)
    if (window.matchMedia(FINE_POINTER_QUERY).matches) {
      const partnerCard = document.querySelector<HTMLElement>("[data-partner-card]");
      const braceEl = document.querySelector<HTMLElement>("[data-partner-brace]");
      if (partnerCard && braceEl) {
        const qx = gsap.quickTo(braceEl, "x", { duration: 0.9, ease: "power3.out" });
        const qy = gsap.quickTo(braceEl, "y", { duration: 0.9, ease: "power3.out" });
        const onPartnerMove = (event: PointerEvent) => {
          const rect = partnerCard.getBoundingClientRect();
          qx(((event.clientX - rect.left) / rect.width) * -26 + 13);
          qy(((event.clientY - rect.top) / rect.height) * -18 + 9);
        };
        partnerCard.addEventListener("pointermove", onPartnerMove, { passive: true });
        pointerCleanups.push(() => partnerCard.removeEventListener("pointermove", onPartnerMove));
      }

      const boundButtons = new WeakSet<HTMLElement>();
      const bindButtonSpotlight = (btn: HTMLElement) => {
        if (
          boundButtons.has(btn) ||
          btn.getAttribute("aria-disabled") === "true" ||
          (btn as HTMLButtonElement).disabled
        ) {
          return;
        }
        boundButtons.add(btn);
        const onMove = (event: PointerEvent) => {
          const rect = btn.getBoundingClientRect();
          const x = event.clientX - rect.left;
          const y = event.clientY - rect.top;
          btn.style.setProperty("--btn-mx", `${x.toFixed(1)}px`);
          btn.style.setProperty("--btn-my", `${y.toFixed(1)}px`);
        };
        const onLeave = () => {
          btn.style.setProperty("--btn-mx", "50%");
          btn.style.setProperty("--btn-my", "50%");
        };
        btn.addEventListener("pointermove", onMove, { passive: true });
        btn.addEventListener("pointerleave", onLeave, { passive: true });
        btn.addEventListener("pointercancel", onLeave, { passive: true });
        pointerCleanups.push(() => {
          btn.removeEventListener("pointermove", onMove);
          btn.removeEventListener("pointerleave", onLeave);
          btn.removeEventListener("pointercancel", onLeave);
        });
      };

      document
        .querySelectorAll<HTMLElement>(".btn:not([aria-disabled='true']):not(:disabled)")
        .forEach(bindButtonSpotlight);

      const onPointerOver = (event: PointerEvent) => {
        const target = event.target as HTMLElement | null;
        const btn = target?.closest?.(".btn") as HTMLElement | null;
        if (btn) bindButtonSpotlight(btn);
      };
      document.addEventListener("pointerover", onPointerOver, { passive: true });
      pointerCleanups.push(() => document.removeEventListener("pointerover", onPointerOver));
    }

    const onRefresh = () => {
      ScrollTrigger.refresh();
    };
    let lastWidth = window.innerWidth;
    let resizeTimer: number | null = null;
    const scheduleResizeRefresh = () => {
      const nextWidth = window.innerWidth;
      if (
        window.matchMedia(TOUCH_OR_MOBILE_QUERY).matches &&
        Math.abs(nextWidth - lastWidth) < 2
      ) {
        return;
      }
      lastWidth = nextWidth;
      if (resizeTimer !== null) {
        window.clearTimeout(resizeTimer);
      }
      resizeTimer = window.setTimeout(() => {
        resizeTimer = null;
        ScrollTrigger.refresh();
      }, 140);
    };
    const onOrientationChange = () => {
      lastWidth = window.innerWidth;
      if (resizeTimer !== null) {
        window.clearTimeout(resizeTimer);
      }
      resizeTimer = window.setTimeout(() => {
        resizeTimer = null;
        lastWidth = window.innerWidth;
        ScrollTrigger.refresh();
      }, 180);
    };

    window.addEventListener("resize", scheduleResizeRefresh, { passive: true });
    window.addEventListener("orientationchange", onOrientationChange, {
      passive: true,
    });
    document.fonts?.ready.then(onRefresh);
    window.addEventListener("load", onRefresh);

    return () => {
      if (resizeTimer !== null) {
        window.clearTimeout(resizeTimer);
      }
      window.removeEventListener("resize", scheduleResizeRefresh);
      window.removeEventListener("orientationchange", onOrientationChange);
      window.removeEventListener("load", onRefresh);
      pointerCleanups.forEach((fn) => fn());
      ctx.revert();
      introRef.current = null;
    };
  }, []);

  const startIntro = useCallback(() => {
    // Ensure preloader reveals always land squarely on the hero.
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    if (!window.matchMedia(REDUCED_MOTION_QUERY).matches) {
      ScrollTrigger.refresh();
    }
    introStartedRef.current = true;
    introRef.current?.play();
  }, []);

  const scrollToHash = useCallback((hash: string) => {
    if (!hash.startsWith("#")) return;
    const rawTarget = document.getElementById(hash.slice(1));
    if (!rawTarget) return;

    const target =
      hash === "#registration"
        ? (document.querySelector<HTMLElement>("[data-cta-stage]") ?? rawTarget)
        : rawTarget;

    const wide = window.matchMedia(WIDE_JOURNEY_QUERY).matches;
    const navEl = document.querySelector<HTMLElement>("nav[data-main-nav]");
    const navOffset = navEl ? navEl.offsetHeight : 0;
    const reduced = window.matchMedia(REDUCED_MOTION_QUERY).matches;
    const offset =
      hash === "#registration" || (target.id === "roadmap" && wide)
        ? 0
        : navOffset + 8;
    const top = Math.max(
      0,
      target.getBoundingClientRect().top + window.scrollY - offset
    );
    window.scrollTo({
      top,
      behavior: reduced ? "auto" : "smooth",
    });
  }, []);

  const refreshTriggers = useCallback(() => {
    ScrollTrigger.refresh();
  }, []);

  return {
    startIntro,
    scrollToHash,
    refreshTriggers,
  };
}
