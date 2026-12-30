"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import * as THREE from "three";
import { useSiteExperience } from "@/components/layout/SiteExperienceProvider";
import { VOICE_CUE_EMPHASES } from "@/data/eventConfig";
import {
  FINE_POINTER_QUERY,
  REDUCED_MOTION_QUERY,
  TOUCH_OR_MOBILE_QUERY,
  WIDE_JOURNEY_QUERY,
} from "@/hooks/useMediaQuery";
import {
  detectInitialGraphicsTier,
  readStoredGraphicsPreference,
  resolveEffectiveGraphicsTier,
  type GraphicsDowngradeReason,
  type GraphicsTier,
} from "@/lib/graphicsCapability";
import type { PortraitAssets } from "@/types/site";
import styles from "./PortraitActor.module.css";

interface PortraitActorProps {
  assets: PortraitAssets;
}

interface AnchorMetrics {
  heroWidth: number;
  heroHeight: number;
  heroCenterX: number;
  heroDocTop: number;
  aboutWidth: number;
  aboutCenterX: number;
  roadWidth: number;
  roadCenterX: number;
  soloWidth: number;
  soloHeight: number;
  soloDocTop: number;
  aboutTop: number;
  roadTop: number;
  roadHeight: number;
  vh: number;
}

const clamp = (value: number, min = 0, max = 1): number =>
  Math.max(min, Math.min(max, value));

const easeSmootherstep = (t: number): number =>
  t * t * t * (t * (t * 6 - 15) + 10);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

const IDENTITY_FACE_MAP = new THREE.Vector4(1, 1, 0, 0);
const MOBILE_CHEST_FACE_MAP = new THREE.Vector4(
  1.220563,
  1.401737,
  -0.099171,
  -0.032893
);
const MOBILE_CHEST_QUERY = "(max-aspect-ratio: 6/5) and (max-width: 768px)";
const OFFSCREEN_HYSTERESIS_PX = 300;
const PORTRAIT_SRC_W = 1309;
const PORTRAIT_SRC_H = 1126;

function projectFacePoint(
  px: number,
  py: number,
  faceMap: THREE.Vector4
): { x: number; y: number } {
  const u = (px / PORTRAIT_SRC_W - faceMap.z) / faceMap.x;
  const vTop = (py / PORTRAIT_SRC_H - faceMap.w) / faceMap.y;
  return { x: u * 100, y: vTop * 100 };
}

function projectFaceRadii(
  rxPx: number,
  ryPx: number,
  faceMap: THREE.Vector4
): { rx: number; ry: number } {
  return {
    rx: (rxPx / PORTRAIT_SRC_W / faceMap.x) * 100,
    ry: (ryPx / PORTRAIT_SRC_H / faceMap.y) * 100,
  };
}

