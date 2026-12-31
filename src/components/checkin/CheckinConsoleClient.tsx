"use client";

import jsQR from "jsqr";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type {
  CheckinApiResponse,
  CheckinLookupTeam,
  CheckinOutcomeStatus,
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
type CameraFacing = "environment" | "user";

interface PersistedDeskState {
  readonly activeTab: DeskTab;
  readonly manualQuery: string;
  readonly facingMode: CameraFacing;
}

interface BannerState {
  readonly status: CheckinOutcomeStatus;
  readonly title: string;
  readonly message: string;
  readonly attendee?: CheckinApiResponse["attendee"];
}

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
    const date = new Date(iso);
    return date.toLocaleString([], {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function describeCameraError(err: unknown): string {
  if (typeof window !== "undefined" && !window.isSecureContext) {
    return "Camera requires HTTPS. Open this page over HTTPS or use Upload QR Photo below.";
  }
  const name = err instanceof Error ? err.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return "Camera permission was denied. Allow camera access in your browser settings or use Upload QR Photo.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return "No camera was found on this device. Use Upload QR Photo or Manual Lookup below.";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return "Camera is currently in use by another app. Close it and retry, or use Upload QR Photo.";
  }
  if (name === "OverconstrainedError") {
    return "Selected camera lens is unavailable. Try Flip Camera or Upload QR Photo.";
  }
  return "Unable to start live camera. Use Upload QR Photo or Manual Lookup below.";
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
  const [facingMode, setFacingMode] = useState<CameraFacing>("environment");
  const [myActivity, setMyActivity] =
    useState<readonly OperatorActivityItem[]>(initialMyActivity);
  const [isRefreshingActivity, setIsRefreshingActivity] = useState(false);

  const [banner, setBanner] = useState<BannerState | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const [manualInput, setManualInput] = useState("");
  const [rosterTeams, setRosterTeams] = useState<readonly CheckinLookupTeam[]>([]);
  const [selectedCodes, setSelectedCodes] = useState<ReadonlySet<string>>(
    () => new Set()
  );
  const [lookupError, setLookupError] = useState("");

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [isDecodingImage, setIsDecodingImage] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const lastScanRef = useRef<{ value: string; timestamp: number }>({
    value: "",
    timestamp: 0,
  });
  const isProcessingRef = useRef(false);
  const initialHandledRef = useRef(false);
  const restoredStateRef = useRef(false);

  const persistState = useCallback(
    (next: PersistedDeskState) => {
      try {
        window.sessionStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // Ignore storage quota/privacy mode failures
      }
    },
    [storageKey]
  );

  const triggerInvalidHaptic = useCallback(() => {
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.vibrate === "function"
    ) {
      navigator.vibrate([120, 60, 120]);
    }
  }, []);

  const mergeUpdatedTeam = useCallback((updated: CheckinLookupTeam) => {
    setRosterTeams((prev) => {
      const exists = prev.some((t) => t.teamCode === updated.teamCode);
      if (!exists) return [updated];
      return prev.map((t) => (t.teamCode === updated.teamCode ? updated : t));
    });
    // Clear checkboxes for members that are now checked in
    const checkedCodes = new Set(
      updated.members.filter((m) => m.checkedIn).map((m) => m.memberCode)
    );
    setSelectedCodes((prev) => {
      const next = new Set<string>();
      prev.forEach((code) => {
        if (!checkedCodes.has(code)) next.add(code);
      });
      return next;
    });
  }, []);

  const runLookup = useCallback(
    async (rawQuery: string, autoPreselect = true) => {
      const clean = rawQuery.trim();
      if (!clean) return;

      setLookupError("");
      setIsProcessing(true);
      try {
        const response = await fetch(
          `/api/v1/checkin?q=${encodeURIComponent(clean)}`
        );
        if (response.status === 401) {
          router.replace("/checkin/login?next=%2Fcheckin");
          router.refresh();
          return;
        }
        const body = (await response.json()) as
          | CheckinOverviewResponse
          | { ok: false; message: string };
        if (!response.ok || !body.ok) {
          setRosterTeams([]);
          setSelectedCodes(new Set());
          setLookupError(
            body.ok ? "Lookup failed." : body.message || "Invalid lookup query."
          );
          return;
        }

        if (body.myActivity) setMyActivity(body.myActivity);
        const matches =
          body.lookupMatches && body.lookupMatches.length > 0
            ? body.lookupMatches
            : body.lookupTeam
              ? [body.lookupTeam]
              : [];

        if (matches.length === 0) {
          setRosterTeams([]);
          setSelectedCodes(new Set());
          setLookupError(`No registered team or member found for "${clean}".`);
          return;
        }

        setRosterTeams(matches);
        if (autoPreselect) {
          const exactPassCode = detectExactMemberCode(clean);
          const nextSelected = new Set<string>();
          if (exactPassCode) {
            for (const team of matches) {
              const target = team.members.find(
                (m) => m.memberCode === exactPassCode && !m.checkedIn
              );
              if (target) nextSelected.add(target.memberCode);
            }
          }
          setSelectedCodes(nextSelected);
        }
      } catch {
        setLookupError("Network error during lookup. Please retry.");
      } finally {
        setIsProcessing(false);
      }
    },
    [router]
  );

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
      // Keep existing activity visible when offline
    } finally {
      setIsRefreshingActivity(false);
    }
  }, [router]);

  const submitCheckin = useCallback(
    async (input: string, source: CheckinSource) => {
      isProcessingRef.current = true;
      setIsProcessing(true);
      setLookupError("");

      try {
        const response = await fetch("/api/v1/checkin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ input, source }),
        });

        if (response.status === 401) {
          router.replace("/checkin/login?next=%2Fcheckin");
          router.refresh();
          return;
        }

        const body = (await response.json()) as CheckinApiResponse;
        if (body.myActivity) setMyActivity(body.myActivity);

        if (body.status === "TEAM_ROSTER" && body.team) {
          setBanner(null);
          setRosterTeams([body.team]);
          setSelectedCodes(new Set());
          setManualInput(body.team.teamCode);
          persistState({
            activeTab: "checkin",
            manualQuery: body.team.teamCode,
            facingMode,
          });
          return;
        }

        if (body.status === "CHECKED_IN_NOW") {
          setBanner({
            status: "CHECKED_IN_NOW",
            title: "CHECKED IN",
            message: body.message,
            attendee: body.attendee,
          });
          if (body.attendee) {
            setRosterTeams((prev) =>
              prev.map((team) =>
                team.teamCode === body.attendee?.teamCode
                  ? {
                      ...team,
                      members: team.members.map((m) =>
                        m.memberCode === body.attendee?.memberCode
                          ? {
                              ...m,
                              checkedIn: true,
                              checkedInAtIso: body.attendee.checkedInAtIso,
                            }
                          : m
                      ),
                    }
                  : team
              )
            );
          }
        } else if (body.status === "ALREADY_CHECKED_IN") {
          setBanner({
            status: "ALREADY_CHECKED_IN",
            title: "ALREADY CHECKED IN",
            message: body.message,
            attendee: body.attendee,
          });
        } else {
          triggerInvalidHaptic();
          setBanner({
            status: body.status ?? "INVALID_PASS",
            title: "INVALID OR UNRECOGNIZED PASS",
            message: body.message || "Pass verification failed.",
          });
        }
      } catch {
        triggerInvalidHaptic();
        setBanner({
          status: "INVALID_PASS",
          title: "CONNECTION ERROR",
          message: "Unable to reach the check-in server. Please retry.",
        });
      } finally {
        isProcessingRef.current = false;
        setIsProcessing(false);
      }
    },
    [facingMode, persistState, router, triggerInvalidHaptic]
  );

  const confirmRosterCheckin = useCallback(
    async (team: CheckinLookupTeam) => {
      const codes = team.members
        .filter((m) => !m.checkedIn && selectedCodes.has(m.memberCode))
        .map((m) => m.memberCode);
      if (codes.length === 0 || isProcessing) return;

      isProcessingRef.current = true;
      setIsProcessing(true);
      setLookupError("");

      try {
        const response = await fetch("/api/v1/checkin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            memberCodes: codes,
            source: "manual_button",
          }),
        });

        if (response.status === 401) {
          router.replace("/checkin/login?next=%2Fcheckin");
          router.refresh();
          return;
        }

        const body = (await response.json()) as CheckinApiResponse;
        if (body.myActivity) setMyActivity(body.myActivity);
        if (body.team) mergeUpdatedTeam(body.team);

        if (body.status === "CHECKED_IN_NOW") {
          setBanner({
            status: "CHECKED_IN_NOW",
            title: "CHECK-IN CONFIRMED",
            message: body.message,
            attendee: body.attendee,
          });
        } else if (body.status === "ALREADY_CHECKED_IN") {
          setBanner({
            status: "ALREADY_CHECKED_IN",
            title: "ALREADY CHECKED IN",
            message: body.message,
            attendee: body.attendee,
          });
        } else {
          triggerInvalidHaptic();
          setBanner({
            status: body.status ?? "INVALID_PASS",
            title: "CHECK-IN FAILED",
            message: body.message || "Could not confirm check-in.",
          });
        }
      } catch {
        triggerInvalidHaptic();
        setBanner({
          status: "INVALID_PASS",
          title: "CONNECTION ERROR",
          message: "Unable to reach the check-in server. Please retry.",
        });
      } finally {
        isProcessingRef.current = false;
        setIsProcessing(false);
      }
    },
    [isProcessing, mergeUpdatedTeam, router, selectedCodes, triggerInvalidHaptic]
  );

  // Restore saved tab / facing mode / lookup query across reloads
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
        const savedFacing: CameraFacing =
          parsed.facingMode === "user" ? "user" : "environment";
        const savedQuery =
          typeof parsed.manualQuery === "string" ? parsed.manualQuery : "";

        setActiveTab(savedTab);
        setFacingMode(savedFacing);
        if (savedQuery.trim()) {
          setManualInput(savedQuery);
          void runLookup(savedQuery, true);
        }
        if (savedTab === "activity") {
          void refreshMyActivity();
        }
      } catch {
        // Ignore invalid persisted state
      }
    }, 0);

    return () => window.clearTimeout(timer);
  }, [initialToken, refreshMyActivity, runLookup, storageKey]);

  // Auto-process QR URL opened from phone's native camera (/checkin?t=...)
  useEffect(() => {
    if (!initialToken || initialHandledRef.current) return;
    const tokenUrl = `/checkin?t=${encodeURIComponent(initialToken)}`;
    const timer = window.setTimeout(() => {
      if (initialHandledRef.current) return;
      initialHandledRef.current = true;
      window.history.replaceState(null, "", "/checkin");
      setActiveTab("checkin");
      void submitCheckin(tokenUrl, "qr_url");
    }, 0);
    return () => window.clearTimeout(timer);
  }, [initialToken, submitCheckin]);

  const stopCamera = useCallback(() => {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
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

  const submitCheckinRef = useRef(submitCheckin);
  useEffect(() => {
    submitCheckinRef.current = submitCheckin;
  }, [submitCheckin]);

  useEffect(() => {
    if (!cameraActive) return;

    let cancelled = false;
    const tick = () => {
      if (cancelled) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video && canvas && video.readyState >= 2) {
        const width = video.videoWidth;
        const height = video.videoHeight;
        if (width > 0 && height > 0) {
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(video, 0, 0, width, height);
            const imageData = ctx.getImageData(0, 0, width, height);
            const decoded = jsQR(imageData.data, width, height, {
              inversionAttempts: "attemptBoth",
            });

            if (decoded?.data) {
              const now = Date.now();
              const sameAsRecent =
                decoded.data === lastScanRef.current.value &&
                now - lastScanRef.current.timestamp < 2200;
              if (!sameAsRecent && !isProcessingRef.current) {
                lastScanRef.current = { value: decoded.data, timestamp: now };
                void submitCheckinRef.current(decoded.data, "qr_camera");
              }
            }
          }
        }
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, [cameraActive]);

  const startCamera = useCallback(
    async (requestedFacing: CameraFacing = facingMode) => {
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
          "Live camera scanning is unavailable in this browser. Use Upload QR Photo or Manual Lookup."
        );
        return;
      }

      stopCamera();

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: requestedFacing },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
        } catch (constraintErr) {
          const name = constraintErr instanceof Error ? constraintErr.name : "";
          if (name === "OverconstrainedError" || name === "NotFoundError") {
            stream = await navigator.mediaDevices.getUserMedia({
              video: true,
              audio: false,
            });
          } else {
            throw constraintErr;
          }
        }

        streamRef.current = stream;
        setCameraActive(true);

        window.requestAnimationFrame(() => {
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            void videoRef.current.play().catch(() => {
              setCameraError(
                "Tap Play or allow video playback, or use Upload QR Photo below."
              );
            });
          }
        });
      } catch (err) {
        stopCamera();
        setCameraError(describeCameraError(err));
      }
    },
    [facingMode, stopCamera]
  );

  const handleFlipCamera = async () => {
    const nextFacing: CameraFacing =
      facingMode === "environment" ? "user" : "environment";
    setFacingMode(nextFacing);
    persistState({
      activeTab,
      manualQuery: manualInput,
      facingMode: nextFacing,
    });
    if (cameraActive) {
      await startCamera(nextFacing);
    }
  };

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

        const maxDim = 1600;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) {
          setCameraError("Unable to decode image on this browser.");
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const imageData = ctx.getImageData(0, 0, width, height);
        const decoded = jsQR(imageData.data, width, height, {
          inversionAttempts: "attemptBoth",
        });

        if (!decoded?.data) {
          setCameraError(
            "No QR code found in that image. Try a clearer photo or use Manual Lookup."
          );
          return;
        }

        await submitCheckin(decoded.data, "qr_camera");
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    } catch {
      setCameraError(
        "Could not read the selected image. Try another photo or Manual Lookup."
      );
    } finally {
      setIsDecodingImage(false);
    }
  };

  const handleManualSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const clean = manualInput.trim();
    if (!clean || isProcessing) return;

    persistState({
      activeTab: "checkin",
      manualQuery: clean,
      facingMode,
    });
    await runLookup(clean, true);
  };

  const handleClearLookup = () => {
    setManualInput("");
    setRosterTeams([]);
    setSelectedCodes(new Set());
    setLookupError("");
    persistState({
      activeTab,
      manualQuery: "",
      facingMode,
    });
  };

  const handleTabChange = (nextTab: DeskTab) => {
    setActiveTab(nextTab);
    persistState({
      activeTab: nextTab,
      manualQuery: manualInput,
      facingMode,
    });
    if (nextTab === "activity") {
      stopCamera();
      void refreshMyActivity();
    }
  };

  const toggleMemberSelection = (memberCode: string) => {
    setSelectedCodes((prev) => {
      const next = new Set(prev);
      if (next.has(memberCode)) {
        next.delete(memberCode);
      } else {
        next.add(memberCode);
      }
      return next;
    });
  };

  const selectAllUnchecked = (team: CheckinLookupTeam) => {
    const unchecked = team.members
      .filter((m) => !m.checkedIn)
      .map((m) => m.memberCode);
    setSelectedCodes((prev) => {
      const next = new Set(prev);
      const allSelected = unchecked.every((code) => next.has(code));
      if (allSelected) {
        unchecked.forEach((code) => next.delete(code));
      } else {
        unchecked.forEach((code) => next.add(code));
      }
      return next;
    });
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

  const bannerTone =
    banner?.status === "CHECKED_IN_NOW"
      ? "success"
      : banner?.status === "ALREADY_CHECKED_IN"
        ? "warning"
        : "error";

  return (
    <main className={`${styles.page} ${styles.gridBg}`}>
      <div className={styles.consoleShell}>
        <header className={styles.topbar}>
          <div className={styles.operatorMeta}>
            <span className={styles.eyebrow}>INSPIHER{"{TECH}"} V5.0 · DESK</span>
            <span className={styles.operatorName} data-operator-name>
              {operator.displayName}
            </span>
          </div>
          <button
            type="button"
            className={styles.logoutBtn}
            onClick={handleLogout}
            data-logout-btn
          >
            Sign out
          </button>
        </header>

        <nav className={styles.tabBar} aria-label="Check-in desk views">
          <button
            type="button"
            className={styles.tabBtn}
            data-active={activeTab === "checkin"}
            onClick={() => handleTabChange("checkin")}
            data-tab="checkin"
          >
            Check-In
          </button>
          <button
            type="button"
            className={styles.tabBtn}
            data-active={activeTab === "activity"}
            onClick={() => handleTabChange("activity")}
            data-tab="activity"
          >
            My Activity
            <span className={styles.tabCount}>{myActivity.length}</span>
          </button>
        </nav>

        {!dbConfigured && (
          <div className={styles.alertWarn}>
            Database is not configured on this server.
          </div>
        )}

        {activeTab === "checkin" ? (
          <>
            {banner && (
              <section
                className={styles.resultBanner}
                data-tone={bannerTone}
                data-checkin-banner={banner.status}
                aria-live="polite"
              >
                <div className={styles.resultBadgeRow}>
                  <span className={styles.resultBadge}>{banner.title}</span>
                  <button
                    type="button"
                    className={styles.dismissBtn}
                    onClick={() => setBanner(null)}
                  >
                    Dismiss
                  </button>
                </div>

                {banner.attendee ? (
                  <>
                    <div className={styles.resultName}>
                      {banner.attendee.preferredName}
                    </div>
                    <p className={styles.bannerMessage}>{banner.message}</p>
                    <dl className={styles.resultMetaGrid}>
                      <div>
                        <dt>Pass Code</dt>
                        <dd>{banner.attendee.memberCode}</dd>
                      </div>
                      <div>
                        <dt>Role</dt>
                        <dd>{banner.attendee.roleLabel}</dd>
                      </div>
                      <div>
                        <dt>Team</dt>
                        <dd>{banner.attendee.teamName}</dd>
                      </div>
                      <div>
                        <dt>
                          {banner.status === "ALREADY_CHECKED_IN"
                            ? "Checked In At"
                            : "Time"}
                        </dt>
                        <dd>
                          {formatLocalTime(banner.attendee.checkedInAtIso)}
                        </dd>
                      </div>
                    </dl>
                  </>
                ) : (
                  <p className={styles.bannerMessage}>{banner.message}</p>
                )}
              </section>
            )}

            <section className={styles.panelCard}>
              <div className={styles.scannerHeader}>
                <span className={styles.eyebrow}>LIVE QR SCANNER</span>
                <div className={styles.cameraActions}>
                  <button
                    type="button"
                    className={`btn ${cameraActive ? "ghost" : ""}`}
                    onClick={
                      cameraActive ? stopCamera : () => void startCamera()
                    }
                    data-toggle-camera
                  >
                    {cameraActive ? "Stop Camera" : "Open Camera"}
                  </button>
                  {cameraActive && (
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => void handleFlipCamera()}
                      data-flip-camera
                    >
                      {facingMode === "environment" ? "Front Lens" : "Back Lens"}
                    </button>
                  )}
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    disabled={isDecodingImage || isProcessing}
                    onClick={() => fileInputRef.current?.click()}
                    data-upload-qr-btn
                  >
                    {isDecodingImage ? "Reading..." : "Upload QR Photo"}
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className={styles.hiddenCanvas}
                    onChange={(e) => void handleQrImageUpload(e)}
                  />
                </div>
              </div>

              {cameraError && (
                <div className={styles.alertError} role="alert">
                  {cameraError}
                </div>
              )}

              {cameraActive && (
                <div className={styles.scannerFrame}>
                  <video
                    ref={videoRef}
                    className={styles.scannerVideo}
                    data-mirrored={facingMode === "user"}
                    playsInline
                    muted
                  />
                  <div className={styles.scannerReticle} aria-hidden="true" />
                  <canvas ref={canvasRef} className={styles.hiddenCanvas} />
                </div>
              )}
            </section>

            <section className={styles.panelCard}>
              <span className={styles.eyebrow}>MANUAL LOOKUP</span>
              <p className={styles.subtitle}>
                Search by team number (<strong>0005</strong>), team code, pass
                code, member name, or email.
              </p>

              <form onSubmit={handleManualSubmit} className={styles.lookupRow}>
                <input
                  type="text"
                  className={styles.input}
                  placeholder="0005, INSPT-0005, name, or email"
                  value={manualInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setManualInput(val);
                    persistState({
                      activeTab,
                      manualQuery: val,
                      facingMode,
                    });
                  }}
                  aria-label="Team number, pass code, name, or email"
                  data-manual-input
                />
                <div className={styles.lookupBtns}>
                  <button
                    type="submit"
                    className="btn"
                    disabled={isProcessing || !manualInput.trim()}
                    data-manual-submit
                  >
                    {isProcessing ? "Searching..." : "Search"}
                  </button>
                  {(manualInput || rosterTeams.length > 0) && (
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={handleClearLookup}
                    >
                      Clear
                    </button>
                  )}
                </div>
              </form>

              {lookupError && (
                <div className={styles.alertError} role="alert">
                  {lookupError}
                </div>
              )}

              {rosterTeams.map((team) => {
                const checkedCount = team.members.filter(
                  (m) => m.checkedIn
                ).length;
                const uncheckedMembers = team.members.filter(
                  (m) => !m.checkedIn
                );
                const selectedForTeam = uncheckedMembers.filter((m) =>
                  selectedCodes.has(m.memberCode)
                );
                const allUncheckedSelected =
                  uncheckedMembers.length > 0 &&
                  selectedForTeam.length === uncheckedMembers.length;

                return (
                  <div
                    key={team.teamCode}
                    className={styles.teamLookupBox}
                    data-team-lookup={team.teamCode}
                  >
                    <div className={styles.teamHeader}>
                      <div>
                        <div className={styles.memberRowCode}>
                          {team.teamCode}
                        </div>
                        <div className={styles.teamName}>{team.teamName}</div>
                        <div className={styles.memberRowSub}>
                          {team.universityName}
                        </div>
                      </div>
                      <span className={styles.teamProgressPill}>
                        {checkedCount} / {team.members.length} Checked In
                      </span>
                    </div>

                    <div className={styles.memberList}>
                      {team.members.map((member) => {
                        const isChecked =
                          member.checkedIn ||
                          selectedCodes.has(member.memberCode);
                        return (
                          <label
                            key={member.memberCode}
                            className={styles.memberCheckRow}
                            data-checked-in={member.checkedIn}
                            data-selected={
                              !member.checkedIn &&
                              selectedCodes.has(member.memberCode)
                            }
                            data-lookup-member={member.memberCode}
                          >
                            <input
                              type="checkbox"
                              className={styles.memberCheckbox}
                              checked={isChecked}
                              disabled={member.checkedIn || isProcessing}
                              onChange={() =>
                                toggleMemberSelection(member.memberCode)
                              }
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

                    {uncheckedMembers.length > 0 ? (
                      <div className={styles.rosterFooter}>
                        {uncheckedMembers.length > 1 && (
                          <button
                            type="button"
                            className={styles.textLinkBtn}
                            disabled={isProcessing}
                            onClick={() => selectAllUnchecked(team)}
                          >
                            {allUncheckedSelected
                              ? "Unselect all"
                              : "Select all remaining"}
                          </button>
                        )}
                        <button
                          type="button"
                          className={`btn ${styles.confirmBtn}`}
                          disabled={isProcessing || selectedForTeam.length === 0}
                          onClick={() => void confirmRosterCheckin(team)}
                          data-confirm-team-checkin={team.teamCode}
                        >
                          {isProcessing
                            ? "Confirming..."
                            : selectedForTeam.length > 0
                              ? `Confirm Check-In (${selectedForTeam.length})`
                              : "Select Members to Check In"}
                        </button>
                      </div>
                    ) : (
                      <div className={styles.allCheckedNote}>
                        All members in this team are checked in.
                      </div>
                    )}
                  </div>
                );
              })}
            </section>
          </>
        ) : (
          <section className={styles.panelCard} data-activity-panel>
            <div className={styles.scannerHeader}>
              <div>
                <span className={styles.eyebrow}>MY ACTIVITY</span>
                <p className={styles.subtitle}>
                  Check-ins confirmed by <strong>{operator.displayName}</strong>.
                </p>
              </div>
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
              <p className={styles.emptyActivity}>
                No check-ins recorded under your account yet.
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
    </main>
  );
}
