"use client";

import jsQR from "jsqr";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type {
  CheckedInAttendeeDetails,
  CheckinApiResponse,
  CheckinLookupTeam,
  CheckinOverviewResponse,
  CheckinSource,
  OperatorActivityItem,
} from "@/types/checkin";
import styles from "./CheckinViews.module.css";

interface CheckinConsoleClientProps {
  readonly operator: {
    readonly username: string;
    readonly displayName: string;
  };
  readonly initialToken: string | null;
  readonly initialMyActivity: readonly OperatorActivityItem[];
  readonly dbConfigured: boolean;
}

type DeskTab = "checkin" | "activity";

interface PersistedDeskState {
  readonly activeTab: DeskTab;
  readonly manualQuery: string;
}

type PopupSheetState =
  | {
      readonly kind: "member";
      readonly attendee: CheckedInAttendeeDetails;
      readonly alreadyCheckedIn: boolean;
      readonly source: CheckinSource;
    }
  | {
      readonly kind: "team";
      readonly team: CheckinLookupTeam;
      readonly selectedCodes: ReadonlySet<string>;
    }
  | {
      readonly kind: "confirmed";
      readonly title: string;
      readonly subtitle: string;
      readonly detail: string;
    }
  | {
      readonly kind: "error";
      readonly title: string;
      readonly message: string;
    };

const SCAN_INTERVAL_MS = 180;
const SCAN_CANVAS_MAX_WIDTH = 540;
const SUGGEST_DEBOUNCE_MS = 180;
const SUCCESS_AUTO_CLOSE_MS = 1200;

function formatLocalTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function formatActivityTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString([], {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "OP";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

function describeCameraError(err: unknown): string {
  if (typeof window !== "undefined" && !window.isSecureContext) {
    return "Camera requires HTTPS. Open over HTTPS or use Upload QR Photo.";
  }
  const name = err instanceof Error ? err.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return "Camera permission denied. Allow access in browser settings or use Upload QR Photo.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return "No rear camera found on this device. Use Upload QR Photo or Lookup.";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return "Camera is busy in another app. Close it and retry, or use Upload QR Photo.";
  }
  return "Unable to start rear camera. Use Upload QR Photo or Lookup.";
}

function detectExactMemberCode(rawQuery: string): string | null {
  const trimmed = rawQuery.trim().toUpperCase();
  const match = trimmed.match(/^(?:INSPT|INPT)-?(\d{1,6})#([1-3])$/i);
  if (!match) return null;
  const num = (match[1] ?? "").padStart(4, "0");
  return `INSPT-${num}#${match[2]}`;
}

export function CheckinConsoleClient({
  operator,
  initialToken,
  initialMyActivity,
  dbConfigured,
}: CheckinConsoleClientProps) {
  const router = useRouter();
  const storageKey = `ihv5_checkin_state:${operator.username}`;

  const [activeTab, setActiveTab] = useState<DeskTab>("checkin");
  const [profileOpen, setProfileOpen] = useState(false);
  const [myActivity, setMyActivity] =
    useState<readonly OperatorActivityItem[]>(initialMyActivity);
  const [isRefreshingActivity, setIsRefreshingActivity] = useState(false);

  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<readonly CheckinLookupTeam[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [lookupError, setLookupError] = useState("");

  const [popup, setPopup] = useState<PopupSheetState | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [isDecodingImage, setIsDecodingImage] = useState(false);

  const profileMenuRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const scanCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number>(0);
  const autoCloseTimerRef = useRef<number>(0);
  const suggestAbortRef = useRef<AbortController | null>(null);
  const lastScanRef = useRef<{ value: string; ts: number }>({ value: "", ts: 0 });
  const scanPausedRef = useRef(false);
  const isSubmittingRef = useRef(false);
  const restoredStateRef = useRef(false);
  const initialHandledRef = useRef(false);

  const persistState = useCallback(
    (next: PersistedDeskState) => {
      try {
        window.sessionStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // Ignore privacy-mode or quota errors
      }
    },
    [storageKey]
  );

  const clearAutoClose = useCallback(() => {
    if (autoCloseTimerRef.current) {
      window.clearTimeout(autoCloseTimerRef.current);
      autoCloseTimerRef.current = 0;
    }
  }, []);

  const closePopup = useCallback(() => {
    clearAutoClose();
    setPopup(null);
    scanPausedRef.current = false;
  }, [clearAutoClose]);

  const scheduleAutoClose = useCallback(() => {
    clearAutoClose();
    autoCloseTimerRef.current = window.setTimeout(() => {
      autoCloseTimerRef.current = 0;
      setPopup(null);
      scanPausedRef.current = false;
    }, SUCCESS_AUTO_CLOSE_MS);
  }, [clearAutoClose]);

  useEffect(() => {
    return () => {
      clearAutoClose();
      suggestAbortRef.current?.abort();
    };
  }, [clearAutoClose]);

  // Close profile popover on outside click or Escape; close popup on Escape
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (
        profileOpen &&
        profileMenuRef.current &&
        !profileMenuRef.current.contains(event.target as Node)
      ) {
        setProfileOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (profileOpen) {
          setProfileOpen(false);
        } else if (popup && !isSubmittingRef.current) {
          closePopup();
        }
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [closePopup, popup, profileOpen]);

  // Pause scanner automatically whenever a popup sheet is open
  useEffect(() => {
    scanPausedRef.current = popup !== null || isSubmitting;
  }, [isSubmitting, popup]);

  const triggerErrorHaptic = useCallback(() => {
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.vibrate === "function"
    ) {
      navigator.vibrate([100, 50, 100]);
    }
  }, []);

  const updateCachedTeam = useCallback((updated: CheckinLookupTeam) => {
    setSuggestions((prev) =>
      prev.map((t) => (t.teamCode === updated.teamCode ? updated : t))
    );
  }, []);

  const refreshMyActivity = useCallback(async () => {
    setIsRefreshingActivity(true);
    try {
      const response = await fetch("/api/v1/checkin", { cache: "no-store" });
      if (response.status === 401) {
        router.replace("/checkin/login?next=%2Fcheckin");
        router.refresh();
        return;
      }
      const body = (await response.json()) as CheckinOverviewResponse;
      if (response.ok && body.ok && body.myActivity) {
        setMyActivity(body.myActivity);
      }
    } catch {
      // Keep last known activity visible
    } finally {
      setIsRefreshingActivity(false);
    }
  }, [router]);

  // Verify QR scan (NO silent auto-attend — always opens popup sheet)
  const verifyScannedQr = useCallback(
    async (rawInput: string, source: CheckinSource) => {
      if (isSubmittingRef.current) return;
      scanPausedRef.current = true;
      isSubmittingRef.current = true;
      setIsSubmitting(true);
      clearAutoClose();

      try {
        const response = await fetch("/api/v1/checkin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ input: rawInput, source, mode: "verify" }),
        });

        if (response.status === 401) {
          router.replace("/checkin/login?next=%2Fcheckin");
          router.refresh();
          return;
        }

        const body = (await response.json()) as CheckinApiResponse;
        if (body.myActivity) setMyActivity(body.myActivity);

        if (body.status === "TEAM_ROSTER" && body.team) {
          updateCachedTeam(body.team);
          setPopup({
            kind: "team",
            team: body.team,
            selectedCodes: new Set(),
          });
          return;
        }

        if (body.status === "VERIFIED_MEMBER" && body.attendee) {
          setPopup({
            kind: "member",
            attendee: body.attendee,
            alreadyCheckedIn: false,
            source,
          });
          return;
        }

        if (body.status === "ALREADY_CHECKED_IN" && body.attendee) {
          setPopup({
            kind: "member",
            attendee: body.attendee,
            alreadyCheckedIn: true,
            source,
          });
          return;
        }

        triggerErrorHaptic();
        setPopup({
          kind: "error",
          title: body.status === "NOT_FOUND" ? "Not Found" : "Invalid QR Pass",
          message: body.message || "This QR code could not be verified.",
        });
      } catch {
        triggerErrorHaptic();
        setPopup({
          kind: "error",
          title: "Connection Error",
          message: "Unable to verify QR code right now. Please retry.",
        });
      } finally {
        isSubmittingRef.current = false;
        setIsSubmitting(false);
      }
    },
    [clearAutoClose, router, triggerErrorHaptic, updateCachedTeam]
  );

  // Confirm check-in (from either Individual or Team Roster popup)
  const confirmMembers = useCallback(
    async (memberCodes: readonly string[], source: CheckinSource) => {
      if (memberCodes.length === 0 || isSubmittingRef.current) return;
      isSubmittingRef.current = true;
      setIsSubmitting(true);

      try {
        const response = await fetch("/api/v1/checkin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ memberCodes, source }),
        });

        if (response.status === 401) {
          router.replace("/checkin/login?next=%2Fcheckin");
          router.refresh();
          return;
        }

        const body = (await response.json()) as CheckinApiResponse;
        if (body.myActivity) setMyActivity(body.myActivity);
        if (body.team) updateCachedTeam(body.team);

        if (body.status === "CHECKED_IN_NOW") {
          const checkedNow =
            body.batchResults?.filter((r) => r.status === "CHECKED_IN_NOW") ?? [];
          setPopup({
            kind: "confirmed",
            title: "Checked In",
            subtitle:
              checkedNow.length === 1
                ? checkedNow[0]?.preferredName ?? checkedNow[0]?.memberCode ?? ""
                : `${checkedNow.length} Members Verified`,
            detail: body.message,
          });
          scheduleAutoClose();
          return;
        }

        if (body.status === "ALREADY_CHECKED_IN") {
          setPopup({
            kind: "error",
            title: "Already Checked In",
            message: body.message,
          });
          return;
        }

        triggerErrorHaptic();
        setPopup({
          kind: "error",
          title: "Check-In Failed",
          message: body.message || "Could not confirm attendance.",
        });
      } catch {
        triggerErrorHaptic();
        setPopup({
          kind: "error",
          title: "Connection Error",
          message: "Unable to confirm check-in. Please retry.",
        });
      } finally {
        isSubmittingRef.current = false;
        setIsSubmitting(false);
      }
    },
    [router, scheduleAutoClose, triggerErrorHaptic, updateCachedTeam]
  );

  // Instant debounced auto-suggest with AbortController
  useEffect(() => {
    const clean = query.trim();
    const isValidQuery = /^\d{1,6}$/.test(clean) || clean.length >= 2;

    if (!clean || !isValidQuery) {
      suggestAbortRef.current?.abort();
      const resetTimer = window.setTimeout(() => {
        setSuggestions([]);
        setIsSearching(false);
        setLookupError("");
      }, 0);
      return () => window.clearTimeout(resetTimer);
    }

    const controller = new AbortController();
    suggestAbortRef.current?.abort();
    suggestAbortRef.current = controller;

    const timer = window.setTimeout(async () => {
      setIsSearching(true);
      setLookupError("");
      try {
        const res = await fetch(
          `/api/v1/checkin?mode=suggest&q=${encodeURIComponent(clean)}`,
          {
            method: "GET",
            cache: "no-store",
            signal: controller.signal,
          }
        );

        if (res.status === 401) {
          router.replace("/checkin/login?next=%2Fcheckin");
          router.refresh();
          return;
        }

        const body = (await res.json()) as
          | CheckinOverviewResponse
          | { ok: false; message: string };
        if (controller.signal.aborted) return;

        if (!res.ok || !body.ok) {
          setSuggestions([]);
          setLookupError(body.ok ? "Lookup failed." : body.message || "Lookup failed.");
          return;
        }

        const matches =
          body.lookupMatches && body.lookupMatches.length > 0
            ? body.lookupMatches
            : body.lookupTeam
              ? [body.lookupTeam]
              : [];
        setSuggestions(matches);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setLookupError("Network error. Retrying when you type.");
      } finally {
        if (!controller.signal.aborted) {
          setIsSearching(false);
        }
      }
    }, SUGGEST_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, router]);

  // Restore activeTab / query from sessionStorage (StrictMode-safe)
  useEffect(() => {
    if (restoredStateRef.current || initialToken) return;
    const timer = window.setTimeout(() => {
      if (restoredStateRef.current) return;
      restoredStateRef.current = true;
      try {
        const raw = window.sessionStorage.getItem(storageKey);
        if (!raw) return;
        const parsed = JSON.parse(raw) as Partial<PersistedDeskState>;
        const savedTab: DeskTab =
          parsed.activeTab === "activity" ? "activity" : "checkin";
        const savedQuery =
          typeof parsed.manualQuery === "string" ? parsed.manualQuery : "";
        setActiveTab(savedTab);
        if (savedQuery) setQuery(savedQuery);
        if (savedTab === "activity") void refreshMyActivity();
      } catch {
        // Ignore corrupted sessionStorage
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [initialToken, refreshMyActivity, storageKey]);

  // Auto-verify token opened via native phone camera (/checkin?t=...)
  useEffect(() => {
    if (!initialToken || initialHandledRef.current) return;
    const tokenUrl = `/checkin?t=${encodeURIComponent(initialToken)}`;
    const timer = window.setTimeout(() => {
      if (initialHandledRef.current) return;
      initialHandledRef.current = true;
      window.history.replaceState(null, "", "/checkin");
      setActiveTab("checkin");
      void verifyScannedQr(tokenUrl, "qr_url");
    }, 0);
    return () => window.clearTimeout(timer);
  }, [initialToken, verifyScannedQr]);

  // Rear-camera-only lifecycle + throttled jsQR decoder (~5.5 fps)
  const stopCamera = useCallback(() => {
    if (scanTimerRef.current) {
      window.clearTimeout(scanTimerRef.current);
      scanTimerRef.current = 0;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  // Attach live stream once the <video> element renders
  useEffect(() => {
    if (!cameraActive || !streamRef.current || !videoRef.current) return;
    const video = videoRef.current;
    if (video.srcObject !== streamRef.current) {
      video.srcObject = streamRef.current;
    }
    void video.play().catch(() => {
      setCameraError("Tap Open Camera again or use Upload QR Photo.");
    });
  }, [cameraActive]);

  const verifyScannedQrRef = useRef(verifyScannedQr);
  useEffect(() => {
    verifyScannedQrRef.current = verifyScannedQr;
  }, [verifyScannedQr]);

  useEffect(() => {
    if (!cameraActive) return;

    let cancelled = false;
    const runScanStep = () => {
      if (cancelled) return;
      if (!document.hidden && !scanPausedRef.current && !isSubmittingRef.current) {
        const video = videoRef.current;
        const canvas = scanCanvasRef.current;
        if (video && canvas && video.readyState >= 2 && video.videoWidth > 0) {
          const scale = Math.min(1, SCAN_CANVAS_MAX_WIDTH / video.videoWidth);
          const width = Math.max(1, Math.round(video.videoWidth * scale));
          const height = Math.max(1, Math.round(video.videoHeight * scale));
          if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
          }
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(video, 0, 0, width, height);
            const imageData = ctx.getImageData(0, 0, width, height);
            const decoded = jsQR(imageData.data, width, height, {
              inversionAttempts: "dontInvert",
            });
            if (decoded?.data) {
              const now = Date.now();
              const isRepeat =
                decoded.data === lastScanRef.current.value &&
                now - lastScanRef.current.ts < 2500;
              if (!isRepeat) {
                lastScanRef.current = { value: decoded.data, ts: now };
                scanPausedRef.current = true;
                void verifyScannedQrRef.current(decoded.data, "qr_camera");
              }
            }
          }
        }
      }
      scanTimerRef.current = window.setTimeout(runScanStep, SCAN_INTERVAL_MS);
    };

    scanTimerRef.current = window.setTimeout(runScanStep, SCAN_INTERVAL_MS);
    return () => {
      cancelled = true;
      if (scanTimerRef.current) {
        window.clearTimeout(scanTimerRef.current);
        scanTimerRef.current = 0;
      }
    };
  }, [cameraActive]);

  const startCamera = useCallback(async () => {
    setCameraError("");
    if (typeof window !== "undefined" && !window.isSecureContext) {
      setCameraError(describeCameraError(null));
      return;
    }
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setCameraError(
        "Live camera unavailable in this browser. Use Upload QR Photo or Lookup."
      );
      return;
    }

    stopCamera();
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 640, max: 960 },
            height: { ideal: 480, max: 720 },
            frameRate: { ideal: 15, max: 24 },
          },
          audio: false,
        });
      } catch (err) {
        const name = err instanceof Error ? err.name : "";
        if (name === "OverconstrainedError" || name === "NotFoundError") {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        } else {
          throw err;
        }
      }

      streamRef.current = stream;
      scanPausedRef.current = false;
      setCameraActive(true);
    } catch (err) {
      stopCamera();
      setCameraError(describeCameraError(err));
    }
  }, [stopCamera]);

  const handleQrImageUpload = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setCameraError("");
    setIsDecodingImage(true);
    try {
      const objectUrl = URL.createObjectURL(file);
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error("Could not load image."));
          el.src = objectUrl;
        });

        const maxDim = 1400;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) {
          setCameraError("Unable to read image on this browser.");
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const imageData = ctx.getImageData(0, 0, width, height);
        const decoded = jsQR(imageData.data, width, height, {
          inversionAttempts: "attemptBoth",
        });

        if (!decoded?.data) {
          setCameraError("No QR code found in that image. Try a clearer photo.");
          return;
        }

        await verifyScannedQr(decoded.data, "qr_camera");
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    } catch {
      setCameraError("Could not decode the selected image. Try another photo.");
    } finally {
      setIsDecodingImage(false);
    }
  };

  const openTeamRosterPopup = (team: CheckinLookupTeam) => {
    const exactMemberCode = detectExactMemberCode(query);
    const initialSelected = new Set<string>();
    if (exactMemberCode) {
      const match = team.members.find(
        (m) => m.memberCode === exactMemberCode && !m.checkedIn
      );
      if (match) initialSelected.add(match.memberCode);
    }
    setPopup({
      kind: "team",
      team,
      selectedCodes: initialSelected,
    });
  };

  const togglePopupMember = (memberCode: string) => {
    setPopup((prev) => {
      if (!prev || prev.kind !== "team") return prev;
      const next = new Set(prev.selectedCodes);
      if (next.has(memberCode)) next.delete(memberCode);
      else next.add(memberCode);
      return { ...prev, selectedCodes: next };
    });
  };

  const toggleSelectAllPopup = () => {
    setPopup((prev) => {
      if (!prev || prev.kind !== "team") return prev;
      const unchecked = prev.team.members
        .filter((m) => !m.checkedIn)
        .map((m) => m.memberCode);
      const allSelected = unchecked.every((c) => prev.selectedCodes.has(c));
      return {
        ...prev,
        selectedCodes: allSelected ? new Set() : new Set(unchecked),
      };
    });
  };

  const handleTabChange = (nextTab: DeskTab) => {
    setActiveTab(nextTab);
    setProfileOpen(false);
    persistState({ activeTab: nextTab, manualQuery: query });
    if (nextTab === "activity") {
      stopCamera();
      void refreshMyActivity();
    }
  };

  const handleClearQuery = () => {
    suggestAbortRef.current?.abort();
    setQuery("");
    setSuggestions([]);
    setLookupError("");
    setIsSearching(false);
    persistState({ activeTab, manualQuery: "" });
  };

  const handleLogout = async () => {
    stopCamera();
    try {
      window.sessionStorage.removeItem(storageKey);
    } catch {
      // Ignore storage errors
    }
    await fetch("/api/v1/auth/logout", { method: "POST" });
    router.replace("/checkin/login");
    router.refresh();
  };

  const trimmedQuery = query.trim();
  const hasMinQuery = /^\d{1,6}$/.test(trimmedQuery) || trimmedQuery.length >= 2;

  const teamPopupCheckedCount =
    popup?.kind === "team"
      ? popup.team.members.filter((m) => m.checkedIn).length
      : 0;
  const teamPopupUnchecked =
    popup?.kind === "team" ? popup.team.members.filter((m) => !m.checkedIn) : [];
  const teamPopupSelectedList =
    popup?.kind === "team"
      ? teamPopupUnchecked.filter((m) => popup.selectedCodes.has(m.memberCode))
      : [];
  const teamPopupAllSelected =
    teamPopupUnchecked.length > 0 &&
    teamPopupSelectedList.length === teamPopupUnchecked.length;

  return (
    <main className={`${styles.deskPage} ${styles.gridBg}`}>
      <div className={styles.deskShell}>
        {/* Slim Single-Row Header */}
        <header className={styles.slimBar}>
          <div className={styles.deskBrand} aria-label="InspiHER Check-In Desk">
            <span className={styles.brandFull}>InspiHER Desk</span>
            <span className={styles.brandShort}>IH Desk</span>
          </div>

          <nav className={styles.inlineTabs} aria-label="Check-in desk views">
            <button
              type="button"
              className={styles.inlineTabBtn}
              data-active={activeTab === "checkin"}
              onClick={() => handleTabChange("checkin")}
              data-tab="checkin"
            >
              Check-In
            </button>
            <button
              type="button"
              className={styles.inlineTabBtn}
              data-active={activeTab === "activity"}
              onClick={() => handleTabChange("activity")}
              data-tab="activity"
            >
              My Activity
              <span className={styles.tabBadge}>{myActivity.length}</span>
            </button>
          </nav>

          <div className={styles.profileWrap} ref={profileMenuRef}>
            <button
              type="button"
              className={styles.avatarBtn}
              aria-label="Operator menu"
              aria-expanded={profileOpen}
              onClick={() => setProfileOpen((prev) => !prev)}
              data-profile-btn
            >
              {getInitials(operator.displayName)}
            </button>
            {profileOpen && (
              <div className={styles.profilePopover} role="menu">
                <div className={styles.profileName}>{operator.displayName}</div>
                <div className={styles.profileUser}>@{operator.username}</div>
                <button
                  type="button"
                  className={styles.popoverSignOut}
                  onClick={() => void handleLogout()}
                  data-logout-btn
                >
                  Sign out
                </button>
              </div>
            )}
          </div>
        </header>

        {!dbConfigured && (
          <div className={styles.alertWarn}>
            Database is not configured on this server.
          </div>
        )}

        {activeTab === "checkin" ? (
          <div className={styles.deskGrid}>
            {/* Left Column: Back-Camera Scanner */}
            <section className={styles.deskCard} aria-label="QR Scanner">
              <div className={styles.cardTopRow}>
                <span className={styles.eyebrow}>QR SCANNER</span>
                {cameraActive && (
                  <span className={styles.liveDot}>
                    <i aria-hidden="true" />
                    {popup ? "Paused" : "Live"}
                  </span>
                )}
              </div>

              <div className={styles.scannerControls}>
                <button
                  type="button"
                  className={`btn ${cameraActive ? "ghost" : ""} ${styles.compactBtn}`}
                  onClick={cameraActive ? stopCamera : () => void startCamera()}
                  data-toggle-camera
                >
                  {cameraActive ? "Stop Camera" : "Open Camera"}
                </button>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  disabled={isDecodingImage || isSubmitting}
                  onClick={() => fileInputRef.current?.click()}
                  data-upload-qr-btn
                >
                  {isDecodingImage ? "Reading..." : "Upload QR Photo"}
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className={styles.hiddenEl}
                  onChange={(e) => void handleQrImageUpload(e)}
                />
              </div>

              {cameraError && (
                <div className={styles.alertError} role="alert">
                  {cameraError}
                </div>
              )}

              <div
                className={styles.scannerFrame}
                data-active={cameraActive}
              >
                {cameraActive ? (
                  <>
                    <video
                      ref={videoRef}
                      className={styles.scannerVideo}
                      autoPlay
                      playsInline
                      muted
                    />
                    <div
                      className={styles.scannerReticle}
                      data-paused={popup !== null}
                      aria-hidden="true"
                    />
                  </>
                ) : (
                  <button
                    type="button"
                    className={styles.cameraPlaceholder}
                    onClick={() => void startCamera()}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      width="32"
                      height="32"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      aria-hidden="true"
                    >
                      <path d="M4 7V5a1 1 0 0 1 1-1h2M20 7V5a1 1 0 0 0-1-1h-2M4 17v2a1 1 0 0 0 1 1h2M20 17v2a1 1 0 0 1-1 1h-2" />
                      <rect x="7.5" y="7.5" width="9" height="9" rx="1.5" />
                    </svg>
                    <span>Tap to start rear camera</span>
                  </button>
                )}
                <canvas ref={scanCanvasRef} className={styles.hiddenEl} />
              </div>
            </section>

            {/* Right Column: Instant Auto-Suggest Lookup */}
            <section className={styles.deskCard} aria-label="Instant Lookup">
              <div className={styles.cardTopRow}>
                <span className={styles.eyebrow}>INSTANT LOOKUP</span>
                {isSearching && <span className={styles.searchSpinner} />}
              </div>

              <div className={styles.searchBox}>
                <input
                  type="text"
                  className={styles.searchInput}
                  placeholder="Type 0006, team, name, or email"
                  value={query}
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={80}
                  onChange={(e) => {
                    const val = e.target.value;
                    setQuery(val);
                    persistState({ activeTab, manualQuery: val });
                  }}
                  aria-label="Search team number, code, name, or email"
                  data-manual-input
                />
                {query && (
                  <button
                    type="button"
                    className={styles.clearXBtn}
                    onClick={handleClearQuery}
                    aria-label="Clear search"
                    data-clear-search
                  >
                    <svg
                      viewBox="0 0 24 24"
                      width="16"
                      height="16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      aria-hidden="true"
                    >
                      <path d="M18 6 6 18M6 6l12 12" />
                    </svg>
                  </button>
                )}
              </div>

              {lookupError && (
                <div className={styles.alertError} role="alert">
                  {lookupError}
                </div>
              )}

              <div className={styles.suggestList} data-suggest-list>
                {!trimmedQuery ? (
                  <p className={styles.suggestHint}>
                    Start typing to see instant team matches — tap any result to
                    open check-in.
                  </p>
                ) : !hasMinQuery ? (
                  <p className={styles.suggestHint}>
                    Type a team number (e.g. 0006) or at least 2 characters.
                  </p>
                ) : !isSearching && suggestions.length === 0 && !lookupError ? (
                  <p className={styles.suggestHint}>
                    No teams matching “{trimmedQuery}”.
                  </p>
                ) : (
                  suggestions.map((team) => {
                    const checked = team.members.filter((m) => m.checkedIn).length;
                    const memberPreview = team.members
                      .map((m) => m.preferredName)
                      .join(" · ");
                    return (
                      <button
                        key={team.teamCode}
                        type="button"
                        className={styles.suggestItem}
                        onClick={() => openTeamRosterPopup(team)}
                        data-suggest-team={team.teamCode}
                      >
                        <div className={styles.suggestMain}>
                          <div className={styles.suggestTop}>
                            <span className={styles.suggestCode}>
                              {team.teamCode}
                            </span>
                            <span className={styles.suggestTeamName}>
                              {team.teamName}
                            </span>
                          </div>
                          <span className={styles.suggestMembers}>
                            {memberPreview}
                          </span>
                        </div>
                        <span
                          className={styles.suggestCount}
                          data-full={checked === team.members.length}
                        >
                          {checked}/{team.members.length}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </section>
          </div>
        ) : (
          <section className={styles.deskCard} data-activity-panel>
            <div className={styles.cardTopRow}>
              <span className={styles.eyebrow}>MY ACTIVITY</span>
              <button
                type="button"
                className={styles.secondaryBtn}
                disabled={isRefreshingActivity}
                onClick={() => void refreshMyActivity()}
                data-refresh-activity
              >
                {isRefreshingActivity ? "Refreshing..." : "Refresh"}
              </button>
            </div>

            {myActivity.length === 0 ? (
              <p className={styles.suggestHint}>
                No check-ins confirmed under your account yet.
              </p>
            ) : (
              <div className={styles.activityList} data-my-activity-list>
                {myActivity.map((item) => (
                  <div key={item.id} className={styles.activityItem}>
                    <div className={styles.activityPrimary}>
                      <span className={styles.memberRowName}>
                        {item.memberName}
                      </span>
                      <span className={styles.memberRowSub}>
                        {item.roleLabel} ·{" "}
                        <strong className={styles.inlineCode}>
                          {item.memberCode}
                        </strong>{" "}
                        · {item.teamCode}
                      </span>
                    </div>
                    <span className={styles.activityTime}>
                      {formatActivityTime(item.scannedAtIso)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>

      {/* Verification & Roster Popup Sheet (Bottom Sheet on Mobile / Modal on Desktop) */}
      {popup && (
        <div
          className={styles.sheetBackdrop}
          role="dialog"
          aria-modal="true"
          data-checkin-popup={popup.kind}
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSubmitting) {
              closePopup();
            }
          }}
        >
          <div className={styles.sheetCard}>
            <div className={styles.sheetHandle} aria-hidden="true" />

            {popup.kind === "team" && (
              <>
                <div className={styles.sheetHeader}>
                  <div>
                    <div className={styles.suggestCode}>
                      {popup.team.teamCode}
                    </div>
                    <h2 className={styles.sheetTitle}>{popup.team.teamName}</h2>
                    <p className={styles.sheetSub}>
                      {popup.team.universityName} · {teamPopupCheckedCount} /{" "}
                      {popup.team.members.length} Checked In
                    </p>
                  </div>
                  <button
                    type="button"
                    className={styles.closeIconBtn}
                    onClick={closePopup}
                    aria-label="Close roster"
                    disabled={isSubmitting}
                  >
                    ×
                  </button>
                </div>

                <div className={styles.memberList}>
                  {popup.team.members.map((member) => {
                    const isChecked =
                      member.checkedIn ||
                      popup.selectedCodes.has(member.memberCode);
                    return (
                      <label
                        key={member.memberCode}
                        className={styles.memberCheckRow}
                        data-checked-in={member.checkedIn}
                        data-selected={
                          !member.checkedIn &&
                          popup.selectedCodes.has(member.memberCode)
                        }
                        data-lookup-member={member.memberCode}
                      >
                        <input
                          type="checkbox"
                          className={styles.memberCheckbox}
                          checked={isChecked}
                          disabled={member.checkedIn || isSubmitting}
                          onChange={() => togglePopupMember(member.memberCode)}
                        />
                        <div className={styles.memberRowInfo}>
                          <span className={styles.memberRowName}>
                            {member.preferredName}
                          </span>
                          <span className={styles.memberRowSub}>
                            <strong className={styles.inlineCode}>
                              {member.memberCode}
                            </strong>{" "}
                            · {member.roleLabel} · {member.campusId}
                          </span>
                        </div>
                        {member.checkedIn && (
                          <span className={styles.doneBadge}>
                            In{" "}
                            {member.checkedInAtIso
                              ? formatLocalTime(member.checkedInAtIso)
                              : ""}
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>

                <div className={styles.sheetFooter}>
                  {teamPopupUnchecked.length > 0 ? (
                    <>
                      {teamPopupUnchecked.length > 1 && (
                        <button
                          type="button"
                          className={styles.textLinkBtn}
                          disabled={isSubmitting}
                          onClick={toggleSelectAllPopup}
                        >
                          {teamPopupAllSelected
                            ? "Unselect all"
                            : "Select all remaining"}
                        </button>
                      )}
                      <button
                        type="button"
                        className={`btn ${styles.confirmBtn}`}
                        disabled={
                          isSubmitting || teamPopupSelectedList.length === 0
                        }
                        onClick={() =>
                          void confirmMembers(
                            teamPopupSelectedList.map((m) => m.memberCode),
                            "manual_button"
                          )
                        }
                        data-confirm-team-checkin={popup.team.teamCode}
                      >
                        {isSubmitting
                          ? "Confirming..."
                          : teamPopupSelectedList.length > 0
                            ? `Confirm Check-In (${teamPopupSelectedList.length})`
                            : "Select Members"}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className={`btn ${styles.confirmBtn}`}
                      onClick={closePopup}
                    >
                      Done — Next Attendee
                    </button>
                  )}
                </div>
              </>
            )}

            {popup.kind === "member" && (
              <>
                <div className={styles.sheetHeader}>
                  <div>
                    <span
                      className={styles.statusPill}
                      data-tone={popup.alreadyCheckedIn ? "warning" : "success"}
                    >
                      {popup.alreadyCheckedIn
                        ? "Already Checked In"
                        : "Verified"}
                    </span>
                    <h2 className={styles.sheetTitle}>
                      {popup.attendee.preferredName}
                    </h2>
                    <p className={styles.sheetSub}>
                      {popup.attendee.roleLabel} · {popup.attendee.teamName}
                    </p>
                  </div>
                  <button
                    type="button"
                    className={styles.closeIconBtn}
                    onClick={closePopup}
                    aria-label="Close"
                    disabled={isSubmitting}
                  >
                    ×
                  </button>
                </div>

                <dl className={styles.verifyGrid}>
                  <div>
                    <dt>Pass Code</dt>
                    <dd>{popup.attendee.memberCode}</dd>
                  </div>
                  <div>
                    <dt>Team Code</dt>
                    <dd>{popup.attendee.teamCode}</dd>
                  </div>
                  <div>
                    <dt>Campus ID</dt>
                    <dd>{popup.attendee.campusId}</dd>
                  </div>
                  {popup.alreadyCheckedIn && (
                    <div>
                      <dt>Checked In At</dt>
                      <dd>{formatLocalTime(popup.attendee.checkedInAtIso)}</dd>
                    </div>
                  )}
                </dl>

                <div className={styles.sheetFooter}>
                  {popup.alreadyCheckedIn ? (
                    <button
                      type="button"
                      className={`btn ghost ${styles.confirmBtn}`}
                      disabled
                    >
                      Already Checked In
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={`btn ${styles.confirmBtn}`}
                      disabled={isSubmitting}
                      onClick={() =>
                        void confirmMembers(
                          [popup.attendee.memberCode],
                          popup.source
                        )
                      }
                      data-confirm-member-checkin={popup.attendee.memberCode}
                    >
                      {isSubmitting ? "Confirming..." : "Confirm Check-In"}
                    </button>
                  )}
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={closePopup}
                    disabled={isSubmitting}
                  >
                    Next Scan
                  </button>
                </div>
              </>
            )}

            {popup.kind === "confirmed" && (
              <div className={styles.feedbackSheet}>
                <div className={styles.checkIconWrap} data-tone="success">
                  ✓
                </div>
                <h2 className={styles.sheetTitle}>{popup.title}</h2>
                <div className={styles.feedbackSubtitle}>{popup.subtitle}</div>
                <p className={styles.sheetSub}>{popup.detail}</p>
                <button
                  type="button"
                  className={`btn ${styles.confirmBtn}`}
                  onClick={closePopup}
                >
                  Next Scan
                </button>
              </div>
            )}

            {popup.kind === "error" && (
              <div className={styles.feedbackSheet}>
                <div className={styles.checkIconWrap} data-tone="error">
                  !
                </div>
                <h2 className={styles.sheetTitle}>{popup.title}</h2>
                <p className={styles.sheetSub}>{popup.message}</p>
                <button
                  type="button"
                  className={`btn ${styles.confirmBtn}`}
                  onClick={closePopup}
                >
                  Try Again
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