export function PortraitActor({ assets }: PortraitActorProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const {
    isReady,
    graphicsTier,
    reportRuntimeDowngrade,
    welcomeAudio,
  } = useSiteExperience();
  const { isSpeaking, sampleMouth, isAudioPlaying, getVoiceCueState } = welcomeAudio;
  const isReadyRef = useRef(isReady);
  const isSpeakingRef = useRef(isSpeaking);
  const graphicsTierRef = useRef<GraphicsTier>(graphicsTier);
  const reportRuntimeDowngradeRef = useRef(reportRuntimeDowngrade);
  const sampleMouthRef = useRef(sampleMouth);
  const isAudioPlayingRef = useRef(isAudioPlaying);
  const getVoiceCueStateRef = useRef(getVoiceCueState);
  const startRevealRef = useRef<(() => void) | null>(null);
  const wakeForAudioRef = useRef<(() => void) | null>(null);
  const applyTierRef = useRef<((tier: GraphicsTier) => void) | null>(null);

  useEffect(() => {
    sampleMouthRef.current = sampleMouth;
    isAudioPlayingRef.current = isAudioPlaying;
    getVoiceCueStateRef.current = getVoiceCueState;
  }, [sampleMouth, isAudioPlaying, getVoiceCueState]);

  useEffect(() => {
    reportRuntimeDowngradeRef.current = reportRuntimeDowngrade;
  }, [reportRuntimeDowngrade]);

  useEffect(() => {
    graphicsTierRef.current = graphicsTier;
    applyTierRef.current?.(graphicsTier);
  }, [graphicsTier]);

  useEffect(() => {
    isSpeakingRef.current = isSpeaking;
    if (isSpeaking) {
      wakeForAudioRef.current?.();
    }
  }, [isSpeaking]);

  useEffect(() => {
    isReadyRef.current = isReady;
    if (isReady && startRevealRef.current) {
      startRevealRef.current();
      startRevealRef.current = null;
    }
  }, [isReady]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const reducedQuery = window.matchMedia(REDUCED_MOTION_QUERY);
    if (reducedQuery.matches) return;

    const actor = document.createElement("div");
    actor.id = "actor";
    actor.className = styles.actor ?? "";
    actor.setAttribute("aria-hidden", "true");

    const canvas = document.createElement("canvas");
    actor.appendChild(canvas);
    host.appendChild(actor);

    const isTouchOrMobile = window.matchMedia(TOUCH_OR_MOBILE_QUERY).matches;
    const isFinePointer = window.matchMedia(FINE_POINTER_QUERY).matches;
    const cores = navigator.hardwareConcurrency || 4;
    const detectedTier = detectInitialGraphicsTier({
      isTouchOrMobile,
      isReducedMotion: false,
    });
    const storedPref = readStoredGraphicsPreference();
    let currentTier: GraphicsTier = resolveEffectiveGraphicsTier(
      storedPref,
      detectedTier,
      false,
      isTouchOrMobile,
      false
    );
    let useLiteShader = currentTier === "constrained";
    let hardwareConstrained = false;
    let disposed = false;

    const heroAnchor = document.querySelector<HTMLElement>('[data-anchor="hero"]');
    const aboutAnchor = document.querySelector<HTMLElement>('[data-anchor="about"]');
    const roadAnchor = document.querySelector<HTMLElement>('[data-anchor="road"]');
    const soloAnchor = document.querySelector<HTMLElement>('[data-anchor="solo"]');
    const aboutSection = document.getElementById("about");
    const roadSection = document.getElementById("roadmap");
    const mobileChestQuery = window.matchMedia(MOBILE_CHEST_QUERY);

    if (
      !heroAnchor ||
      !aboutAnchor ||
      !roadAnchor ||
      !soloAnchor ||
      !aboutSection ||
      !roadSection
    ) {
      actor.remove();
      return;
    }

    // Zero-WebGL eye-blink + audio-clock-synced lip-sync fallback controller
    let fallbackActive = false;
    let fallbackEl: HTMLDivElement | null = null;
    let fallbackMouthEl: SVGEllipseElement | null = null;
    let fallbackHaloEl: HTMLDivElement | null = null;
    let fallbackBlinkTimer: number | null = null;
    let fallbackBlinkOffTimer: number | null = null;
    let fallbackRafId = 0;
    let fallbackLastTick = 0;
    let fallbackUsingMobileChest = mobileChestQuery.matches;

    const getFallbackCoords = (useMobileChest: boolean) => {
      const fm = useMobileChest ? MOBILE_CHEST_FACE_MAP : IDENTITY_FACE_MAP;
      const leftEye = projectFacePoint(559, 495, fm);
      const rightEye = projectFacePoint(797, 495, fm);
      const eyeR = projectFaceRadii(56, 20, fm);
      const mouth = projectFacePoint(678, 710, fm);
      const mouthR = projectFaceRadii(62, 22, fm);
      return { leftEye, rightEye, eyeR, mouth, mouthR };
    };

    const syncFallbackGeometry = () => {
      if (!fallbackEl) return;
      const useMobileChest = mobileChestQuery.matches;
      if (fallbackUsingMobileChest === useMobileChest && fallbackEl.dataset.fallbackMap) {
        return;
      }
      fallbackUsingMobileChest = useMobileChest;
      fallbackEl.dataset.fallbackMap = useMobileChest ? "chest" : "bust";
      const { leftEye, rightEye, eyeR, mouth, mouthR } = getFallbackCoords(useMobileChest);
      const lidL = fallbackEl.querySelector<SVGEllipseElement>("[data-fb-lid-l]");
      const lidR = fallbackEl.querySelector<SVGEllipseElement>("[data-fb-lid-r]");
      const mouthEl = fallbackEl.querySelector<SVGEllipseElement>("[data-fb-mouth]");
      if (lidL) {
        lidL.setAttribute("cx", leftEye.x.toFixed(2));
        lidL.setAttribute("cy", leftEye.y.toFixed(2));
        lidL.setAttribute("rx", eyeR.rx.toFixed(2));
        lidL.setAttribute("ry", eyeR.ry.toFixed(2));
      }
      if (lidR) {
        lidR.setAttribute("cx", rightEye.x.toFixed(2));
        lidR.setAttribute("cy", rightEye.y.toFixed(2));
        lidR.setAttribute("rx", eyeR.rx.toFixed(2));
        lidR.setAttribute("ry", eyeR.ry.toFixed(2));
      }
      if (mouthEl) {
        mouthEl.setAttribute("cx", mouth.x.toFixed(2));
        mouthEl.setAttribute("cy", mouth.y.toFixed(2));
        mouthEl.setAttribute("rx", mouthR.rx.toFixed(2));
        mouthEl.setAttribute("ry", mouthR.ry.toFixed(2));
      }
    };

    const stopFallbackSpeechLoop = () => {
      if (fallbackRafId) {
        window.cancelAnimationFrame(fallbackRafId);
        fallbackRafId = 0;
      }
      if (fallbackMouthEl) {
        fallbackMouthEl.style.transform = "scale3d(1, 0, 1)";
        fallbackMouthEl.style.opacity = "0";
      }
      if (fallbackHaloEl) {
        fallbackHaloEl.style.opacity = "0";
        fallbackHaloEl.style.transform = "scale3d(0.96, 0.96, 1)";
      }
      if (fallbackEl) {
        fallbackEl.dataset.fallbackMouth = "0.000";
        fallbackEl.dataset.fallbackSpeaking = "0";
      }
    };

    const tickFallbackSpeech = (ts: number) => {
      fallbackRafId = 0;
      if (!fallbackActive || disposed || document.hidden) {
        stopFallbackSpeechLoop();
        return;
      }
      const speaking = isSpeakingRef.current || isAudioPlayingRef.current();
      if (!speaking) {
        stopFallbackSpeechLoop();
        return;
      }
      if (ts - fallbackLastTick >= 40) {
        fallbackLastTick = ts;
        const [mo, mw] = sampleMouthRef.current();
        const openScale = Math.max(0, Math.min(1.15, mo));
        const widthScale = 1 + Math.max(-0.2, Math.min(0.25, mw * 0.14));
        if (fallbackMouthEl) {
          fallbackMouthEl.style.transform = `scale3d(${widthScale.toFixed(3)}, ${openScale.toFixed(3)}, 1)`;
          fallbackMouthEl.style.opacity = Math.min(0.88, openScale * 1.15).toFixed(3);
        }
        if (fallbackHaloEl) {
          fallbackHaloEl.style.opacity = Math.min(0.9, 0.18 + openScale * 0.72).toFixed(3);
          fallbackHaloEl.style.transform = `scale3d(${(0.96 + openScale * 0.08).toFixed(3)}, ${(0.96 + openScale * 0.08).toFixed(3)}, 1)`;
        }
        if (fallbackEl) {
          fallbackEl.dataset.fallbackMouth = openScale.toFixed(3);
          fallbackEl.dataset.fallbackSpeaking = "1";
        }
      }
      fallbackRafId = window.requestAnimationFrame(tickFallbackSpeech);
    };

    const startFallbackSpeechLoop = () => {
      if (!fallbackActive || disposed || document.hidden || fallbackRafId) return;
      if (isSpeakingRef.current || isAudioPlayingRef.current()) {
        fallbackLastTick = 0;
        fallbackRafId = window.requestAnimationFrame(tickFallbackSpeech);
      }
    };

    const scheduleFallbackBlink = () => {
      if (fallbackBlinkTimer !== null) {
        window.clearTimeout(fallbackBlinkTimer);
        fallbackBlinkTimer = null;
      }
      if (!fallbackActive || disposed || document.hidden) return;
      fallbackBlinkTimer = window.setTimeout(() => {
        fallbackBlinkTimer = null;
        if (!fallbackActive || disposed || document.hidden || !fallbackEl) return;
        fallbackEl.dataset.fallbackBlink = "1";
        if (fallbackBlinkOffTimer !== null) {
          window.clearTimeout(fallbackBlinkOffTimer);
        }
        fallbackBlinkOffTimer = window.setTimeout(() => {
          fallbackBlinkOffTimer = null;
          if (fallbackEl) fallbackEl.dataset.fallbackBlink = "0";
        }, 170);
        scheduleFallbackBlink();
      }, 2600 + Math.random() * 2800);
    };

    const mountFallback = () => {
      if (disposed) return;
      fallbackActive = true;
      if (!fallbackEl) {
        const el = document.createElement("div");
        el.className = styles.fallbackLayer ?? "";
        el.dataset.portraitFallback = "active";
        el.dataset.fallbackBlink = "0";
        el.dataset.fallbackMouth = "0.000";
        el.dataset.fallbackSpeaking = "0";
        el.setAttribute("aria-hidden", "true");

        const halo = document.createElement("div");
        halo.className = styles.fallbackVoiceHalo ?? "";
        el.appendChild(halo);

        const svgNS = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(svgNS, "svg");
        svg.setAttribute("viewBox", "0 0 100 100");
        svg.setAttribute("preserveAspectRatio", "none");
        svg.setAttribute("class", styles.fallbackSvg ?? "");

        const defs = document.createElementNS(svgNS, "defs");
        const lidGrad = document.createElementNS(svgNS, "radialGradient");
        lidGrad.setAttribute("id", "inspiher-fb-lid");
        const ls1 = document.createElementNS(svgNS, "stop");
        ls1.setAttribute("offset", "0%");
        ls1.setAttribute("stop-color", "#d8c4d0");
        ls1.setAttribute("stop-opacity", "0.94");
        const ls2 = document.createElementNS(svgNS, "stop");
        ls2.setAttribute("offset", "72%");
        ls2.setAttribute("stop-color", "#8f6f8a");
        ls2.setAttribute("stop-opacity", "0.86");
        const ls3 = document.createElementNS(svgNS, "stop");
        ls3.setAttribute("offset", "100%");
        ls3.setAttribute("stop-color", "#2b1635");
        ls3.setAttribute("stop-opacity", "0");
        lidGrad.appendChild(ls1);
        lidGrad.appendChild(ls2);
        lidGrad.appendChild(ls3);

        const mouthGrad = document.createElementNS(svgNS, "radialGradient");
        mouthGrad.setAttribute("id", "inspiher-fb-mouth");
        const ms1 = document.createElementNS(svgNS, "stop");
        ms1.setAttribute("offset", "0%");
        ms1.setAttribute("stop-color", "#1f050d");
        ms1.setAttribute("stop-opacity", "0.92");
        const ms2 = document.createElementNS(svgNS, "stop");
        ms2.setAttribute("offset", "68%");
        ms2.setAttribute("stop-color", "#5a1b34");
        ms2.setAttribute("stop-opacity", "0.66");
        const ms3 = document.createElementNS(svgNS, "stop");
        ms3.setAttribute("offset", "100%");
        ms3.setAttribute("stop-color", "#2a0819");
        ms3.setAttribute("stop-opacity", "0");
        mouthGrad.appendChild(ms1);
        mouthGrad.appendChild(ms2);
        mouthGrad.appendChild(ms3);

        defs.appendChild(lidGrad);
        defs.appendChild(mouthGrad);
        svg.appendChild(defs);

        const lidL = document.createElementNS(svgNS, "ellipse");
        lidL.setAttribute("data-fb-lid-l", "1");
        lidL.setAttribute("fill", "url(#inspiher-fb-lid)");
        lidL.setAttribute("class", styles.fallbackLid ?? "");

        const lidR = document.createElementNS(svgNS, "ellipse");
        lidR.setAttribute("data-fb-lid-r", "1");
        lidR.setAttribute("fill", "url(#inspiher-fb-lid)");
        lidR.setAttribute("class", styles.fallbackLid ?? "");

        const mouthEl = document.createElementNS(svgNS, "ellipse");
        mouthEl.setAttribute("data-fb-mouth", "1");
        mouthEl.setAttribute("fill", "url(#inspiher-fb-mouth)");
        mouthEl.setAttribute("class", styles.fallbackMouth ?? "");

        svg.appendChild(lidL);
        svg.appendChild(lidR);
        svg.appendChild(mouthEl);
        el.appendChild(svg);

        fallbackEl = el;
        fallbackMouthEl = mouthEl;
        fallbackHaloEl = halo;
      }
      syncFallbackGeometry();
      if (fallbackEl.parentElement !== heroAnchor) {
        heroAnchor.appendChild(fallbackEl);
      }
      scheduleFallbackBlink();
      startFallbackSpeechLoop();
    };

    const unmountFallback = () => {
      fallbackActive = false;
      if (fallbackBlinkTimer !== null) {
        window.clearTimeout(fallbackBlinkTimer);
        fallbackBlinkTimer = null;
      }
      if (fallbackBlinkOffTimer !== null) {
        window.clearTimeout(fallbackBlinkOffTimer);
        fallbackBlinkOffTimer = null;
      }
      stopFallbackSpeechLoop();
      fallbackEl?.remove();
    };

    const onFallbackVisibility = () => {
      if (!fallbackActive) return;
      if (document.hidden) {
        if (fallbackBlinkTimer !== null) {
          window.clearTimeout(fallbackBlinkTimer);
          fallbackBlinkTimer = null;
        }
        stopFallbackSpeechLoop();
      } else {
        scheduleFallbackBlink();
        startFallbackSpeechLoop();
      }
    };

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: !isTouchOrMobile && !useLiteShader,
        powerPreference: "default",
      });
    } catch {
      reportRuntimeDowngradeRef.current("context-lost");
      document.addEventListener("visibilitychange", onFallbackVisibility);
      mobileChestQuery.addEventListener("change", syncFallbackGeometry);
      mountFallback();
      wakeForAudioRef.current = () => {
        if (fallbackActive) startFallbackSpeechLoop();
      };
      actor.remove();
      return () => {
        disposed = true;
        wakeForAudioRef.current = null;
        document.removeEventListener("visibilitychange", onFallbackVisibility);
        mobileChestQuery.removeEventListener("change", syncFallbackGeometry);
        unmountFallback();
      };
    }

    const glInit = renderer.getContext();
    const maxVertexTexUnits = Number(
      glInit.getParameter(glInit.MAX_VERTEX_TEXTURE_IMAGE_UNITS) ?? 0
    );
    const maxTexSize = Number(
      glInit.getParameter(glInit.MAX_TEXTURE_SIZE) ?? 0
    );
    hardwareConstrained =
      maxVertexTexUnits === 0 ||
      maxTexSize < 2048 ||
      (!renderer.capabilities.isWebGL2 && isTouchOrMobile);
    if (hardwareConstrained) {
      useLiteShader = true;
      currentTier = "constrained";
      reportRuntimeDowngradeRef.current("webgl-limits");
    }

    const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const supportsNpotMipmaps = renderer.capabilities.isWebGL2;

    const root = document.documentElement;
    const wideQuery = window.matchMedia(WIDE_JOURNEY_QUERY);
    const scene = new THREE.Scene();
    const D = 2600;
    const cam = new THREE.PerspectiveCamera(30, 1, 10, 12000);
    cam.position.z = D;

    const uniforms = {
      map: { value: null as THREE.Texture | null },
      dep: { value: null as THREE.Texture | null },
      lids: { value: null as THREE.Texture | null },
      lashes: { value: null as THREE.Texture | null },
      blink: { value: 1 },
      mo: { value: 0 },
      mw: { value: 0 },
      brow: { value: 0 },
      gaze: { value: new THREE.Vector2() },
      faceMap: { value: IDENTITY_FACE_MAP.clone() },
      reveal: { value: 0 },
      time: { value: 0 },
      light: { value: 0 },
      lightY: { value: 0 },
      amp: { value: 100 },
    };

    const material = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      vertexShader: useLiteShader
        ? assets.vertexShaderLite
        : assets.vertexShader,
      fragmentShader: useLiteShader
        ? assets.fragmentShaderLite
        : assets.fragmentShader,
    });

    let mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> | null = null;
    let bustTexture: THREE.Texture | null = null;
    let mobileChestTexture: THREE.Texture | null = null;
    let loadingMobileChest = false;
    let aw = 0;
    let ah = 0;
    let baseDpr = 1;
    let perfScale = 1;
    let currentParked: HTMLElement | null = null;
    let seen = true;
    let needsPaint = true;
    let contextLost = false;
    let pageSuspended = false;
    let blinkTimer: number | null = null;
    let revealFailsafeTimer: number | null = null;
    let loopRafId = 0;
    let idleTimerId: number | null = null;
    let lastActivityAt = performance.now();
    let lastFrameAt = 0;
    let emaOverrun = 0;
    let slowStreak = 0;
    let fastStreak = 0;
    let lastScaleChangeAt = 0;
    let wakeGraceUntil = performance.now() + 2000;
    let isBlinkingUntil = 0;
    let heroInView = true;
    let soloInView = false;
    let smoothSy = window.scrollY;
    let prevJourneyCx = 0;
    let targetJourneyYaw = 0;
    let targetJourneyTilt = 0;
    let journeyYaw = 0;
    let journeyTilt = 0;
    const startupSamples: number[] = [];
    let startupSampled = !isTouchOrMobile || useLiteShader;
    let revealCompletedAt = 0;

    const getMinDprFloor = () => {
      const deviceDpr = Math.max(1, window.devicePixelRatio || 1);
      if (useLiteShader || currentTier === "constrained") {
        return Math.min(deviceDpr, 1.0);
      }
      if (isTouchOrMobile) {
        return currentTier === "high"
          ? Math.min(deviceDpr, 1.35)
          : Math.min(deviceDpr, 1.25);
      }
      return Math.min(deviceDpr, 1.5);
    };

    const getMaxDprCap = () => {
      if (useLiteShader || currentTier === "constrained") {
        return 1.25;
      }
      if (isTouchOrMobile) {
        return currentTier === "high" ? 1.75 : 1.5;
      }
      return cores >= 6 ? 2 : 1.75;
    };

    const loader = new THREE.TextureLoader();
    const loadTex = (src: string) =>
      new Promise<THREE.Texture>((resolve, reject) =>
        loader.load(src, resolve, undefined, reject)
      );

    const configurePortraitTexture = (tex: THREE.Texture) => {
      tex.magFilter = THREE.LinearFilter;
      if (!isTouchOrMobile && supportsNpotMipmaps) {
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.anisotropy = maxAnisotropy;
      } else {
        // Mobile chest texture renders near 1:1 native texel ratio; mip-1 softens eyes and circuits.
        tex.generateMipmaps = false;
        tex.minFilter = THREE.LinearFilter;
      }
      tex.needsUpdate = true;
      return tex;
    };

    const ensureMobileChestTexture = () => {
      if (mobileChestTexture || loadingMobileChest || disposed) return;
      loadingMobileChest = true;
      loadTex(assets.mobileChestSrc)
        .then((tex) => {
          loadingMobileChest = false;
          if (disposed) {
            tex.dispose();
            return;
          }
          mobileChestTexture = configurePortraitTexture(tex);
          place();
        })
        .catch(() => {
          loadingMobileChest = false;
        });
    };

    const paintNow = () => {
      if (!mesh || !uniforms.map.value || disposed || contextLost) return;
      if (mesh.userData.y !== undefined && mesh.position.y === 0) {
        mesh.position.y = mesh.userData.y as number;
      }
      renderer.render(scene, cam);
      needsPaint = false;
    };

    const setActiveMap = (useMobileChest: boolean) => {
      const nextTex = useMobileChest ? mobileChestTexture : bustTexture;
      if (nextTex && uniforms.map.value !== nextTex) {
        uniforms.map.value = nextTex;
        needsPaint = true;
      }
      const nextFaceMap = useMobileChest ? MOBILE_CHEST_FACE_MAP : IDENTITY_FACE_MAP;
      if (!uniforms.faceMap.value.equals(nextFaceMap)) {
        uniforms.faceMap.value.copy(nextFaceMap);
        needsPaint = true;
      }
    };

    let metrics: AnchorMetrics | null = null;
    let actorBoxLeft = 0;
    let actorBoxTop = 0;
    let actorBoxWidth = 0;
    let actorBoxHeight = 0;
    let lastTransform = "";
    let lastOpacity = "";
    let lastVisibility = "";

    const measureMetrics = () => {
      const sy = window.scrollY;
      const sx = window.scrollX;
      const H = heroAnchor.getBoundingClientRect();
      const A = aboutAnchor.getBoundingClientRect();
      const M = roadAnchor.getBoundingClientRect();
      const S = soloAnchor.getBoundingClientRect();
      const nextHeroW = heroAnchor.offsetWidth;
      const nextHeroH = heroAnchor.offsetHeight;
      const prevHeroW = metrics?.heroWidth ?? 0;
      const prevHeroH = metrics?.heroHeight ?? 0;

      metrics = {
        heroWidth: nextHeroW,
        heroHeight: nextHeroH,
        heroCenterX: H.left + sx + H.width / 2,
        heroDocTop: H.top + sy,
        aboutWidth: A.width,
        aboutCenterX: A.left + sx + A.width / 2,
        roadWidth: M.width,
        roadCenterX: M.left + sx + M.width / 2,
        soloWidth: soloAnchor.offsetWidth,
        soloHeight: soloAnchor.offsetHeight,
        soloDocTop: S.top + sy,
        aboutTop: aboutSection.offsetTop,
        roadTop: roadSection.offsetTop,
        roadHeight: roadSection.offsetHeight,
        vh: window.innerHeight,
      };
      // Only force a WebGL buffer resize when hero dimensions actually changed.
      if (Math.abs(nextHeroW - prevHeroW) >= 1 || Math.abs(nextHeroH - prevHeroH) >= 1) {
        aw = 0;
      }
      smoothSy = window.scrollY;
      prevJourneyCx = 0;
      targetJourneyYaw = 0;
      targetJourneyTilt = 0;
    };

    const fit = (w: number, h: number) => {
      if (!w) return;
      if (mesh && (mesh.scale.x < 2 || mesh.scale.y < 2)) {
        aw = 0;
        ah = 0;
      }
      if (w === aw && h === ah) {
        if (needsPaint) paintNow();
        return;
      }
      aw = w;
      ah = h;
      const cw = w * 1.16;
      const ch = h * 1.1;
      const deviceDpr = Math.max(1, window.devicePixelRatio || 1);
      const minDprFloor = getMinDprFloor();
      const maxDpr = getMaxDprCap();
      const maxPixels =
        useLiteShader || currentTier === "constrained"
          ? 1.8e6
          : isTouchOrMobile
            ? currentTier === "high"
              ? 3.4e6
              : 2.6e6
            : 6.5e6;
      baseDpr = Math.max(
        minDprFloor,
        Math.min(deviceDpr, maxDpr, Math.sqrt(maxPixels / Math.max(1, cw * ch)))
      );
      const effectiveDpr = Math.max(minDprFloor, baseDpr * perfScale);
      renderer.setPixelRatio(effectiveDpr);
      renderer.setSize(cw, ch, false);
      cam.aspect = cw / ch;
      cam.fov = (2 * Math.atan(ch / 2 / D) * 180) / Math.PI;
      cam.updateProjectionMatrix();
      uniforms.amp.value = w * 0.24;
      if (mesh) {
        mesh.scale.set(w * 1.025, h * 1.025, 1);
        mesh.userData.y = -ch / 2 + h * 0.49;
        mesh.position.y = mesh.userData.y as number;
      }
      if (!currentParked) {
        actor.style.width = `${w}px`;
        actor.style.height = `${h}px`;
      }
      // renderer.setSize clears the drawing buffer; repaint synchronously to prevent flicker/vanishing.
      needsPaint = true;
      paintNow();
    };

    const park = (el: HTMLElement) => {
      if (currentParked === el) return;
      if (currentParked) currentParked.classList.remove("live");
      currentParked = el;
      el.classList.add("live");
      el.appendChild(actor);
      actor.style.cssText =
        "position:absolute;width:100%;height:100%;transform:none;left:0;top:0;will-change:auto";
      lastTransform = "";
      lastOpacity = "";
      lastVisibility = "";
      needsPaint = true;
    };

    const place = (overrideSy?: number) => {
      if (!metrics) {
        measureMetrics();
      }
      let m = metrics;
      if (!m) return;

      const rawSy = window.scrollY;
      const vh = window.innerHeight || m.vh;
      const sy = wideQuery.matches ? (overrideSy ?? smoothSy) : rawSy;

      if (!wideQuery.matches) {
        targetJourneyYaw = 0;
        targetJourneyTilt = 0;
        prevJourneyCx = 0;
        const visibleHeight = (docTop: number, height: number) =>
          Math.max(0, Math.min(docTop - sy + height, vh) - Math.max(docTop - sy, 0));
        const isNearViewport = (
          docTop: number,
          height: number,
          margin = OFFSCREEN_HYSTERESIS_PX
        ) => docTop - sy + height > -margin && docTop - sy < vh + margin;
        const soloScore = visibleHeight(m.soloDocTop, m.soloHeight);
        const heroScore = visibleHeight(m.heroDocTop, m.heroHeight);
        heroInView = isNearViewport(m.heroDocTop, m.heroHeight);
        soloInView = isNearViewport(m.soloDocTop, m.soloHeight);

        if (mobileChestQuery.matches) {
          const useSolo = soloScore > heroScore && soloScore > 0;
          const keepHeroParked =
            currentParked === heroAnchor && heroInView && soloScore === 0;
          if (useSolo) {
            setActiveMap(false);
            park(soloAnchor);
            seen = true;
            actorBoxLeft = (window.innerWidth - m.soloWidth) / 2;
            actorBoxTop = m.soloDocTop - sy;
            actorBoxWidth = m.soloWidth;
            actorBoxHeight = m.soloHeight;
            fit(m.soloWidth, m.soloHeight);
          } else if ((heroScore > 0 || keepHeroParked) && mobileChestTexture) {
            setActiveMap(true);
            park(heroAnchor);
            seen = true;
            actorBoxLeft = (window.innerWidth - m.heroWidth) / 2;
            actorBoxTop = m.heroDocTop - sy;
            actorBoxWidth = m.heroWidth;
            actorBoxHeight = m.heroHeight;
            fit(m.heroWidth, m.heroHeight);
          } else if (!heroInView && !soloInView) {
            if (currentParked) {
              currentParked.classList.remove("live");
              currentParked = null;
              host.appendChild(actor);
              actor.style.cssText = "visibility:hidden";
              lastTransform = "";
              lastOpacity = "";
              lastVisibility = "hidden";
            } else if (lastVisibility !== "hidden") {
              lastVisibility = "hidden";
              actor.style.visibility = "hidden";
            }
            seen = false;
          } else if (heroScore > 0) {
            ensureMobileChestTexture();
          }
          return;
        }

        const useSolo = soloScore > heroScore;
        const target = useSolo ? soloAnchor : heroAnchor;
        const targetW = useSolo ? m.soloWidth : m.heroWidth;
        const targetH = useSolo ? m.soloHeight : m.heroHeight;
        const targetTop = useSolo ? m.soloDocTop : m.heroDocTop;

        setActiveMap(false);
        park(target);
        seen = (useSolo ? soloScore : heroScore) > 0;
        actorBoxLeft = (window.innerWidth - targetW) / 2;
        actorBoxTop = targetTop - sy;
        actorBoxWidth = targetW;
        actorBoxHeight = targetH;
        fit(targetW, targetH);
        return;
      }

      setActiveMap(false);
      if (currentParked) {
        currentParked.classList.remove("live");
        currentParked = null;
        host.appendChild(actor);
        actor.style.cssText = "";
        lastTransform = "";
        lastOpacity = "";
        lastVisibility = "";
        aw = 0;
      }

      if (m.heroWidth < 10 || m.aboutWidth < 10 || m.roadWidth < 10) {
        measureMetrics();
        m = metrics;
        if (!m || m.heroWidth < 10 || m.aboutWidth < 10 || m.roadWidth < 10) {
          return;
        }
      }

      const w0 = m.heroWidth;
      const h0 = m.heroHeight;
      const t1 = easeSmootherstep(clamp(sy / Math.max(1, m.aboutTop * 0.92)));
      const t2 = easeSmootherstep(
        clamp((sy - (m.roadTop - vh)) / Math.max(1, vh * 0.92))
      );
      const w = mix(mix(w0, m.aboutWidth, t1), m.roadWidth, t2);
      const h = (w * h0) / Math.max(1, w0);
      const cx = mix(
        mix(m.heroCenterX, m.aboutCenterX, t1),
        m.roadCenterX,
        t2
      );

      const dx = prevJourneyCx ? cx - prevJourneyCx : 0;
      prevJourneyCx = cx;
      targetJourneyYaw = clamp(dx * 0.0022, -0.14, 0.14);
      targetJourneyTilt = clamp(-dx * 0.0007, -0.035, 0.035);

      const cross = Math.sin(Math.PI * t2);
      const end = m.roadTop + m.roadHeight - sy;
      const y = Math.min(vh, end) - h + h * 0.24 * cross;
      const x = cx - w / 2;

      seen = sy < 120 || rawSy < 120 || (y < vh && y + h > 0);
      if (!seen) {
        targetJourneyYaw = 0;
        targetJourneyTilt = 0;
        if (lastVisibility !== "hidden") {
          lastVisibility = "hidden";
          actor.style.visibility = "hidden";
        }
        return;
      }

      const nextOpacity = (1 - 0.86 * Math.pow(cross, 0.72)).toFixed(4);
      fit(w0, h0);
      actorBoxLeft = x;
      actorBoxTop = y;
      actorBoxWidth = w;
      actorBoxHeight = h;

      if (nextOpacity !== lastOpacity) {
        lastOpacity = nextOpacity;
        actor.style.opacity = nextOpacity;
      }

      if (lastVisibility !== "visible") {
        lastVisibility = "visible";
        actor.style.visibility = "visible";
      }

      const nextTransform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) scale(${(
        w / Math.max(1, w0)
      ).toFixed(5)})`;
      if (nextTransform !== lastTransform) {
        lastTransform = nextTransform;
        actor.style.transform = nextTransform;
      }
    };

    const aim = { x: 0, y: 0 };
    const cur = { x: 0, y: 0 };
    let moved = 0;

    const markActive = () => {
      lastActivityAt = performance.now();
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!seen) return;
      aim.x = clamp(
        (event.clientX - actorBoxLeft - actorBoxWidth / 2) /
          (window.innerWidth * 0.45),
        -1,
        1
      );
      aim.y = clamp(
        (event.clientY - actorBoxTop - actorBoxHeight * 0.35) /
          (window.innerHeight * 0.5),
        -1,
        1
      );
      moved = performance.now();
      markActive();
      wakeLoop();
    };
    const onTouchParallax = (event: TouchEvent) => {
      if (!seen || !heroInView) return;
      const touch = event.touches[0];
      if (!touch) return;
      aim.x = clamp(
        (touch.clientX - actorBoxLeft - actorBoxWidth / 2) /
          Math.max(120, actorBoxWidth * 0.6),
        -0.8,
        0.8
      );
      aim.y = clamp(
        (touch.clientY - actorBoxTop - actorBoxHeight * 0.35) /
          Math.max(140, actorBoxHeight * 0.6),
        -0.8,
        0.8
      );
      moved = performance.now();
      markActive();
      wakeLoop();
    };
    const onTouchPointerParallax = (event: PointerEvent) => {
      if (!seen || !heroInView || event.pointerType === "mouse") return;
      aim.x = clamp(
        (event.clientX - actorBoxLeft - actorBoxWidth / 2) /
          Math.max(120, actorBoxWidth * 0.6),
        -0.8,
        0.8
      );
      aim.y = clamp(
        (event.clientY - actorBoxTop - actorBoxHeight * 0.35) /
          Math.max(140, actorBoxHeight * 0.6),
        -0.8,
        0.8
      );
      moved = performance.now();
      markActive();
      wakeLoop();
    };
    if (isFinePointer) {
      window.addEventListener("pointermove", onPointerMove, { passive: true });
    } else {
      window.addEventListener("touchmove", onTouchParallax, { passive: true });
      window.addEventListener("pointermove", onTouchPointerParallax, {
        passive: true,
      });
    }

    let scrollingUntil = 0;
    let lastRenderAt = 0;
    const onAnyScroll = () => {
      if (
        wideQuery.matches &&
        metrics &&
        window.scrollY > metrics.roadTop + metrics.roadHeight + 120 &&
        Math.abs(window.scrollY - smoothSy) < 0.5 &&
        lastVisibility === "hidden"
      ) {
        return;
      }
      const now = performance.now();
      lastActivityAt = now;
      if (isTouchOrMobile) {
        scrollingUntil = now + 140;
      }
      if (!mesh || disposed || contextLost || pageSuspended || document.hidden) {
        return;
      }
      if (wideQuery.matches) {
        const jumpLimit = Math.max(1200, window.innerHeight * 1.8);
        if (Math.abs(window.scrollY - smoothSy) > jumpLimit) {
          smoothSy = window.scrollY;
          prevJourneyCx = 0;
        }
        if (!loopRafId) {
          place(smoothSy);
        }
        wakeLoop();
      } else {
        // Uses only cached metrics & window.scrollY; keep mobile portrait alive & crisp immediately.
        place();
        wakeLoop();
      }
    };
    window.addEventListener("scroll", onAnyScroll, { passive: true });

    const blink = () => {
      isBlinkingUntil = performance.now() + 450;
      markActive();
      wakeLoop();
      return gsap
        .timeline()
        .to(uniforms.blink, {
          value: 1,
          duration: 0.085,
          ease: "power2.in",
          overwrite: true,
        })
        .to(
          uniforms.blink,
          { value: 0, duration: 0.2, ease: "power2.out" },
          "+=.045"
        );
    };

    const scheduleBlink = () => {
      if (blinkTimer !== null) {
        window.clearTimeout(blinkTimer);
        blinkTimer = null;
      }
      if (disposed || document.hidden || pageSuspended || contextLost) return;
      blinkTimer = window.setTimeout(() => {
        blinkTimer = null;
        if (!document.hidden && !pageSuspended && seen && !disposed) {
          const t = blink();
          if (Math.random() < 0.18) {
            t.call(() => gsap.delayedCall(0.09, blink));
          }
        }
        if (!disposed && !document.hidden && !pageSuspended) {
          scheduleBlink();
        }
      }, 2200 + Math.random() * 2800);
    };

    let sx = 0;
    let sy2 = 0;
    let nextSaccade = 0;
    let empX = 0;
    let empY = 0;
    let empZ = 0;
    let empLight = 0;
    let browCur = 0;

    const applyPerfScale = (nextScale: number) => {
      if (Math.abs(nextScale - perfScale) < 0.01) return;
      perfScale = nextScale;
      if (aw > 0 && ah > 0) {
        const effectiveDpr = Math.max(getMinDprFloor(), baseDpr * perfScale);
        renderer.setPixelRatio(effectiveDpr);
        renderer.setSize(aw * 1.16, ah * 1.1, false);
        needsPaint = true;
        paintNow();
      }
    };

    const stopLoop = () => {
      if (loopRafId) {
        window.cancelAnimationFrame(loopRafId);
        loopRafId = 0;
      }
      if (idleTimerId !== null) {
        window.clearTimeout(idleTimerId);
        idleTimerId = null;
      }
      lastFrameAt = 0;
    };

    const shouldRunLoop = () => {
      if (disposed || document.hidden || pageSuspended || contextLost || !mesh) {
        return false;
      }
      if (!wideQuery.matches) {
        return heroInView || soloInView;
      }
      const m = metrics;
      if (!m) return true;
      return (
        Math.abs(window.scrollY - smoothSy) > 0.5 ||
        window.scrollY <= m.roadTop + m.roadHeight + 120
      );
    };

    const ensureBlinkScheduled = () => {
      if (
        blinkTimer === null &&
        !disposed &&
        !document.hidden &&
        !pageSuspended &&
        !contextLost &&
        shouldRunLoop()
      ) {
        scheduleBlink();
      }
    };

    const applyShaderAndGeometryTier = (
      nextLite: boolean,
      reason?: GraphicsDowngradeReason
    ) => {
      if (disposed || !mesh) return;
      const effectiveLite = hardwareConstrained ? true : nextLite;
      if (reason) {
        reportRuntimeDowngradeRef.current(reason);
      }
      if (effectiveLite === useLiteShader) {
        aw = 0;
        ah = 0;
        if (metrics) {
          const w = currentParked === soloAnchor ? metrics.soloWidth : metrics.heroWidth;
          const h = currentParked === soloAnchor ? metrics.soloHeight : metrics.heroHeight;
          if (w >= 10 && h >= 10) fit(w, h);
        }
        return;
      }

      if (!effectiveLite && !uniforms.dep.value) {
        loadTex(assets.depthSrc)
          .then((depthTex) => {
            if (disposed) {
              depthTex.dispose();
              return;
            }
            uniforms.dep.value = depthTex;
            applyShaderAndGeometryTier(false);
          })
          .catch(() => {
            reportRuntimeDowngradeRef.current("shader-fallback");
          });
        return;
      }

      useLiteShader = effectiveLite;
      material.vertexShader = effectiveLite
        ? assets.vertexShaderLite
        : assets.vertexShader;
      material.fragmentShader = effectiveLite
        ? assets.fragmentShaderLite
        : assets.fragmentShader;
      material.needsUpdate = true;

      const oldGeometry = mesh.geometry;
      mesh.geometry = new THREE.PlaneGeometry(
        1,
        1,
        effectiveLite
          ? 2
          : isTouchOrMobile
            ? currentTier === "high"
              ? 64
              : 48
            : 128,
        effectiveLite
          ? 2
          : isTouchOrMobile
            ? currentTier === "high"
              ? 56
              : 40
            : 110
      );
      oldGeometry.dispose();

      aw = 0;
      ah = 0;
      needsPaint = true;
      if (metrics) {
        const w = currentParked === soloAnchor ? metrics.soloWidth : metrics.heroWidth;
        const h = currentParked === soloAnchor ? metrics.soloHeight : metrics.heroHeight;
        if (w >= 10 && h >= 10) fit(w, h);
      }
    };

    applyTierRef.current = (tier: GraphicsTier) => {
      if (disposed) return;
      currentTier = hardwareConstrained ? "constrained" : tier;
      const shouldLite = hardwareConstrained || currentTier === "constrained";
      applyShaderAndGeometryTier(shouldLite);
      if (shouldLite) {
        startupSampled = true;
      }
    };

    const scheduleNextFrame = (quietIdle: boolean, idleDelayMs = 50) => {
      if (!shouldRunLoop() || loopRafId || idleTimerId !== null) return;
      if (quietIdle) {
        idleTimerId = window.setTimeout(() => {
          idleTimerId = null;
          lastFrameAt = 0;
          if (shouldRunLoop() && !loopRafId) {
            loopRafId = window.requestAnimationFrame(frame);
          }
        }, idleDelayMs);
      } else {
        loopRafId = window.requestAnimationFrame(frame);
      }
    };

    function wakeLoop() {
      if (!shouldRunLoop()) return;
      ensureBlinkScheduled();
      if (idleTimerId !== null) {
        window.clearTimeout(idleTimerId);
        idleTimerId = null;
      }
      if (!loopRafId) {
        lastFrameAt = 0;
        wakeGraceUntil = performance.now() + 2000;
        loopRafId = window.requestAnimationFrame(frame);
      }
    }

    wakeForAudioRef.current = () => {
      if (disposed || document.hidden || pageSuspended) return;
      if (fallbackActive || contextLost) {
        startFallbackSpeechLoop();
        return;
      }
      markActive();
      slowStreak = 0;
      emaOverrun = 0;
      if (perfScale < 1) {
        lastScaleChangeAt = performance.now();
        applyPerfScale(1);
      }
      needsPaint = true;
      if (mesh) {
        place();
        wakeLoop();
        ensureBlinkScheduled();
      }
    };

    const frame = (nowTs: number) => {
      loopRafId = 0;
      if (!shouldRunLoop() || !mesh) {
        stopLoop();
        return;
      }

      const now = nowTs || performance.now();
      const frameDt =
        lastFrameAt > 0 ? Math.min(50, Math.max(4, now - lastFrameAt)) : 16.67;

      let journeyGliding = false;
      if (wideQuery.matches) {
        const rawSy = window.scrollY;
        const syDiff = rawSy - smoothSy;
        const jumpLimit = Math.max(1200, window.innerHeight * 1.8);
        if (Math.abs(syDiff) < 0.35 || Math.abs(syDiff) > jumpLimit) {
          smoothSy = rawSy;
        } else {
          smoothSy += syDiff * (1 - Math.exp(-frameDt / 52));
          journeyGliding = true;
        }
        place(smoothSy);
      } else {
        place();
      }

      if (!wideQuery.matches && !heroInView && !soloInView) {
        stopLoop();
        return;
      }
      if (!seen && !journeyGliding) {
        stopLoop();
        return;
      }

      const t = now / 1000;
      const audioPlaying = isAudioPlayingRef.current();
      const speechActive = audioPlaying || isSpeakingRef.current;
      const talking = audioPlaying;
      const isBlinking = now < isBlinkingUntil;
      const isScrollingNow = isTouchOrMobile && now < scrollingUntil;
      if (speechActive || journeyGliding) {
        lastActivityAt = now;
      }

      const mobileInterval =
        speechActive || isBlinking
          ? 16
          : isScrollingNow
            ? useLiteShader
              ? 48
              : currentTier === "high"
                ? 30
                : 38
            : useLiteShader
              ? 46
              : currentTier === "high"
                ? 32
                : 38;
      if (isTouchOrMobile && !needsPaint) {
        if (now - lastRenderAt < mobileInterval) {
          scheduleNextFrame(false);
          return;
        }
        lastRenderAt = now;
      }

      const isQuietDesktopIdle =
        !isTouchOrMobile &&
        !speechActive &&
        !isBlinking &&
        !journeyGliding &&
        now - lastActivityAt > 4000;
      const isQuietMobileIdle =
        isTouchOrMobile &&
        !speechActive &&
        !isBlinking &&
        !isScrollingNow &&
        now - lastActivityAt > 3200;
      const targetInterval = isTouchOrMobile ? mobileInterval : 16.67;

      if (
        !startupSampled &&
        isTouchOrMobile &&
        !useLiteShader &&
        revealCompletedAt > 0 &&
        now > revealCompletedAt + 350 &&
        !isScrollingNow &&
        !isQuietMobileIdle &&
        lastFrameAt > 0
      ) {
        const dtRaw = now - lastFrameAt;
        if (dtRaw > 4 && dtRaw < 120) {
          startupSamples.push(dtRaw);
          if (startupSamples.length >= 28) {
            startupSampled = true;
            const sorted = [...startupSamples].sort((a, b) => a - b);
            const p95 = sorted[Math.floor(sorted.length * 0.95)] ?? 0;
            if (p95 > 42) {
              currentTier = "constrained";
              applyShaderAndGeometryTier(true, "frame-p95");
            }
          }
        }
      }

      if (speechActive) {
        slowStreak = 0;
        emaOverrun = 0;
        if (perfScale < 1) {
          lastScaleChangeAt = now;
          applyPerfScale(1);
        }
      } else if (
        lastFrameAt > 0 &&
        !isQuietDesktopIdle &&
        !isScrollingNow &&
        now > wakeGraceUntil
      ) {
        const dt = now - lastFrameAt;
        if (dt > 4 && dt < 140) {
          const overrun = Math.max(0, dt - targetInterval);
          emaOverrun = emaOverrun * 0.88 + overrun * 0.12;
          const cooldownElapsed = now - lastScaleChangeAt >= 3500;
          if (emaOverrun > 22) {
            slowStreak += 1;
            fastStreak = 0;
            if (slowStreak >= 30 && cooldownElapsed) {
              slowStreak = 0;
              if (perfScale > 0.88) {
                lastScaleChangeAt = now;
                applyPerfScale(0.88);
              }
            }
          } else if (emaOverrun < 5) {
            fastStreak += 1;
            slowStreak = 0;
            if (fastStreak >= 40 && cooldownElapsed) {
              fastStreak = 0;
              if (perfScale < 1) {
                lastScaleChangeAt = now;
                applyPerfScale(1);
              }
            }
          } else {
            slowStreak = Math.max(0, slowStreak - 1);
            fastStreak = Math.max(0, fastStreak - 1);
          }
        }
      }
      lastFrameAt = now;

      const idleTimeout = isFinePointer ? 3500 : 2200;
      const idle = talking || now - moved > idleTimeout;
      const tx = idle ? Math.sin(t * 0.5) * (talking ? 0.18 : 0.4) : aim.x;
      const ty = idle ? Math.sin(t * 0.37) * 0.16 : aim.y;

      const curAlpha = 1 - Math.exp(-frameDt / 320);
      cur.x += (tx - cur.x) * curAlpha;
      cur.y += (ty - cur.y) * curAlpha;

      const mouthSample = sampleMouthRef.current();
      const mo = mouthSample[0];
      const mw = mouthSample[1];
      uniforms.mo.value += (mo - uniforms.mo.value) * 0.55;
      uniforms.mw.value += (mw - uniforms.mw.value) * 0.4;

      let targetEmpX = 0;
      let targetEmpY = 0;
      let targetEmpZ = 0;
      let targetEmpLight = 0;
      let targetBrow =
        Math.sin(t * 0.43) * 0.7 +
        Math.max(0, Math.sin(t * 0.21)) * 1.3 +
        clamp(-cur.y, 0, 1) * 1.5;

      if (talking) {
        const cueState = getVoiceCueStateRef.current();
        const emphasis = VOICE_CUE_EMPHASES[cueState.cueIndex] ?? "welcome";
        const pulse = Math.sin(clamp(cueState.cueProgress, 0, 1) * Math.PI);

        if (emphasis === "welcome" || emphasis === "warm") {
          targetEmpX = 0.018 * pulse;
          targetEmpZ = 0.01 * pulse;
          targetEmpLight = 0.14 * pulse;
          targetBrow += (emphasis === "welcome" ? 3.6 : 1.6) * pulse;
        } else if (emphasis === "workshops" || emphasis === "finals") {
          targetEmpX = 0.024 * pulse;
          targetEmpY = (emphasis === "workshops" ? -0.022 : 0.022) * pulse;
          targetEmpLight = 0.22 * pulse;
          targetBrow += 2.5 * pulse;
        } else if (emphasis === "inspire" || emphasis === "cta") {
          targetEmpX = -0.014 * pulse;
          targetEmpZ = -0.012 * pulse;
          targetEmpLight = 0.26 * pulse;
          targetBrow += 3.6 * pulse;
        } else {
          targetEmpX = 0.012 * pulse;
          targetEmpLight = 0.1 * pulse;
          targetBrow += 1.6 * pulse;
        }
        targetBrow += 1.4 * uniforms.mo.value;
      }

      targetBrow -= 1.3 * uniforms.blink.value;
      const browAlpha = 1 - Math.exp(-frameDt / 110);
      const empAlpha = 1 - Math.exp(-frameDt / 200);
      const journeyAlpha = 1 - Math.exp(-frameDt / 140);
      browCur += (targetBrow - browCur) * browAlpha;
      uniforms.brow.value = browCur;

      empX += (targetEmpX - empX) * empAlpha;
      empY += (targetEmpY - empY) * empAlpha;
      empZ += (targetEmpZ - empZ) * empAlpha;
      empLight += (targetEmpLight - empLight) * empAlpha;

      journeyYaw += (targetJourneyYaw - journeyYaw) * journeyAlpha;
      journeyTilt += (targetJourneyTilt - journeyTilt) * journeyAlpha;

      const rotScale = useLiteShader ? 0.25 : 1;
      mesh.rotation.y = (cur.x * 0.17 + empY + journeyYaw) * rotScale;
      mesh.rotation.x =
        (cur.y * 0.06 +
          empX +
          (talking ? Math.sin(t * 2.7) * 0.012 + uniforms.mo.value * 0.008 : 0)) *
        rotScale;
      mesh.rotation.z =
        (empZ + journeyTilt + (talking ? Math.sin(t * 1.1) * 0.006 : 0)) *
        rotScale;
      mesh.position.set(
        cur.x * aw * 0.008 * rotScale,
        (mesh.userData.y as number) + Math.sin(t * 1.3) * ah * 0.003,
        0
      );

      if (now > nextSaccade) {
        sx = (Math.random() - 0.5) * 2.2;
        sy2 = (Math.random() - 0.5) * 0.9;
        nextSaccade = now + 900 + Math.random() * 1800;
      }

      const gazeAlpha = 1 - Math.exp(-frameDt / 50);
      const targetGazeX = (talking ? 0 : tx * 5 + journeyYaw * 14 * rotScale) + sx;
      const targetGazeY = (talking ? 0 : ty * 2.5) + sy2;
      uniforms.gaze.value.x += (targetGazeX - uniforms.gaze.value.x) * gazeAlpha;
      uniforms.gaze.value.y += (targetGazeY - uniforms.gaze.value.y) * gazeAlpha;
      uniforms.light.value = cur.x + empLight * 0.6;
      uniforms.lightY.value = cur.y - empLight * 0.45;
      uniforms.time.value = t;
      renderer.render(scene, cam);
      needsPaint = false;

      if (isQuietMobileIdle) {
        scheduleNextFrame(true, useLiteShader ? 95 : 80);
      } else {
        scheduleNextFrame(isQuietDesktopIdle, 50);
      }
    };

    const restorePictureFallback = () => {
      const pic = heroAnchor.querySelector<HTMLElement>("picture");
      if (pic) {
        pic.style.opacity = "1";
        pic.style.filter = "";
      }
    };

    const initialDepthPromise = useLiteShader
      ? Promise.resolve(null as THREE.Texture | null)
      : loadTex(assets.depthSrc);
    const initialMobileChestPromise = mobileChestQuery.matches
      ? loadTex(assets.mobileChestSrc)
      : Promise.resolve(null as THREE.Texture | null);

    Promise.all([
      loadTex(assets.bustSrc),
      initialDepthPromise,
      loadTex(assets.lidsSrc),
      loadTex(assets.lashSrc),
      initialMobileChestPromise,
    ])
      .then(([bustTex, depthTex, lidsTex, lashTex, chestTex]) => {
        if (disposed) {
          bustTex.dispose();
          depthTex?.dispose();
          lidsTex.dispose();
          lashTex.dispose();
          chestTex?.dispose();
          return;
        }

        [bustTex, lidsTex, lashTex].forEach(configurePortraitTexture);
        bustTexture = bustTex;
        if (chestTex) {
          mobileChestTexture = configurePortraitTexture(chestTex);
        }

        uniforms.map.value =
          mobileChestQuery.matches && mobileChestTexture
            ? mobileChestTexture
            : bustTex;
        uniforms.faceMap.value.copy(
          mobileChestQuery.matches && mobileChestTexture
            ? MOBILE_CHEST_FACE_MAP
            : IDENTITY_FACE_MAP
        );
        uniforms.dep.value = depthTex;
        uniforms.lids.value = lidsTex;
        uniforms.lashes.value = lashTex;

        const geometry = new THREE.PlaneGeometry(
          1,
          1,
          useLiteShader
            ? 2
            : isTouchOrMobile
              ? currentTier === "high"
                ? 64
                : 48
              : 128,
          useLiteShader
            ? 2
            : isTouchOrMobile
              ? currentTier === "high"
                ? 56
                : 40
              : 110
        );
        mesh = new THREE.Mesh(geometry, material);
        mesh.userData.y = 0;
        scene.add(mesh);
        // Reset cached size so fit() always sizes and positions the newly created mesh.
        aw = 0;
        ah = 0;

        root.classList.toggle("journey", wideQuery.matches);
        root.classList.add("gl");
        uniforms.reveal.value = 1;
        uniforms.blink.value = 0;
        measureMetrics();
        place();
        measureMetrics();
        place();

        // Ensure the WebGL buffer is sized to the hero portrait before pixel verification,
        // even if section docks are still settling from initial layout.
        if ((aw === 0 || ah === 0) && metrics && metrics.heroWidth >= 10 && metrics.heroHeight >= 10) {
          fit(metrics.heroWidth, metrics.heroHeight);
        } else {
          paintNow();
        }

        // Verify that the face actually drew before hiding the static image
        const gl = renderer.getContext();
        const px = new Uint8Array(4);
        const sampleX = gl.drawingBufferWidth >> 1;
        const sampleRatios = [0.44, 0.5, 0.56, 0.62];
        let drewPortrait = false;
        if (gl.drawingBufferWidth >= 10 && gl.drawingBufferHeight >= 10) {
          for (const ratio of sampleRatios) {
            gl.readPixels(
              sampleX,
              Math.round(gl.drawingBufferHeight * ratio),
              1,
              1,
              gl.RGBA,
              gl.UNSIGNED_BYTE,
              px
            );
            if (
              (px[3] ?? 0) >= 200 &&
              (px[0] ?? 0) + (px[1] ?? 0) + (px[2] ?? 0) >= 60
            ) {
              drewPortrait = true;
              break;
            }
          }
        }
        if (!drewPortrait) {
          // Retry with lite shader once before falling back to DOM blink/lip-sync overlay
          if (!useLiteShader) {
            applyShaderAndGeometryTier(true, "shader-fallback");
            paintNow();
            if (gl.drawingBufferWidth >= 10 && gl.drawingBufferHeight >= 10) {
              gl.readPixels(
                sampleX,
                Math.round(gl.drawingBufferHeight * 0.5),
                1,
                1,
                gl.RGBA,
                gl.UNSIGNED_BYTE,
                px
              );
              drewPortrait =
                (px[3] ?? 0) >= 200 &&
                (px[0] ?? 0) + (px[1] ?? 0) + (px[2] ?? 0) >= 60;
            }
          }
          if (!drewPortrait) {
            root.classList.remove("gl");
            restorePictureFallback();
            reportRuntimeDowngradeRef.current("shader-fallback");
            mountFallback();
            return;
          }
        }

        uniforms.reveal.value = 1;
        uniforms.blink.value = 0;

        const runReveal = () => {
          if (disposed) return;
          revealCompletedAt = performance.now();
          gsap.fromTo(
            canvas,
            {
              opacity: 0,
              filter: "brightness(1.55) contrast(0.76)",
            },
            {
              opacity: 1,
              filter: "brightness(1) contrast(1)",
              duration: 0.42,
              delay: 0.04,
              ease: "power2.out",
              clearProps: "filter,opacity",
            }
          );
          // Brief "blink awake" beat right as the character settles into focus.
          gsap.delayedCall(0.22, () => {
            if (!disposed && !document.hidden && seen) {
              blink();
            }
          });
          if (revealFailsafeTimer !== null) {
            window.clearTimeout(revealFailsafeTimer);
          }
          revealFailsafeTimer = window.setTimeout(() => {
            revealFailsafeTimer = null;
            if (disposed) return;
            canvas.style.opacity = "";
            canvas.style.filter = "";
            uniforms.blink.value = 0;
            needsPaint = true;
            paintNow();
          }, 1400);
          scheduleBlink();
        };

        if (isReadyRef.current) {
          runReveal();
        } else {
          startRevealRef.current = runReveal;
        }

        wakeLoop();
      })
      .catch(() => {
        root.classList.remove("gl");
        restorePictureFallback();
        reportRuntimeDowngradeRef.current("shader-fallback");
        mountFallback();
      });

    let lastWidth = window.innerWidth;
    let lastHeight = window.innerHeight;
    let resizeDebounceTimer: number | null = null;
    const scheduleMobileMeasure = () => {
      if (resizeDebounceTimer !== null) {
        window.clearTimeout(resizeDebounceTimer);
      }
      resizeDebounceTimer = window.setTimeout(() => {
        resizeDebounceTimer = null;
        measureMetrics();
        place();
      }, 120);
    };
    const onWideChange = () => {
      lastWidth = window.innerWidth;
      lastHeight = window.innerHeight;
      if (mobileChestQuery.matches) {
        ensureMobileChestTexture();
      }
      measureMetrics();
      place();
      ScrollTrigger.refresh();
    };
    const onResize = () => {
      const nextWidth = window.innerWidth;
      const nextHeight = window.innerHeight;
      if (
        isTouchOrMobile &&
        Math.abs(nextWidth - lastWidth) < 2 &&
        Math.abs(nextHeight - lastHeight) < 120
      ) {
        return;
      }
      lastWidth = nextWidth;
      lastHeight = nextHeight;
      if (isTouchOrMobile) {
        scheduleMobileMeasure();
      } else {
        measureMetrics();
      }
    };
    const onObservedResize = () => {
      const nextWidth = window.innerWidth;
      const nextHeight = window.innerHeight;
      if (
        isTouchOrMobile &&
        Math.abs(nextWidth - lastWidth) < 2 &&
        Math.abs(nextHeight - lastHeight) < 120
      ) {
        return;
      }
      lastWidth = nextWidth;
      lastHeight = nextHeight;
      if (isTouchOrMobile) {
        scheduleMobileMeasure();
      } else {
        measureMetrics();
      }
    };
    const onContextLost = (event: Event) => {
      event.preventDefault();
      contextLost = true;
      if (blinkTimer !== null) {
        window.clearTimeout(blinkTimer);
        blinkTimer = null;
      }
      stopLoop();
      root.classList.remove("gl");
      restorePictureFallback();
      reportRuntimeDowngradeRef.current("context-lost");
      mountFallback();
    };
    const onContextRestored = () => {
      if (disposed || !mesh) return;
      contextLost = false;
      unmountFallback();
      [
        bustTexture,
        mobileChestTexture,
        uniforms.dep.value,
        uniforms.lids.value,
        uniforms.lashes.value,
      ].forEach((tex) => {
        if (tex) tex.needsUpdate = true;
      });
      perfScale = 1;
      emaOverrun = 0;
      slowStreak = 0;
      fastStreak = 0;
      wakeGraceUntil = performance.now() + 2000;
      aw = 0;
      ah = 0;
      root.classList.add("gl");
      needsPaint = true;
      measureMetrics();
      place();
      paintNow();
      wakeLoop();
      ensureBlinkScheduled();
    };
    const onVisibilityChange = () => {
      if (disposed || !mesh) return;
      if (document.hidden) {
        stopLoop();
        if (blinkTimer !== null) {
          window.clearTimeout(blinkTimer);
          blinkTimer = null;
        }
        return;
      }
      if (contextLost || pageSuspended) return;
      needsPaint = true;
      wakeGraceUntil = performance.now() + 2000;
      markActive();
      measureMetrics();
      place();
      paintNow();
      wakeLoop();
      ensureBlinkScheduled();
    };
    const onPageHide = () => {
      pageSuspended = true;
      stopLoop();
      if (blinkTimer !== null) {
        window.clearTimeout(blinkTimer);
        blinkTimer = null;
      }
    };
    const onPageShow = () => {
      pageSuspended = false;
      if (disposed || document.hidden || contextLost || !mesh) return;
      needsPaint = true;
      wakeGraceUntil = performance.now() + 2000;
      markActive();
      measureMetrics();
      place();
      paintNow();
      wakeLoop();
      ensureBlinkScheduled();
    };

    let soloObserver: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
      soloObserver = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.target === heroAnchor) {
              heroInView = entry.isIntersecting;
            } else if (entry.target === soloAnchor) {
              soloInView = entry.isIntersecting;
            }
          }
          if (!wideQuery.matches) {
            place();
            if (heroInView || soloInView) {
              markActive();
              wakeLoop();
              ensureBlinkScheduled();
            } else {
              stopLoop();
            }
          }
        },
        { rootMargin: "320px 0px" }
      );
      soloObserver.observe(heroAnchor);
      soloObserver.observe(soloAnchor);
    }

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(onObservedResize);
      resizeObserver.observe(heroAnchor);
      resizeObserver.observe(aboutAnchor);
      resizeObserver.observe(roadAnchor);
      resizeObserver.observe(soloAnchor);
      resizeObserver.observe(aboutSection);
      resizeObserver.observe(roadSection);
    }

    const onScrollRefresh = () => {
      if (disposed) return;
      measureMetrics();
      place();
      wakeLoop();
    };

    document.fonts?.ready.then(() => {
      if (disposed) return;
      measureMetrics();
      place();
      wakeLoop();
    });
    ScrollTrigger.addEventListener("refresh", onScrollRefresh);
    window.addEventListener("load", onScrollRefresh, { passive: true });
    wideQuery.addEventListener("change", onWideChange);
    mobileChestQuery.addEventListener("change", onWideChange);
    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("pagehide", onPageHide, { passive: true });
    window.addEventListener("pageshow", onPageShow, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);
    document.addEventListener("visibilitychange", onFallbackVisibility);
    mobileChestQuery.addEventListener("change", syncFallbackGeometry);
    canvas.addEventListener("webglcontextlost", onContextLost);
    canvas.addEventListener("webglcontextrestored", onContextRestored);

    return () => {
      disposed = true;
      startRevealRef.current = null;
      wakeForAudioRef.current = null;
      applyTierRef.current = null;
      if (blinkTimer !== null) window.clearTimeout(blinkTimer);
      if (revealFailsafeTimer !== null) window.clearTimeout(revealFailsafeTimer);
      if (resizeDebounceTimer !== null) window.clearTimeout(resizeDebounceTimer);
      stopLoop();
      unmountFallback();
      soloObserver?.disconnect();
      resizeObserver?.disconnect();
      if (isFinePointer) {
        window.removeEventListener("pointermove", onPointerMove);
      } else {
        window.removeEventListener("touchmove", onTouchParallax);
        window.removeEventListener("pointermove", onTouchPointerParallax);
      }
      window.removeEventListener("scroll", onAnyScroll);
      ScrollTrigger.removeEventListener("refresh", onScrollRefresh);
      window.removeEventListener("load", onScrollRefresh);
      wideQuery.removeEventListener("change", onWideChange);
      mobileChestQuery.removeEventListener("change", onWideChange);
      mobileChestQuery.removeEventListener("change", syncFallbackGeometry);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", onPageShow);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      document.removeEventListener("visibilitychange", onFallbackVisibility);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);
      if (currentParked) {
        currentParked.classList.remove("live");
      }
      root.classList.remove("gl");
      mesh?.geometry.dispose();
      material.dispose();
      bustTexture?.dispose();
      mobileChestTexture?.dispose();
      uniforms.dep.value?.dispose();
      uniforms.lids.value?.dispose();
      uniforms.lashes.value?.dispose();
      renderer.dispose();
      actor.remove();
    };
  }, [assets]);

  return <div ref={hostRef} />;
}
