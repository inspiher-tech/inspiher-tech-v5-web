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
  CheckinStats,
  RecentScanItem,
} from "@/types/checkin";
import styles from "./CheckinViews.module.css";

interface CheckinConsoleClientProps {
  readonly operator: {
    readonly username: string;
    readonly displayName: string;
  };
  readonly initialToken: string | null;
  readonly initialStats: CheckinStats;
  readonly initialRecentScans: readonly RecentScanItem[];
  readonly dbConfigured: boolean;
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
      second: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function CheckinConsoleClient({
  operator,
  initialToken,
  initialStats,
  initialRecentScans,
  dbConfigured,
}: CheckinConsoleClientProps) {
  const router = useRouter();
  const [stats, setStats] = useState<CheckinStats>(initialStats);
  const [recentScans, setRecentScans] =
    useState<readonly RecentScanItem[]>(initialRecentScans);
  const [banner, setBanner] = useState<BannerState | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const [manualInput, setManualInput] = useState("");
  const [lookupMatches, setLookupMatches] = useState<
    readonly CheckinLookupTeam[]
  >([]);
  const [lookupError, setLookupError] = useState("");

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState("");

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const lastScanRef = useRef<{ value: string; timestamp: number }>({
    value: "",
    timestamp: 0,
  });
  const isProcessingRef = useRef(false);
  const initialHandledRef = useRef(false);

  const triggerInvalidHaptic = useCallback(() => {
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.vibrate === "function"
    ) {
      navigator.vibrate([120, 60, 120]);
    }
  }, []);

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
        if (body.stats) setStats(body.stats);
        if (body.recentScans) setRecentScans(body.recentScans);

        if (body.status === "CHECKED_IN_NOW") {
          setBanner({
            status: "CHECKED_IN_NOW",
            title: "VERIFIED & CHECKED IN",
            message: body.message,
            attendee: body.attendee,
          });
          // Keep team lookup panel synced if open for the same team
          setLookupMatches((prev) =>
            prev.map((team) =>
              body.attendee && team.teamCode === body.attendee.teamCode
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
            title: "INVALID OR TAMPERED PASS",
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
    [router, triggerInvalidHaptic]
  );

  // Instant auto-process when opened from phone's native camera (/checkin?t=...)
  useEffect(() => {
    if (!initialToken || initialHandledRef.current) return;
    initialHandledRef.current = true;
    const tokenUrl = `/checkin?t=${encodeURIComponent(initialToken)}`;
    window.history.replaceState(null, "", "/checkin");
    void submitCheckin(tokenUrl, "qr_url");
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
              inversionAttempts: "dontInvert",
            });

            if (decoded?.data) {
              const now = Date.now();
              const sameAsRecent =
                decoded.data === lastScanRef.current.value &&
                now - lastScanRef.current.timestamp < 2000;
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

  const startCamera = async () => {
    setCameraError("");
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setCameraError(
        "Camera scanning is unavailable on this browser. Use manual ticket lookup below."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);

      window.requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });
    } catch {
      stopCamera();
      setCameraError(
        "Camera permission denied or no camera available. Use manual ticket lookup below."
      );
    }
  };

  const handleManualLookupOrCheckin = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    const rawClean = manualInput.trim();
    if (!rawClean || isProcessing) return;

    const upper = rawClean.toUpperCase();
    setLookupError("");

    // Full member code -> immediate direct check-in + lookup roster context
    if (/^INSPT-\d{4,}#[1-3]$/.test(upper)) {
      await submitCheckin(upper, "manual_code");
      return;
    }

