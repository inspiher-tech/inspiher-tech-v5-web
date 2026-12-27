"use client";

import { useCallback, useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import {
  FINE_POINTER_QUERY,
  PORTRAIT_PHONE_QUERY,
  REDUCED_MOTION_QUERY,
  WIDE_JOURNEY_QUERY,
} from "./useMediaQuery";

export interface ScrollChoreographyControls {
  readonly startIntro: () => void;
  readonly stopLenis: () => void;
  readonly startLenis: () => void;
  readonly scrollToHash: (hash: string) => void;
  readonly refreshTriggers: () => void;
}

export function useScrollChoreography(): ScrollChoreographyControls {
  const lenisRef = useRef<Lenis | null>(null);
  const introRef = useRef<gsap.core.Timeline | null>(null);
  const introStartedRef = useRef(false);

  useEffect(() => {
    const reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY).matches;
    if (reducedMotion) {
      return;
    }

    gsap.registerPlugin(ScrollTrigger);
    ScrollTrigger.config({ ignoreMobileResize: true });

    const lenis = new Lenis({
      lerp: 0.095,
      wheelMultiplier: 0.95,
      autoRaf: false,
    });
    lenisRef.current = lenis;

    const onLenisScroll = () => ScrollTrigger.update();
    lenis.on("scroll", onLenisScroll);

    const rafLenis = (timeSec: number) => {
      lenis.raf(timeSec * 1000);
    };
    gsap.ticker.add(rafLenis);
    gsap.ticker.lagSmoothing(0);

    const pointerCleanups: Array<() => void> = [];

    const ctx = gsap.context(() => {
      const intro = gsap
        .timeline({
          paused: true,
          defaults: { ease: "expo.out", duration: 1.25 },
        })
        .from("[data-main-nav]", { y: -30, opacity: 0, clearProps: "all" }, 0.1)
        .from(
          "[data-hero-giant] i:not([data-giant-br])",
          { yPercent: 55, opacity: 0, stagger: 0.05, duration: 1.4 },
          0.1
        )
        .from(
          "[data-hero-echo]",
          { xPercent: (index: number) => (index ? -9 : 9), opacity: 0, duration: 1.8 },
          0.35
        )
        .from(
          "[data-hero-kicker] i:not([data-kicker-lead-line])",
          { scaleX: 0, transformOrigin: "0 50%" },
          0.5
        )
        .from(
          "[data-hero-kicker] b, [data-hero-kicker] small",
          { opacity: 0, y: 14, stagger: 0.08 },
          0.55
        )
        .from(
          "[data-hero-hcopy] > *, [data-hero-count] > *, [data-hero-intro] > div",
          { y: 30, opacity: 0, stagger: 0.06, clearProps: "all" },
          0.7
        );

      introRef.current = intro;
      if (introStartedRef.current) {
        intro.play();
      }

      // Headings: word-by-word upward mask reveal
      document.querySelectorAll<HTMLElement>("h2.title").forEach((heading) => {
        const spans = heading.querySelectorAll<HTMLElement>(".w > span");
        if (spans.length === 0) return;
        gsap.from(spans, {
          yPercent: 105,
          duration: 1.1,
          ease: "expo.out",
          stagger: 0.07,
          scrollTrigger: { trigger: heading, start: "top 87%", once: true },
        });
      });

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
                scrub: 0.5,
              },
            }
          );
        });

      // Rise-in blocks (excluding sticky cards)
      document.querySelectorAll<HTMLElement>("[data-rise]").forEach((el) => {
        if (window.getComputedStyle(el).position === "sticky") return;
        gsap.from(el, {
          y: 56,
          opacity: 0,
          duration: 1,
          ease: "power4.out",
          clearProps: "transform,opacity",
          scrollTrigger: { trigger: el, start: "top 91%", once: true },
        });
      });

      // Animated counters
      document.querySelectorAll<HTMLElement>("[data-count]").forEach((el) => {
        const target = Number(el.dataset.count ?? 0);
        const state = { value: 0 };
        gsap.to(state, {
          value: target,
          duration: 1.4,
          ease: "power3.out",
          onUpdate: () => {
            el.textContent = String(Math.round(state.value)).padStart(2, "0");
          },
          scrollTrigger: { trigger: el, start: "top 92%", once: true },
        });
      });

      // Stats items entrance
      const statsRow = document.querySelector<HTMLElement>("[data-stats]");
      if (statsRow) {
        gsap.from("[data-stats] li", {
          y: 50,
          scale: 0.92,
          opacity: 0,
          stagger: 0.1,
          duration: 0.9,
          ease: "power4.out",
          scrollTrigger: { trigger: statsRow, start: "top 90%", once: true },
        });
      }

      // Statement word-by-word scrub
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
              scrub: 0.6,
            },
          }
        );
      }

      // Parallax drifts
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
            scrub: 0.8,
          },
        });

      const ctaStage = document.querySelector<HTMLElement>("[data-cta-stage]");
      const ctaSection = ctaStage ?? document.querySelector<HTMLElement>("#registration");
      const ctaRun = document.querySelector<HTMLElement>("[data-cta-run]");
      const ctaSurface = document.querySelector<HTMLElement>("[data-cta-surface]");
      const ctaFocal = document.querySelector<HTMLElement>("[data-cta-focal]");
      const faqSheet = document.querySelector<HTMLElement>("[data-faq-sheet]");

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
              scrub: 0.8,
              invalidateOnRefresh: true,
            },
          }
        );
      }

      const footerEl = document.querySelector<HTMLElement>("footer");
      const megaEl = document.querySelector<HTMLElement>("[data-footer-mega]");
      if (footerEl && megaEl) {
        drift(megaEl, { yPercent: 34 }, { yPercent: 0 }, footerEl);
      }

      document.querySelectorAll<HTMLElement>(".bgword").forEach((word) => {
        const sec = word.closest("section");
        if (sec) {
          drift(word, { y: 90 }, { y: -40 }, sec);
        }
      });

      // Sponsors / partner card
      const partnerCard = document.querySelector<HTMLElement>("[data-partner-card]");
      if (partnerCard) {
        const parts = partnerCard.querySelectorAll<HTMLElement>(
          ".label, h3, [data-partner-row]"
        );
        gsap.from(parts, {
          y: 34,
          opacity: 0,
          duration: 1,
          ease: "power3.out",
          stagger: 0.12,
          scrollTrigger: { trigger: partnerCard, start: "top 78%", once: true },
        });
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
              scrub: 0.8,
            },
          }
        );
      }

      // Footer choreography
      if (footerEl) {
        const fline = footerEl.querySelector<HTMLElement>("[data-footer-line]");
        const fgrid = footerEl.querySelector<HTMLElement>("[data-footer-grid]");
        const flegal = footerEl.querySelector<HTMLElement>("[data-footer-legal]");

        if (fline) {
          gsap.fromTo(
            fline,
            { scaleX: 0, opacity: 0 },
            {
              scaleX: 1,
              opacity: 0.8,
              duration: 1.4,
              ease: "power3.out",
              scrollTrigger: { trigger: footerEl, start: "top 92%", once: true },
            }
          );
        }
        if (fgrid) {
          gsap.from(fgrid.children, {
            y: 28,
            opacity: 0,
            duration: 0.9,
            ease: "power3.out",
            stagger: 0.1,
            scrollTrigger: { trigger: fgrid, start: "top 90%", once: true },
          });
        }
        if (megaEl) {
          gsap.fromTo(
            megaEl,
            { clipPath: "inset(0 0 100% 0)" },
            {
              clipPath: "inset(0 0 -4% 0)",
              duration: 1.3,
              ease: "power3.out",
              scrollTrigger: { trigger: megaEl, start: "top 98%", once: true },
            }
          );
        }
        if (flegal) {
          gsap.from(flegal, {
            opacity: 0,
            y: 14,
            duration: 0.9,
            ease: "power3.out",
            scrollTrigger: { trigger: flegal, start: "top 98%", once: true },
          });
        }
      }

      // Marquee scroll velocity & direction
      const marqueeEl = document.querySelector<HTMLElement>("[data-marquee]");
      const marqueeTrack = document.querySelector<HTMLElement>("[data-marquee-track]");
      if (marqueeEl && marqueeTrack) {
        let x = 0;
        let dir = -1;
        let boost = 0;
        let half = 0;
        let active = false;

        ScrollTrigger.create({
          trigger: marqueeEl,
          start: "top bottom",
          end: "bottom top",
          onToggle: (self) => {
            active = self.isActive;
          },
          onUpdate: (self) => {
            dir = self.direction > 0 ? -1 : 1;
            boost = Math.min(14, Math.abs(self.getVelocity()) / 160);
          },
        });

        const tickMarquee = () => {
          if (!active || document.hidden) return;
          half = half || marqueeTrack.scrollWidth / 2;
          x += dir * (0.8 + boost);
          boost *= 0.93;
          if (x < -half) x += half;
          if (x > 0) x -= half;
          marqueeTrack.style.transform = `translate3d(${x}px,0,0)`;
        };
        const resetHalf = () => {
          half = 0;
        };
        window.addEventListener("resize", resetHalf, { passive: true });
        pointerCleanups.push(() =>
          window.removeEventListener("resize", resetHalf)
        );
        gsap.ticker.add(tickMarquee);
        pointerCleanups.push(() => gsap.ticker.remove(tickMarquee));
      }

      // Responsive matchMedia choreography
      const mm = gsap.matchMedia();

      mm.add("(min-height: 540px)", () => {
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
                scrub: 0.4,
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
                  ctaSurface.style.pointerEvents =
                    self.progress >= 0.99 ? "none" : "";
                },
                onLeaveBack: () => {
                  ctaSurface.style.pointerEvents = "";
                },
                onRefresh: (self) => {
                  ctaSurface.style.pointerEvents =
                    self.progress >= 0.99 ? "none" : "";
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
          scrub: 0.5,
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
      });

      mm.add("(min-aspect-ratio:6/5)", () => {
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
              scrub: 0.8,
            },
          }
        );
        gsap.fromTo(
          "[data-guide-beast]",
          { clipPath: "inset(22% 10% 0% 10%)" },
          {
            clipPath: "inset(0% 0% 0% 0%)",
            ease: "none",
            scrollTrigger: {
              trigger: "[data-guide-wrap]",
              start: "top 92%",
              end: "top 40%",
              scrub: 0.5,
            },
          }
        );
      });

      mm.add(PORTRAIT_PHONE_QUERY, () => {
        gsap.fromTo(
          "[data-guide-dragon]",
          { scale: 1.1 },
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
        gsap.fromTo(
          "[data-guide-beast]",
          { opacity: 1 },
          {
            opacity: 0.3,
            ease: "none",
            immediateRender: false,
            scrollTrigger: {
              trigger: "[data-guide-wrap]",
              start: "top top",
              end: "+=55%",
              scrub: 0.5,
            },
          }
        );

        if (!intro.progress()) {
          intro
            .from("[data-hero-console]", { y: 90, opacity: 0, duration: 1.2 }, 0.75)
            .from("[data-hero-tick], [data-hero-mloop]", { opacity: 0, duration: 1.4 }, 0.4);
        }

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

        gsap.from("[data-hero-org] img", {
          y: 24,
          opacity: 0,
          duration: 0.9,
          scrollTrigger: { trigger: "[data-hero-org]", start: "top 92%", once: true },
        });
      });
    });

    // Pointer depth on fine pointers (clean up listeners on unmount)
    if (window.matchMedia(FINE_POINTER_QUERY).matches) {
      const heroEl = document.querySelector<HTMLElement>("#home");
      const giantEl = document.querySelector<HTMLElement>("[data-hero-giant]");
      if (heroEl && giantEl) {
        const hx = gsap.quickTo(giantEl, "x", { duration: 0.9, ease: "power3.out" });
        const onHeroMove = (event: PointerEvent) => {
          hx((event.clientX / window.innerWidth - 0.5) * -26);
        };
        heroEl.addEventListener("pointermove", onHeroMove, { passive: true });
        pointerCleanups.push(() => heroEl.removeEventListener("pointermove", onHeroMove));
      }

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

      document
        .querySelectorAll<HTMLElement>(".btn:not([aria-disabled])")
        .forEach((btn) => {
          if (btn.closest("[data-hero-hcopy]")) return;
          const bx = gsap.quickTo(btn, "x", { duration: 0.45, ease: "power3.out" });
          const by = gsap.quickTo(btn, "y", { duration: 0.45, ease: "power3.out" });
          const onMove = (event: PointerEvent) => {
            const rect = btn.getBoundingClientRect();
            bx((event.clientX - rect.left - rect.width / 2) * 0.16);
            by((event.clientY - rect.top - rect.height / 2) * 0.22);
          };
          const onLeave = () => {
            bx(0);
            by(0);
          };
          btn.addEventListener("pointermove", onMove, { passive: true });
          btn.addEventListener("pointerleave", onLeave, { passive: true });
          pointerCleanups.push(() => {
            btn.removeEventListener("pointermove", onMove);
            btn.removeEventListener("pointerleave", onLeave);
          });
        });
    }

    const onRefresh = () => {
      lenis.resize();
      ScrollTrigger.refresh();
    };
    let resizeTimer: number | null = null;
    const scheduleResizeRefresh = () => {
      if (resizeTimer !== null) {
        window.clearTimeout(resizeTimer);
      }
      resizeTimer = window.setTimeout(() => {
        resizeTimer = null;
        lenis.resize();
        ScrollTrigger.refresh();
      }, 120);
    };
    window.addEventListener("resize", scheduleResizeRefresh, { passive: true });
    window.addEventListener("orientationchange", scheduleResizeRefresh, {
      passive: true,
    });
    window.visualViewport?.addEventListener("resize", scheduleResizeRefresh, {
      passive: true,
    });
    document.fonts?.ready.then(onRefresh);
    window.addEventListener("load", onRefresh);

    return () => {
      if (resizeTimer !== null) {
        window.clearTimeout(resizeTimer);
      }
      window.removeEventListener("resize", scheduleResizeRefresh);
      window.removeEventListener("orientationchange", scheduleResizeRefresh);
      window.visualViewport?.removeEventListener(
        "resize",
        scheduleResizeRefresh
      );
      window.removeEventListener("load", onRefresh);
      pointerCleanups.forEach((fn) => fn());
      ctx.revert();
      gsap.ticker.remove(rafLenis);
      lenis.off("scroll", onLenisScroll);
      lenis.destroy();
      lenisRef.current = null;
      introRef.current = null;
    };
  }, []);

  const startIntro = useCallback(() => {
    introStartedRef.current = true;
    introRef.current?.play();
  }, []);

  const stopLenis = useCallback(() => {
    lenisRef.current?.stop();
  }, []);

  const startLenis = useCallback(() => {
    lenisRef.current?.start();
  }, []);

  const scrollToHash = useCallback((hash: string) => {
    if (!hash.startsWith("#")) return;
    const rawTarget = document.getElementById(hash.slice(1));
    if (!rawTarget) return;

    const target =
      hash === "#registration"
        ? (document.querySelector<HTMLElement>("[data-cta-stage]") ?? rawTarget)
        : rawTarget;

    const lenis = lenisRef.current;
    if (lenis) {
      const wide = window.matchMedia(WIDE_JOURNEY_QUERY).matches;
      lenis.resize();
      lenis.start();
      lenis.scrollTo(target, {
        duration: 1.4,
        force: true,
        offset:
          hash === "#registration" || (target.id === "roadmap" && wide)
            ? 0
            : -10,
      });
    } else {
      target.scrollIntoView({ behavior: "auto" });
    }
  }, []);

  const refreshTriggers = useCallback(() => {
    lenisRef.current?.resize();
    ScrollTrigger.refresh();
  }, []);

  return {
    startIntro,
    stopLenis,
    startLenis,
    scrollToHash,
    refreshTriggers,
  };
}

