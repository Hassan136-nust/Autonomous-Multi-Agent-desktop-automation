"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { apiFetch } from "@/lib/api";
import toast from "react-hot-toast";
import { ArrowRight, Building2, Lock, Mail, ShieldCheck } from "lucide-react";
import MoltenMetal from "@/components/ui/MoltenMetal";

interface AuthSlidingShellProps {
  initialMode: "login" | "signup";
}

export const AuthSlidingShell: React.FC<AuthSlidingShellProps> = ({ initialMode }) => {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">(initialMode);
  const [organizationName, setOrganizationName] = useState("Orrery Workspace");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const switchMode = (next: "login" | "signup") => {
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
      key="visual-panel"
      layout
      transition={{ type: "spring", stiffness: 220, damping: 26 }}
      className={`relative p-8 sm:p-10 flex flex-col justify-between overflow-hidden min-h-[480px] ${
        isSignup ? "lg:order-2" : "lg:order-1"
      }`}
    >
      <div className="absolute inset-0 opacity-85 pointer-events-none">
        <MoltenMetal speed={0.45} />
      </div>

      <Link href="/" className="relative z-10 flex items-center gap-2.5 w-fit">
        <div className="w-8 h-8 rounded-full bg-white/90 flex items-center justify-center p-1 shadow-md">
          <img src="/logo.png" alt="HUNTR" className="w-full h-full object-contain" />
        </div>
        <span className="font-bold text-white tracking-tight">HUNTR</span>
      </Link>

      {/* Exact HUNTR login-robot.png floating cleanly over MoltenMetal */}
      <div className="relative z-10 my-6 flex justify-center items-center">
        <motion.img
          src="/login-robot.png"
          alt="HUNTR Autonomous Robot"
          animate={{ y: [0, -12, 0] }}
          transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
          className="h-72 sm:h-80 object-contain drop-shadow-[0_24px_50px_rgba(167,139,250,0.45)]"
        />
      </div>

      <div className="relative z-10 bg-black/45 backdrop-blur-md border border-white/20 rounded-2xl p-4 font-mono text-xs text-white flex items-center gap-3">
        <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
        <span>Enterprise-Grade Security · Encrypted Session</span>
      </div>
    </motion.div>
  );

  const formPanel = (
    <motion.div
      key="form-panel"
      layout
      transition={{ type: "spring", stiffness: 220, damping: 26 }}
      className={`bg-white/95 backdrop-blur-xl p-8 sm:p-12 flex flex-col justify-center ${
        isSignup ? "lg:order-1" : "lg:order-2"
      }`}
    >
      <AnimatePresence mode="wait">
        <motion.div
          key={mode}
          initial={{ opacity: 0, x: isSignup ? -16 : 16 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: isSignup ? 16 : -16 }}
          transition={{ duration: 0.25 }}
        >
          <div className="mb-7">
            <span className="tag-pill px-3 py-1 rounded-full font-mono text-[10px] font-bold text-[#585066]">
              {isSignup ? "CREATE WORKSPACE" : "OPERATOR ACCESS"}
            </span>
            <h1 className="text-3xl font-bold text-[#1C1921] mt-3">
              {isSignup ? "Register Operator" : "Welcome back"}
            </h1>
            <p className="text-sm text-[#585066] mt-1">
              {isSignup
                ? "Create your workspace to orchestrate autonomous desktop operations."
                : "Sign in to govern your autonomous multi-agent workflows."}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {isSignup && (
              <div>
                <label className="block font-mono text-[11px] font-bold text-[#585066] mb-1.5">
                  ORGANIZATION
                </label>
                <div className="flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-white border border-[#C7B5E2]/60">
                  <Building2 className="w-4 h-4 text-[#585066]" />
                  <input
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
              <label className="block font-mono text-[11px] font-bold text-[#585066] mb-1.5">
                WORK EMAIL
              </label>
              <div className="flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-white border border-[#C7B5E2]/60">
                <Mail className="w-4 h-4 text-[#585066]" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="operator@orrery.ai"
                  className="w-full text-sm bg-transparent focus:outline-none text-[#1C1921]"
                />
              </div>
            </div>

            <div>
              <label className="block font-mono text-[11px] font-bold text-[#585066] mb-1.5">
                {isSignup ? "PASSWORD (MIN 8 CHARS)" : "PASSWORD"}
              </label>
              <div className="flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-white border border-[#C7B5E2]/60">
                <Lock className="w-4 h-4 text-[#585066]" />
                <input
                  type="password"
                  required
                  minLength={isSignup ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full text-sm bg-transparent focus:outline-none text-[#1C1921]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#1C1921] text-white py-3.5 rounded-2xl text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#312B3B] transition-all cursor-pointer disabled:opacity-50"
            >
              {loading
                ? isSignup
                  ? "Creating account..."
                  : "Signing in..."
                : isSignup
                ? "Create Account"
                : "Sign In"}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <p className="text-xs text-[#585066] text-center mt-6">
            {isSignup ? "Already registered? " : "Need an operator account? "}
            <button
              type="button"
              onClick={() => switchMode(isSignup ? "login" : "signup")}
              className="font-bold text-[#1C1921] underline cursor-pointer"
            >
              {isSignup ? "Sign in" : "Create account"}
            </button>
          </p>
        </motion.div>
      </AnimatePresence>
    </motion.div>
  );

  return (
    <div className="min-h-screen bg-[#F5F2FA] flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-5xl rounded-[36px] bg-[#161224] border border-white/70 shadow-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-2">
        {visualPanel}
        {formPanel}
      </div>
    </div>
  );
};
