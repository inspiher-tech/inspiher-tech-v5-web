"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowUpRightIcon } from "@/components/layout/Icons";
import styles from "./CheckinViews.module.css";

interface CheckinLoginClientProps {
  readonly nextPath: string;
}

export function CheckinLoginClient({ nextPath }: CheckinLoginClientProps) {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [lockSeconds, setLockSeconds] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (lockSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setLockSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockSeconds]);

  const formatCountdown = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting || lockSeconds > 0) return;

    const cleanUser = username.trim();
    if (!cleanUser || !password) {
      setErrorMsg("Enter both your operator username and password.");
      return;
    }

    setIsSubmitting(true);
    setErrorMsg("");

    try {
      const response = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: cleanUser,
          password,
          next: nextPath,
        }),
      });

      const body = (await response.json()) as {
        ok: boolean;
        message?: string;
        retryAfterSeconds?: number;
        redirectTo?: string;
      };

      if (!response.ok || !body.ok) {
        if (response.status === 429 && body.retryAfterSeconds) {
          setLockSeconds(body.retryAfterSeconds);
        }
        setErrorMsg(
          body.message ?? "Unable to sign in. Verify your credentials."
        );
        return;
      }

      router.replace(body.redirectTo || nextPath || "/checkin");
      router.refresh();
    } catch {
      setErrorMsg(
        "Network error reaching the authentication server. Please retry."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className={`${styles.page} ${styles.gridBg}`}>
      <div className={styles.centerShell}>
        <section className={styles.loginCard} aria-labelledby="checkin-login-title">
          <span className={styles.eyebrow}>INSPIHER{"{TECH}"} V5.0 · CHECK-IN DESK</span>
          <h1 id="checkin-login-title" className={styles.title}>
            Operator <em>Sign In</em>
          </h1>
          <p className={styles.subtitle}>
            Authorized event desk access for QR attendance verification.
          </p>

          {lockSeconds > 0 && (
            <div className={styles.alertWarn} role="status" data-rate-lock>
              Too many login attempts. Retry available in{" "}
              <strong>{formatCountdown(lockSeconds)}</strong>.
            </div>
          )}

          {errorMsg && (
            <div className={styles.alertError} role="alert" data-login-error>
              {errorMsg}
            </div>
          )}

          <form className={styles.form} onSubmit={handleSubmit} noValidate>
            <div className={styles.field}>
              <label className={styles.fieldLabel} htmlFor="op-username">
                Operator Username
              </label>
              <input
                id="op-username"
                name="username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                className={styles.input}
                placeholder="desk_lead"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </div>

            <div className={styles.field}>
              <label className={styles.fieldLabel} htmlFor="op-password">
                Password
              </label>
              <div className={styles.passwordWrap}>
                <input
                  id="op-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  className={`${styles.input} ${styles.passwordInput}`}
                  placeholder="Enter operator password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className={styles.togglePwBtn}
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? "HIDE" : "SHOW"}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className={`btn ${styles.submitBtn}`}
              disabled={isSubmitting || lockSeconds > 0}
              data-login-submit
            >
              {isSubmitting ? "Signing in..." : "Sign In to Check-in Desk"}{" "}
              <ArrowUpRightIcon />
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