    // Team code, name, or email -> load matching team(s) for 1-tap check-in buttons
    try {
      setIsProcessing(true);
      const response = await fetch(
        `/api/v1/checkin?q=${encodeURIComponent(rawClean)}`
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
        setLookupMatches([]);
        setLookupError(
          body.ok ? "Lookup failed." : body.message || "Invalid lookup query."
        );
        return;
      }

      setStats(body.stats);
      setRecentScans(body.recentScans);
      const matches =
        body.lookupMatches && body.lookupMatches.length > 0
          ? body.lookupMatches
          : body.lookupTeam
            ? [body.lookupTeam]
            : [];
      if (matches.length === 0) {
        setLookupMatches([]);
        setLookupError(`No registered team or member found matching "${rawClean}".`);
      } else {
        setLookupMatches(matches);
      }
    } catch {
      setLookupError("Network error during manual lookup.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleLogout = async () => {
    stopCamera();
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
              {operator.displayName} ({operator.username})
            </span>
          </div>
          <div className={styles.topbarActions}>
            <span className={styles.counterPill} data-checkin-counter>
              Checked In: {stats.totalCheckedIn} / {stats.totalRegisteredMembers}
            </span>
            <button
              type="button"
              className={styles.logoutBtn}
              onClick={handleLogout}
              data-logout-btn
            >
              Sign out
            </button>
          </div>
        </header>

        {!dbConfigured && (
          <div className={styles.alertWarn}>
            Supabase environment variables are not configured on this server.
          </div>
        )}

        {banner && (
          <section
            className={styles.resultBanner}
            data-tone={bannerTone}
            data-checkin-banner={banner.status}
            aria-live="polite"
          >
            <div className={styles.resultBadgeRow}>
              <span className={styles.resultBadge}>{banner.title}</span>
              {banner.attendee && (
                <span className={styles.memberRowCode}>
                  {banner.attendee.memberCode}
                </span>
              )}
            </div>

            {banner.attendee ? (
              <>
                <div className={styles.resultName}>
                  {banner.attendee.preferredName}
                </div>
                <p>{banner.message}</p>
                <dl className={styles.resultMetaGrid}>
                  <div>
                    <dt>Role</dt>
                    <dd>{banner.attendee.roleLabel}</dd>
                  </div>
                  <div>
                    <dt>Team</dt>
                    <dd>{banner.attendee.teamName}</dd>
                  </div>
                  <div>
                    <dt>University</dt>
                    <dd>{banner.attendee.universityName}</dd>
                  </div>
                  <div>
                    <dt>
                      {banner.status === "ALREADY_CHECKED_IN"
                        ? "Originally Checked In"
                        : "Checked In At"}
                    </dt>
                    <dd>
                      {formatLocalTime(banner.attendee.checkedInAtIso)} by{" "}
                      {banner.attendee.checkedInByName}
                    </dd>
                  </div>
                </dl>
              </>
            ) : (
              <p>{banner.message}</p>
            )}
          </section>
        )}

        <section className={styles.panelCard}>
          <div className={styles.scannerHeader}>
            <div>
              <span className={styles.eyebrow}>LIVE QR SCANNER</span>
              <p className={styles.subtitle}>
                Scan attendee QR ticket directly, or open from phone camera URL.
              </p>
            </div>
            <button
              type="button"
              className={`btn ${cameraActive ? "ghost" : ""}`}
              onClick={cameraActive ? stopCamera : startCamera}
              data-toggle-camera
            >
              {cameraActive ? "Stop Camera" : "Open Camera Scanner"}
            </button>
          </div>

          {cameraError && <div className={styles.alertError}>{cameraError}</div>}

          {cameraActive && (
            <div className={styles.scannerFrame}>
              <video
                ref={videoRef}
                className={styles.scannerVideo}
                playsInline
                muted
              />
              <div className={styles.scannerReticle} aria-hidden="true" />
              <canvas ref={canvasRef} className={styles.hiddenCanvas} />
            </div>
          )}
        </section>

        <section className={styles.panelCard}>
          <span className={styles.eyebrow}>MANUAL TICKET &amp; ATTENDEE LOOKUP</span>
          <p className={styles.subtitle}>
            Enter Pass Code (<strong>INSPT-0001#1</strong>) for instant check-in,
            or search by Team Code, Member Name, or Email if mobile data is slow.
          </p>

          <form onSubmit={handleManualLookupOrCheckin} className={styles.lookupRow}>
            <input
              type="text"
              className={styles.input}
              placeholder="INSPT-0001#1, team code, name, or email"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              aria-label="Pass Code, Team Code, Name, or Email"
              data-manual-input
            />
            <button
              type="submit"
              className="btn"
              disabled={isProcessing || !manualInput.trim()}
              data-manual-submit
            >
              {isProcessing ? "Processing..." : "Lookup / Check In"}
            </button>
          </form>

          {lookupError && <div className={styles.alertError}>{lookupError}</div>}

          {lookupMatches.map((team) => (
            <div
              key={team.teamCode}
              className={styles.teamLookupBox}
              data-team-lookup={team.teamCode}
            >
              <div>
                <div className={styles.memberRowCode}>{team.teamCode}</div>
                <div className={styles.memberRowName}>{team.teamName}</div>
                <div className={styles.memberRowSub}>
                  {team.universityName} · {team.teamSize} Members
                </div>
              </div>

              {team.members.map((member) => (
                <div
                  key={member.memberCode}
                  className={styles.memberRow}
                  data-lookup-member={member.memberCode}
                >
                  <div className={styles.memberRowInfo}>
                    <span className={styles.memberRowCode}>
                      {member.memberCode} · {member.roleLabel}
                    </span>
                    <span className={styles.memberRowName}>
                      {member.preferredName}
                    </span>
                    <span className={styles.memberRowSub}>
                      {member.campusId}
                    </span>
                  </div>
                  {member.checkedIn ? (
                    <span className={styles.doneBadge}>
                      Checked in{" "}
                      {member.checkedInAtIso
                        ? formatLocalTime(member.checkedInAtIso)
                        : ""}
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="btn"
                      disabled={isProcessing}
                      onClick={() =>
                        void submitCheckin(member.memberCode, "manual_button")
                      }
                      data-checkin-member-btn={member.memberCode}
                    >
                      Check In
                    </button>
                  )}
                </div>
              ))}
            </div>
          ))}
        </section>

        <section className={styles.panelCard}>
          <span className={styles.eyebrow}>RECENT DESK SCANS (LAST 5)</span>
          {recentScans.length === 0 ? (
            <p className={styles.subtitle}>No scans recorded yet.</p>
          ) : (
            <div className={styles.recentList} data-recent-scans>
              {recentScans.map((scan) => (
                <div key={scan.id} className={styles.recentItem}>
                  <div>
                    <span className={styles.recentCode}>{scan.memberCode}</span>{" "}
                    <span className={styles.memberRowSub}>
                      · {scan.operatorDisplayName}
                    </span>
                  </div>
                  <div>
                    <span
                      className={styles.recentStatus}
                      data-status={scan.status}
                    >
                      {scan.status}
                    </span>{" "}
                    <span className={styles.memberRowSub}>
                      {formatLocalTime(scan.scannedAtIso)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
