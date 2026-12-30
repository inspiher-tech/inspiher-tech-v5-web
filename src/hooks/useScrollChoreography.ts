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
import type { GraphicsTier } from "@/lib/graphicsCapability";

const DESKTOP_SCRUB_QUERY = "(min-width: 1024px) and (pointer: fine)";

export interface ScrollChoreographyControls {
  readonly startIntro: () => void;
  readonly scrollToHash: (hash: string) => void;
  readonly refreshTriggers: () => void;
}

export function useScrollChoreography(
  graphicsTier: GraphicsTier = "high"
): ScrollChoreographyControls {
  const introRef = useRef<gsap.core.Timeline | null>(null);
  const introStartedRef = useRef(false);
  const cancelWheelGlideRef = useRef<(() => void) | null>(null);
  const isConstrainedTier = graphicsTier === "constrained";

  useEffect(() => {
    const reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY).matches;
    if (reducedMotion) {
      return;
    }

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

    if (isConstrainedTier) {
      // Constrained tier: pure compositor CSS marquee + lightweight IO reveals (zero ScrollTrigger stalls)
      document.querySelectorAll<HTMLElement>("[data-count]").forEach((el) => {
        const target = Number(el.dataset.count ?? 0);
        el.textContent = String(Math.round(target)).padStart(2, "0");
      });

      const clearHeroInline = () => {
        document
          .querySelectorAll<HTMLElement>(
            "[data-hero-giant], [data-hero-tick], [data-hero-echo], [data-hero-kicker] b, [data-hero-kicker] small, [data-main-nav], [data-hero-intro] > div, [data-hero-hcopy], [data-hero-hcopy] > div, [data-hero-count]"
          )
          .forEach((el) => {
            el.style.opacity = "";
            el.style.transform = "";
          });
      };

      const marqueeEl = document.querySelector<HTMLElement>("[data-marquee]");
      const marqueeTrack = document.querySelector<HTMLElement>("[data-marquee-track]");
      if (marqueeEl && marqueeTrack) {
        marqueeEl.dataset.marqueeMode = "css";
        marqueeEl.dataset.inView = "false";
        marqueeTrack.style.transform = "";
        if (typeof IntersectionObserver !== "undefined") {
          const marqueeObs = new IntersectionObserver(
            (entries) => {
              const entry = entries[0];
              if (!entry) return;
              marqueeEl.dataset.inView =
                entry.isIntersecting && !document.hidden ? "true" : "false";
            },
            { rootMargin: "160px 0px" }
          );
          marqueeObs.observe(marqueeEl);
          const onMarqueeVis = () => {
            if (document.hidden) marqueeEl.dataset.inView = "false";
          };
          document.addEventListener("visibilitychange", onMarqueeVis);
          pointerCleanups.push(() => {
            marqueeObs.disconnect();
            document.removeEventListener("visibilitychange", onMarqueeVis);
            delete marqueeEl.dataset.marqueeMode;
            delete marqueeEl.dataset.inView;
          });
        } else {
          marqueeEl.dataset.inView = "true";
        }
      }

      const revealTargets = Array.from(
        document.querySelectorAll<HTMLElement>(
          "h2.title, [data-rise], [data-stats] li, [data-partner-card] .label, [data-partner-card] h3, [data-partner-card] [data-partner-row]"
        )
      );
      revealTargets.forEach((el) => {
        el.style.opacity = "1";
        el.style.transform = "";
      });

      let constrainedObs: IntersectionObserver | null = null;
      if (typeof IntersectionObserver !== "undefined") {
        const vh = window.innerHeight || 800;
        const pending = new Set<HTMLElement>();
        revealTargets.forEach((el) => {
          if (window.getComputedStyle(el).position === "sticky") return;
          const rect = el.getBoundingClientRect();
          if (rect.top > vh * 1.05) {
            el.style.opacity = "0";
            el.style.transform = "translate3d(0, 14px, 0)";
            el.style.transition = "opacity 0.45s ease-out, transform 0.45s cubic-bezier(0.22, 1, 0.36, 1)";
            pending.add(el);
          }
        });

        const revealEl = (el: HTMLElement) => {
          if (!pending.has(el)) return;
          pending.delete(el);
          el.style.opacity = "1";
          el.style.transform = "translate3d(0, 0, 0)";
          constrainedObs?.unobserve(el);
          window.setTimeout(() => {
            el.style.transition = "";
            el.style.transform = "";
          }, 520);
        };

        constrainedObs = new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              if (entry.isIntersecting) {
                revealEl(entry.target as HTMLElement);
              }
            }
          },
          { rootMargin: "140px 0px", threshold: 0.01 }
        );
        pending.forEach((el) => constrainedObs?.observe(el));

        const failsafeReveal = () => {
          const curVh = window.innerHeight || 800;
          pending.forEach((el) => {
            const rect = el.getBoundingClientRect();
            if (rect.top < curVh + 160) {
              revealEl(el);
            }
          });
        };
        window.addEventListener("scroll", failsafeReveal, { passive: true });
        pointerCleanups.push(() => {
          window.removeEventListener("scroll", failsafeReveal);
          constrainedObs?.disconnect();
          revealTargets.forEach((el) => {
            el.style.opacity = "";
            el.style.transform = "";
            el.style.transition = "";
          });
        });
      }

      clearHeroInline();
      introRef.current = null;
      return () => {
        pointerCleanups.forEach((fn) => fn());
      };
    }

    gsap.registerPlugin(ScrollTrigger);
    ScrollTrigger.config({ ignoreMobileResize: true, limitCallbacks: true });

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

      const revealY = isTouchOrMobile ? 16 : 22;
      const revealDuration = isTouchOrMobile ? 0.62 : 0.78;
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
          scale: isTouchOrMobile ? 0.985 : 1,
          opacity: 0,
          duration: revealDuration,
          ease: isTouchOrMobile ? "power3.out" : "power4.out",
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
          y: isTouchOrMobile ? 16 : 20,
          scale: isTouchOrMobile ? 0.985 : 1,
          opacity: 0,
          stagger: 0.06,
          duration: isTouchOrMobile ? 0.62 : 0.75,
          ease: isTouchOrMobile ? "power3.out" : "power4.out",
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
          y: isTouchOrMobile ? 16 : 20,
          scale: isTouchOrMobile ? 0.985 : 1,
          opacity: 0,
          duration: isTouchOrMobile ? 0.62 : 0.78,
          ease: isTouchOrMobile ? "power3.out" : "power4.out",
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

      // Marquee: pure CSS compositor mode on touch/mobile so JS stalls never freeze it;
      // velocity-boosted JS ticker on desktop, gated by IntersectionObserver.
      const marqueeEl = document.querySelector<HTMLElement>("[data-marquee]");
      const marqueeTrack = document.querySelector<HTMLElement>("[data-marquee-track]");
      if (marqueeEl && marqueeTrack) {
        if (isTouchOrMobile) {
          marqueeEl.dataset.marqueeMode = "css";
          marqueeEl.dataset.inView = "false";
          marqueeTrack.style.transform = "";
          if (typeof IntersectionObserver !== "undefined") {
            const marqueeObs = new IntersectionObserver(
              (entries) => {
                const entry = entries[0];
                if (!entry) return;
                marqueeEl.dataset.inView =
                  entry.isIntersecting && !document.hidden ? "true" : "false";
              },
              { rootMargin: "160px 0px" }
            );
            marqueeObs.observe(marqueeEl);
            const onMarqueeVis = () => {
              if (document.hidden) marqueeEl.dataset.inView = "false";
            };
            document.addEventListener("visibilitychange", onMarqueeVis);
            pointerCleanups.push(() => {
              marqueeObs.disconnect();
              document.removeEventListener("visibilitychange", onMarqueeVis);
              delete marqueeEl.dataset.marqueeMode;
              delete marqueeEl.dataset.inView;
            });
          } else {
            marqueeEl.dataset.inView = "true";
          }
        } else {
          marqueeEl.dataset.marqueeMode = "js";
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

          let marqueeObs: IntersectionObserver | null = null;
          if (typeof IntersectionObserver !== "undefined") {
            marqueeObs = new IntersectionObserver(
              (entries) => {
                const entry = entries[0];
                if (!entry) return;
                active = entry.isIntersecting;
                syncMarqueeTicker();
              },
              { rootMargin: "160px 0px" }
            );
            marqueeObs.observe(marqueeEl);
          }

          ScrollTrigger.create({
            trigger: marqueeEl,
            start: "top bottom",
            end: "bottom top",
            onToggle: (self) => {
              active = self.isActive;
              syncMarqueeTicker();
            },
            onUpdate: (self) => {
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
            marqueeObs?.disconnect();
            document.removeEventListener("visibilitychange", onMarqueeVisibility);
            window.removeEventListener("pagehide", onMarqueePageHide);
            window.removeEventListener("pageshow", onMarqueePageShow);
            window.removeEventListener("resize", resetHalf);
            gsap.ticker.remove(tickMarquee);
            delete marqueeEl.dataset.marqueeMode;
          });
        }
      }

      // Visibility failsafe so fast flicks or mobile viewport shifts never leave reveals stuck at opacity 0
      if (typeof IntersectionObserver !== "undefined") {
        const timers = new Map<HTMLElement, number>();
        const failsafeObs = new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              const el = entry.target as HTMLElement;
              if (!entry.isIntersecting) continue;
              if (timers.has(el)) continue;
              const id = window.setTimeout(() => {
                timers.delete(el);
                if (!el.isConnected) return;
                const spans = el.matches("h2.title")
                  ? el.querySelectorAll<HTMLElement>(".w > span")
                  : null;
                if (spans && spans.length > 0) {
                  spans.forEach((sp) => {
                    if (parseFloat(window.getComputedStyle(sp).opacity) < 0.1) {
                      gsap.to(sp, {
                        opacity: 1,
                        yPercent: 0,
                        duration: 0.4,
                        ease: "power2.out",
                        clearProps: "transform,opacity",
                      });
                    }
                  });
                } else if (parseFloat(window.getComputedStyle(el).opacity) < 0.1) {
                  gsap.to(el, {
                    opacity: 1,
                    y: 0,
                    scale: 1,
                    duration: 0.4,
                    ease: "power2.out",
                    clearProps: "transform,opacity",
                  });
                }
                failsafeObs.unobserve(el);
              }, 850);
              timers.set(el, id);
            }
          },
          { rootMargin: "60px 0px", threshold: 0.01 }
        );
        document
          .querySelectorAll<HTMLElement>(
            "h2.title, [data-rise], [data-stats] li, [data-partner-card] .label, [data-partner-card] h3, [data-partner-card] [data-partner-row]"
          )
          .forEach((el) => failsafeObs.observe(el));
        pointerCleanups.push(() => {
          timers.forEach((id) => window.clearTimeout(id));
          timers.clear();
          failsafeObs.disconnect();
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
                  scrub: 0.16,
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
                scrub: 0.16,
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
              scrub: 0.16,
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
                scrub: 0.16,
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
                scrub: 0.16,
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
                scrub: 0.16,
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
          scrub: 0.16,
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
              scrub: 0.16,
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
              scrub: 0.16,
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
            { y: 16, scale: 0.985, opacity: 0, force3D: true },
            {
              y: 0,
              scale: 1,
              opacity: 1,
              duration: 0.62,
              ease: "power3.out",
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
            { y: 16, scale: 0.985, opacity: 0, force3D: true },
            {
              y: 0,
              scale: 1,
              opacity: 1,
              duration: 0.62,
              ease: "power3.out",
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
            { y: 16, scale: 0.985, opacity: 0, force3D: true },
            {
              y: 0,
              scale: 1,
              opacity: 1,
              duration: 0.62,
              ease: "power3.out",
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

    // Desktop fine-pointer silky wheel glide (never attached on touch/mobile devices)
    if (!isTouchOrMobile && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      let wheelRafId = 0;
      let currentY = window.scrollY;
      let targetY = window.scrollY;
      let lastWrittenY = window.scrollY;
      let lastTs = 0;
      let activeTau = 48;

      const cancelWheelGlide = () => {
        if (wheelRafId) {
          window.cancelAnimationFrame(wheelRafId);
          wheelRafId = 0;
        }
        lastTs = 0;
        currentY = window.scrollY;
        targetY = window.scrollY;
        lastWrittenY = window.scrollY;
      };
      cancelWheelGlideRef.current = cancelWheelGlide;

      const canScrollInsideTarget = (target: EventTarget | null, deltaY: number): boolean => {
        let el = target instanceof Element ? target : null;
        while (el && el !== document.body && el !== document.documentElement) {
          const style = window.getComputedStyle(el);
          const overflowY = style.overflowY;
          if (
            (overflowY === "auto" || overflowY === "scroll") &&
            el.scrollHeight > el.clientHeight + 1
          ) {
            if (deltaY > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1) {
              return true;
            }
            if (deltaY < 0 && el.scrollTop > 1) {
              return true;
            }
          }
          el = el.parentElement;
        }
        return false;
      };

      const stepWheel = (ts: number) => {
        // Yield immediately if programmatic scroll, Find, or scrollbar drag moved scrollY externally.
        if (Math.abs(window.scrollY - lastWrittenY) > 6) {
          wheelRafId = 0;
          lastTs = 0;
          currentY = window.scrollY;
          targetY = window.scrollY;
          lastWrittenY = window.scrollY;
          return;
        }
        const dt = lastTs ? Math.min(64, Math.max(4, ts - lastTs)) : 16.67;
        lastTs = ts;
        const alpha = 1 - Math.exp(-dt / activeTau);
        currentY += (targetY - currentY) * alpha;
        if (Math.abs(targetY - currentY) < 0.6) {
          const finalY = Math.round(targetY);
          window.scrollTo(0, finalY);
          lastWrittenY = finalY;
          wheelRafId = 0;
          lastTs = 0;
          currentY = finalY;
          return;
        }
        const nextY = Math.round(currentY);
        window.scrollTo(0, nextY);
        lastWrittenY = window.scrollY;
        wheelRafId = window.requestAnimationFrame(stepWheel);
      };

      const onWheel = (event: WheelEvent) => {
        if (
          event.defaultPrevented ||
          event.ctrlKey ||
          event.metaKey ||
          document.hidden ||
          document.documentElement.style.overflow === "hidden"
        ) {
          return;
        }
        if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
          return;
        }
        const rawDelta =
          event.deltaMode === 1
            ? event.deltaY * 36
            : event.deltaMode === 2
              ? event.deltaY * window.innerHeight * 0.85
              : event.deltaY;
        if (Math.abs(rawDelta) < 0.5) return;
        if (canScrollInsideTarget(event.target, rawDelta)) return;

        const maxScroll = Math.max(
          0,
          document.documentElement.scrollHeight - window.innerHeight
        );
        if (!wheelRafId) {
          currentY = window.scrollY;
          targetY = window.scrollY;
          lastWrittenY = window.scrollY;
        }
        if (
          (targetY <= 0 && rawDelta < 0) ||
          (targetY >= maxScroll && rawDelta > 0)
        ) {
          return;
        }

        const isNotchedWheel = event.deltaMode !== 0 || Math.abs(rawDelta) >= 40;
        const multiplier = isNotchedWheel ? 1.35 : 1.2;
        activeTau = isNotchedWheel ? 56 : 28;
        const impulse = Math.max(-420, Math.min(420, rawDelta * multiplier));

        event.preventDefault();
        targetY = Math.max(0, Math.min(maxScroll, targetY + impulse));
        if (!wheelRafId) {
          lastTs = 0;
          wheelRafId = window.requestAnimationFrame(stepWheel);
        }
      };

      const onGlideCancelKey = (event: KeyboardEvent) => {
        if (
          event.key === "ArrowUp" ||
          event.key === "ArrowDown" ||
          event.key === "PageUp" ||
          event.key === "PageDown" ||
          event.key === "Home" ||
          event.key === "End" ||
          event.key === " "
        ) {
          cancelWheelGlide();
        }
      };
      const onGlideVisibility = () => {
        if (document.hidden) cancelWheelGlide();
      };

      window.addEventListener("wheel", onWheel, { passive: false });
      window.addEventListener("pointerdown", cancelWheelGlide, { passive: true });
      window.addEventListener("keydown", onGlideCancelKey, { passive: true });
      window.addEventListener("pagehide", cancelWheelGlide, { passive: true });
      window.addEventListener("blur", cancelWheelGlide, { passive: true });
      document.addEventListener("visibilitychange", onGlideVisibility);

      pointerCleanups.push(() => {
        cancelWheelGlide();
        cancelWheelGlideRef.current = null;
        window.removeEventListener("wheel", onWheel);
        window.removeEventListener("pointerdown", cancelWheelGlide);
        window.removeEventListener("keydown", onGlideCancelKey);
        window.removeEventListener("pagehide", cancelWheelGlide);
        window.removeEventListener("blur", cancelWheelGlide);
        document.removeEventListener("visibilitychange", onGlideVisibility);
      });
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
  }, [isConstrainedTier]);

  const startIntro = useCallback(() => {
    // Ensure preloader reveals always land squarely on the hero.
    cancelWheelGlideRef.current?.();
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

    cancelWheelGlideRef.current?.();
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
