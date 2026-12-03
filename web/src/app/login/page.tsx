"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";
import toast from "react-hot-toast";
import { ArrowRight, Lock, Mail, ShieldCheck } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await apiFetch("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      toast.success("Authenticated via HttpOnly Session Cookie");
      router.push("/dashboard");
    } catch (err: any) {
      toast.error(err?.message || "Invalid credentials");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F2FA] flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-5xl rounded-[36px] bg-[#D8CBEB] border border-white/70 shadow-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-2">
        {/* Left: HUNTR Robot Showcase */}
        <div className="relative p-8 sm:p-10 flex flex-col justify-between bg-gradient-to-br from-[#D8CBEB] to-[#C7B5E2]">
          <Link href="/" className="flex items-center gap-2.5 w-fit">
            <img src="/logo.png" alt="HUNTR" className="w-7 h-7 object-contain" />
            <span className="font-bold text-[#1C1921] tracking-tight">HUNTR</span>
          </Link>

          <div className="my-6 flex justify-center">
            <img
              src="/login-robot.png"
              alt="HUNTR Security Guardian"
              className="h-72 sm:h-80 object-contain drop-shadow-[0_24px_48px_rgba(95,75,138,0.28)]"
            />
          </div>

          <div className="glass-card rounded-2xl p-4 font-mono text-xs text-[#1C1921] flex items-center gap-3">
            <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" />
            <span>Zero-Trust Auth · HttpOnly Cookies · PostgreSQL</span>
          </div>
        </div>

        {/* Right: Login Form */}
        <div className="bg-white/80 backdrop-blur-xl p-8 sm:p-12 flex flex-col justify-center">
          <div className="mb-8">
            <span className="tag-pill px-3 py-1 rounded-full font-mono text-[10px] font-bold text-[#585066]">
              OPERATOR ACCESS
            </span>
            <h1 className="text-3xl font-bold text-[#1C1921] mt-3">Welcome back</h1>
            <p className="text-sm text-[#585066] mt-1">
              Sign in to govern your autonomous multi-agent workflows.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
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
                PASSWORD
              </label>
              <div className="flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-white border border-[#C7B5E2]/60">
                <Lock className="w-4 h-4 text-[#585066]" />
                <input
                  type="password"
                  required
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
              {loading ? "Signing in..." : "Sign In"}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <p className="text-xs text-[#585066] text-center mt-6">
            Need an operator account?{" "}
            <Link href="/signup" className="font-bold text-[#1C1921] underline">
              Create account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
