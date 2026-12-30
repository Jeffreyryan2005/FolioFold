"use client";

import React, { useState } from "react";
import { X, Lock, LogOut } from "lucide-react";
import { getBackend } from "@/lib/backend";

export interface AuthUser {
  id: string;
  email?: string;
  name?: string;
}

interface AuthModalProps {
  open: boolean;
  user: AuthUser | null;
  onClose: () => void;
  onAuthChange: (user: AuthUser | null) => void;
}

export function AuthModal({ open, user, onClose, onAuthChange }: AuthModalProps) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const client = getBackend();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!client) {
      setError("Connect an Amplify Gen 3 backend to enable cloud accounts.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (mode === "signup") {
        const res = await client.auth.signUp.email({
          email: email.trim(),
          password,
          name: name.trim() || "Small Press Builder",
        });
        if (res.error) {
          setError(res.error.message || "Could not create account.");
          return;
        }
        // Sign in cleanly if session wasn't immediately established
        if (!res.data?.session) {
          const signInRes = await client.auth.signIn.email({
            email: email.trim(),
            password,
          });
          if (signInRes.error) {
            setError(
              signInRes.error.message ||
                "Account created — please verify your email or sign in.",
            );
            return;
          }
          const u = signInRes.data?.user;
          if (u) onAuthChange({ id: u.id, email: u.email, name: u.name });
        } else {
          const u = res.data.user;
          if (u) onAuthChange({ id: u.id, email: u.email, name: u.name });
        }
      } else {
        const res = await client.auth.signIn.email({
          email: email.trim(),
          password,
        });
        if (res.error) {
          setError(res.error.message || "Invalid email or password.");
          return;
        }
        const u = res.data?.user;
        if (u) onAuthChange({ id: u.id, email: u.email, name: u.name });
      }
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    if (!client) return;
    setBusy(true);
    try {
      await client.auth.signOut();
      onAuthChange(null);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="FolioFold Press Account"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#191714]/50 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="paper-sheet w-full max-w-[400px] border border-[#ABA08D] p-6 shadow-[0_20px_50px_rgba(25,23,20,0.3)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between border-b border-[#D9D1C1] pb-3">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-[#C94322]" />
            <h3 className="font-serif-display m-0 text-xl font-semibold text-[#191714]">
              {user ? "Your Press Account" : mode === "signin" ? "Sign in to FolioFold" : "Create Press Account"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account modal"
            className="cursor-pointer rounded-[2px] p-1 text-[#5D574C] hover:bg-[#EFE9DC] hover:text-[#191714]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {user ? (
          <div className="flex flex-col gap-3">
            <div className="border border-[#D5CCB9] bg-[#F3EEE3] p-3 font-mono-tech text-xs">
              <div className="text-[10px] uppercase tracking-wider text-[#5D574C]">Signed in as</div>
              <div className="mt-1 font-semibold text-[#191714]">{user.name || "Press Member"}</div>
              {user.email && <div className="text-[#5D574C]">{user.email}</div>}
              <div className="mt-2 text-[10px] text-[#0E6970]">
                RLS Owner ID: {user.id.slice(0, 12)}…
              </div>
            </div>
            <p className="m-0 text-xs leading-relaxed text-[#5D574C]">
              Drafts you save are strictly private to your account inside PostgreSQL Row-Level
              Security. Publishing creates an immutable snapshot hash on the public rack.
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={handleSignOut}
              className="font-mono-tech mt-1 inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-[2px] border border-[#191714] bg-[#191714] py-2 text-[11px] font-semibold uppercase tracking-wider text-[#FBF8F1] hover:bg-[#2F2B25]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-3">
            <p className="m-0 text-xs leading-relaxed text-[#5D574C]">
              No account needed to design, fold in 3D, or export PDFs. Sign in with AWS Amplify
              Auth to save private drafts or publish to the Community Rack.
            </p>

            {mode === "signup" && (
              <div>
                <label className="font-mono-tech mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#5D574C]">
                  Press / Display Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Harbor Print Club"
                  className="w-full rounded-[2px] border border-[#CFC6B5] bg-[#FBF8F1] px-2.5 py-2 text-xs text-[#191714] outline-none focus:border-[#191714]"
                />
              </div>
            )}

            <div>
              <label className="font-mono-tech mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#5D574C]">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@smallpress.org"
                className="w-full rounded-[2px] border border-[#CFC6B5] bg-[#FBF8F1] px-2.5 py-2 text-xs text-[#191714] outline-none focus:border-[#191714]"
              />
            </div>

            <div>
              <label className="font-mono-tech mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#5D574C]">
                Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="w-full rounded-[2px] border border-[#CFC6B5] bg-[#FBF8F1] px-2.5 py-2 text-xs text-[#191714] outline-none focus:border-[#191714]"
              />
            </div>

            {error && (
              <div className="rounded-[2px] border border-[#C94322] bg-[#C94322]/10 px-2.5 py-2 text-xs text-[#7D220D]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="font-mono-tech mt-1 cursor-pointer rounded-[2px] bg-[#C94322] py-2 text-[11px] font-semibold uppercase tracking-wider text-[#FBF8F1] hover:bg-[#AE371B] disabled:opacity-60"
            >
              {busy ? "Working..." : mode === "signin" ? "Sign In" : "Create Account"}
            </button>

            <button
              type="button"
              onClick={() => {
                setError(null);
                setMode((m) => (m === "signin" ? "signup" : "signin"));
              }}
              className="font-mono-tech cursor-pointer text-[10.5px] text-[#0E6970] hover:underline"
            >
              {mode === "signin"
                ? "Need a press account? Sign up"
                : "Already have an account? Sign in"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
