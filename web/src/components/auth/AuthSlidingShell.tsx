"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { apiFetch } from "@/lib/api";
import toast from "react-hot-toast";
import { ArrowRight, Building2, Eye, EyeOff, Lock, Mail, ShieldCheck, LoaderCircle } from "lucide-react";
import { LandingPortrait } from "../landing/LandingPortrait";
import a from "./auth.module.css";

interface AuthSlidingShellProps {
  initialMode: "login" | "signup";
}

export const AuthSlidingShell: React.FC<AuthSlidingShellProps> = ({ initialMode }) => {
  const router = useRouter();
  const reduce = useReducedMotion();
  const [mode, setMode] = useState<"login" | "signup">(initialMode);
  const [organizationName, setOrganizationName] = useState("Orbii Workspace");
  const [email, setEmail] = useState("");
  const [visible, setVisible] = useState(false);
  const [password, setPassword] = useState("");
  const [field, setField] = useState('');
  const [loading, setLoading] = useState(false);

  const switchMode = (next: "login" | "signup") => {
    setField('');
    setVisible(false);
    setMode(next);
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", next === "login" ? "/login" : "/signup");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === "login") {
        await apiFetch("/api/v1/auth/login", {
          method: "POST",
          body: JSON.stringify({ email, password }),
        });
        toast.success("Welcome back!");
      } else {
        await apiFetch("/api/v1/auth/register", {
          method: "POST",
          body: JSON.stringify({
            email,
            password,
            organization_name: organizationName,
          }),
        });
        toast.success("Workspace created successfully!");
      }
      router.push("/dashboard");
    } catch (err: any) {
      toast.error(err?.message || "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  const isSignup = mode === "signup";


  const visualPanel = (
    <motion.div
      layout={!reduce}
      transition={{ type: "spring", stiffness: 220, damping: 30 }}
      className={a.scene}
    >
      <Link href="/" className={a.brand}><img src="/orbii-crew.svg" width="34" height="34" alt=""/>Orbii</Link>
      <div className={a.stage} aria-hidden="true">
        <div className={a.crew} key={mode}>
          <div className={a.chief}><LandingPortrait index={0}/></div>
          <div className={a.left}><LandingPortrait index={isSignup ? 1 : 2}/></div>
          <div className={a.right}><LandingPortrait index={isSignup ? 3 : 4}/></div>
        </div>
        <div className={a.guard}><LandingPortrait index={5}/></div>
        <span className={a.greeting}>{isSignup ? "Hi there!" : "Hello again!"}</span>
        <span className={a.mail}><Mail size={26}/></span>
        <span className={a.lock}><ShieldCheck size={22}/>No peeking!</span>
      </div>
    </motion.div>
  );

  const formPanel = (
    <motion.div
      layout={!reduce}
      transition={{ type: "spring", stiffness: 220, damping: 30 }}
      className={a.form}
    >
      <AnimatePresence mode="wait">
        <motion.div
          key={mode}
          initial={reduce ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduce ? 0 : 0.2 }}
        >
          <div className="mb-7">
            <h1>{isSignup ? "Create your account" : "Welcome back"}</h1>
            <p>{isSignup ? "Set up a workspace for you and your crew." : "Sign in to pick up where your crew left off."}</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4"
            onFocus={event => setField(event.target.id)}
            onBlur={() => setField("")}
          >
            {isSignup && (
              <div>
                <label htmlFor="organization">Workspace name</label>
                <div className="flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-white border border-[#C7B5E2]/60">
                  <Building2 className="w-4 h-4 text-[#585066]" />
                  <input id="organization" autoComplete="organization"
                    type="text"
                    required
                    minLength={2}
                    value={organizationName}
                    onChange={(e) => setOrganizationName(e.target.value)}
                    className="w-full text-sm bg-transparent focus:outline-none text-[#1C1921]"
                  />
                </div>
              </div>
            )}

            <div>
              <label htmlFor="email">Email</label>
              <div className="flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-white border border-[#C7B5E2]/60">
                <Mail className="w-4 h-4 text-[#585066]" />
                <input id="email" autoComplete="username"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full text-sm bg-transparent focus:outline-none text-[#1C1921]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password">Password</label>
              <div className="flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-white border border-[#C7B5E2]/60">
                <Lock className="w-4 h-4 text-[#585066]" />
                <input id="password" autoComplete={isSignup ? "new-password" : "current-password"}
                  type={visible ? "text" : "password"}
                  required
                  minLength={isSignup ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isSignup ? "At least 8 characters" : "Enter your password"}
                  className="w-full text-sm bg-transparent focus:outline-none text-[#1C1921]"
                />
                <button type="button" aria-label={visible ? "Hide password" : "Show password"}
                  aria-controls="password" onClick={() => setVisible(v => !v)}
                  className="shrink-0 -my-2 -mr-2 rounded-full p-2 text-[#585066] hover:bg-purple-50 hover:text-purple-800 focus-visible:ring-2 focus-visible:ring-purple-500 cursor-pointer">
                  {visible ? <EyeOff size={19} aria-hidden /> : <Eye size={19} aria-hidden />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#28193c] text-white py-3.5 rounded-full text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#6439b4] transition-all cursor-pointer disabled:opacity-50"
            >
              {loading
                ? isSignup
                  ? "Creating account..."
                  : "Signing in..."
                : isSignup
                ? "Create account"
                : "Sign in"}
              {loading ? <LoaderCircle size={18} className="motion-safe:animate-spin"/> : <ArrowRight size={18}/>}
            </button>
          </form>

          <p className="text-sm text-[#585066] text-center mt-6">
            {isSignup ? "Already have an account? " : "New to Orbii? "}
            <button
              type="button"
              onClick={() => switchMode(isSignup ? "login" : "signup")}
              disabled={loading} className="font-bold text-[#6534a3] hover:underline cursor-pointer"
            >
              {isSignup ? "Sign in" : "Create account"}
            </button>
          </p>
        </motion.div>
      </AnimatePresence>
    </motion.div>
  );

  return (
    <main className={a.page}>
      <div className={a.shell} data-signup={isSignup} data-field={field}>
        {visualPanel}
        {formPanel}
      </div>
    </main>
  );
};
