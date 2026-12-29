"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { authApi, useAuthSession } from "@/lib/apiClient";
import { getScopedHomePath } from "@/lib/navigation";
import { getAuthRoleName } from "@/lib/session";
import { useStoreSettings } from "@/lib/useStoreSettings";
import logo from "../../../public/Dhammawat_jewellers_logo.jpeg";

function EyeToggle({ visible, onToggle }: { visible: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={visible ? "Hide password" : "Show password"}
      title={visible ? "Hide password" : "Show password"}
      className="absolute top-1/2 right-3 -translate-y-1/2 rounded-md p-1 text-muted transition-colors hover:text-ink"
    >
      {visible ? (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a21.77 21.77 0 0 1 5.06-5.94" />
          <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a21.8 21.8 0 0 1-3.17 4.49" />
          <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
          <line x1="1" y1="1" x2="23" y2="23" />
        </svg>
      ) : (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      )}
    </button>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const auth = useAuthSession();
  const { brandName } = useStoreSettings();

  const [mode, setMode] = useState<"login" | "update-password">("login");
  const [otpStep, setOtpStep] = useState<"request" | "verify" | "reset">("request");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [otp, setOtp] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!auth) return;
    router.replace(getScopedHomePath(getAuthRoleName(auth.user.role), auth.user._id, auth.user));
  }, [auth, router]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const switchMode = (next: "login" | "update-password") => {
    setMode(next);
    setOtpStep("request");
    setOtp("");
    setNewPassword("");
    setConfirmPassword("");
    setError(null);
    setSuccess(null);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await authApi.login(email.trim(), password);
      const target = getScopedHomePath(getAuthRoleName(res.user.role), res.user._id, res.user);
      router.replace(target);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid email or password. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleanedEmail = email.trim();
    if (!cleanedEmail) {
      setError("Please enter your email address.");
      return;
    }
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await authApi.sendPasswordOtp(cleanedEmail);
      setOtpStep("verify");
      setResendCooldown(res.cooldownSeconds ?? 45);
      setSuccess(res.message || `6-digit verification code sent to ${cleanedEmail}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send verification OTP.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedOtp = otp.trim();
    if (!/^\d{6}$/.test(cleanedOtp)) {
      setError("Please enter the 6-digit OTP sent to your email.");
      return;
    }
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await authApi.verifyPasswordOtp(email.trim(), cleanedOtp);
      setOtpStep("reset");
      setSuccess(res.message || "Email verified! Set your new password below.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid or expired OTP. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleResetWithOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("New password and confirm password do not match.");
      return;
    }

    setLoading(true);
    try {
      const res = await authApi.resetPasswordWithOtp(email.trim(), otp.trim(), newPassword);
      setOtp("");
      setNewPassword("");
      setConfirmPassword("");
      setPassword("");
      setOtpStep("request");
      setMode("login");
      setSuccess(res.message || "Password updated successfully. Sign in with your new password.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update password. Please verify your OTP and try again.");
    } finally {
      setLoading(false);
    }
  };

  const inputCls =
    "mt-1.5 h-11 w-full rounded-xl border border-line bg-canvas/50 px-3.5 text-sm text-ink outline-none transition-colors focus:border-primary focus:bg-white";

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-line bg-white p-8 shadow-lg">
        <div className="flex flex-col items-center text-center">
          <Image
            src={logo}
            alt={brandName}
            priority
            sizes="56px"
            className="h-14 w-14 rounded-2xl object-contain shadow-sm"
          />
          <p className="mt-4 text-[11px] font-semibold tracking-[0.25em] text-primary-dark uppercase">
            {brandName}
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-ink">
            {mode === "login" ? "Dashboard Sign In" : "Update Password"}
          </h1>
          <p className="mt-1 text-xs text-muted">
            {mode === "login"
              ? "Sign in with your authorized account. Access and routes are assigned automatically by your role."
              : otpStep === "request"
                ? "Enter your account email to receive a 6-digit verification OTP."
                : otpStep === "verify"
                  ? "Enter the 6-digit verification code sent to your email."
                  : "Email verified. Choose a strong new password for your account."}
          </p>
        </div>

        <div className="mt-5 grid grid-cols-2 rounded-xl border border-line bg-canvas/60 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => switchMode("login")}
            className={`rounded-lg py-2 transition-colors ${
              mode === "login" ? "bg-white text-primary-dark shadow-sm" : "text-muted hover:text-ink"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => switchMode("update-password")}
            className={`rounded-lg py-2 transition-colors ${
              mode === "update-password" ? "bg-white text-primary-dark shadow-sm" : "text-muted hover:text-ink"
            }`}
          >
            Update Password
          </button>
        </div>

        {mode === "login" ? (
          <form onSubmit={handleLogin} className="mt-5 space-y-4">
            <label className="block text-xs font-medium text-muted uppercase">
              Email Address
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@dhammawatjewellers.in"
                className={inputCls}
              />
            </label>

            <label className="block text-xs font-medium text-muted uppercase">
              Password
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className={`${inputCls} pr-11`}
                />
                <EyeToggle visible={showPassword} onToggle={() => setShowPassword((v) => !v)} />
              </div>
            </label>

            {success && (
              <div
                role="status"
                className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-700"
              >
                {success}
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="h-11 w-full rounded-xl bg-primary text-sm font-semibold text-white transition-colors hover:bg-primary-dark disabled:opacity-60"
            >
              {loading ? "Verifying credentials…" : "Sign In"}
            </button>
          </form>
        ) : otpStep === "request" ? (
          <form onSubmit={handleSendOtp} className="mt-5 space-y-4">
            <label className="block text-xs font-medium text-muted uppercase">
              Email Address
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@dhammawatjewellers.in"
                className={inputCls}
              />
            </label>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="h-11 w-full rounded-xl bg-primary text-sm font-semibold text-white transition-colors hover:bg-primary-dark disabled:opacity-60"
            >
              {loading ? "Sending OTP…" : "Send Verification OTP"}
            </button>
          </form>
        ) : otpStep === "verify" ? (
          <form onSubmit={handleVerifyOtp} className="mt-5 space-y-4">
            <div className="flex items-center justify-between rounded-xl border border-line bg-canvas/60 px-3.5 py-2.5 text-xs">
              <span className="truncate font-medium text-ink">{email.trim()}</span>
              <button
                type="button"
                onClick={() => {
                  setOtpStep("request");
                  setOtp("");
                  setError(null);
                  setSuccess(null);
                }}
                className="shrink-0 font-semibold text-primary-dark hover:underline"
              >
                Change
              </button>
            </div>

            <label className="block text-xs font-medium text-muted uppercase">
              6-Digit Email OTP
              <input
                type="text"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                required
                autoComplete="one-time-code"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="Enter 6-digit code"
                className={`${inputCls} text-center font-mono text-base tracking-[0.4em]`}
              />
            </label>

            {success && (
              <div
                role="status"
                className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-700"
              >
                {success}
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || otp.length !== 6}
              className="h-11 w-full rounded-xl bg-primary text-sm font-semibold text-white transition-colors hover:bg-primary-dark disabled:opacity-60"
            >
              {loading ? "Verifying OTP…" : "Verify OTP"}
            </button>

            <div className="text-center text-xs text-muted">
              Didn&apos;t receive the code?{" "}
              <button
                type="button"
                disabled={loading || resendCooldown > 0}
                onClick={() => handleSendOtp()}
                className="font-semibold text-primary-dark hover:underline disabled:cursor-not-allowed disabled:opacity-50"
              >
                {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend OTP"}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleResetWithOtp} className="mt-5 space-y-4">
            <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-800">
              <span className="truncate font-medium">✓ Verified: {email.trim()}</span>
              <button
                type="button"
                onClick={() => {
                  setOtpStep("request");
                  setOtp("");
                  setError(null);
                  setSuccess(null);
                }}
                className="shrink-0 font-semibold hover:underline"
              >
                Reset
              </button>
            </div>

            <label className="block text-xs font-medium text-muted uppercase">
              New Password
              <div className="relative">
                <input
                  type={showNew ? "text" : "password"}
                  required
                  minLength={8}
                  maxLength={72}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  className={`${inputCls} pr-11`}
                />
                <EyeToggle visible={showNew} onToggle={() => setShowNew((v) => !v)} />
              </div>
            </label>

            <label className="block text-xs font-medium text-muted uppercase">
              Confirm New Password
              <div className="relative">
                <input
                  type={showConfirm ? "text" : "password"}
                  required
                  minLength={8}
                  maxLength={72}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className={`${inputCls} pr-11`}
                />
                <EyeToggle visible={showConfirm} onToggle={() => setShowConfirm((v) => !v)} />
              </div>
            </label>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="h-11 w-full rounded-xl bg-primary text-sm font-semibold text-white transition-colors hover:bg-primary-dark disabled:opacity-60"
            >
              {loading ? "Updating password…" : "Update Password"}
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-[11px] text-muted">
          Protected by JWT authentication &amp; role-based access control.
        </p>
      </div>
    </div>
  );
}
