"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";
import toast from "react-hot-toast";
import { ArrowRight, Building2, Lock, Mail, ShieldCheck } from "lucide-react";
import MoltenMetal from "@/components/ui/MoltenMetal";
import { AnimatedAuthRobot3D } from "@/components/three/AnimatedAuthRobot3D";

export default function SignupPage() {
  const router = useRouter();
  const [organizationName, setOrganizationName] = useState("Orrery Workspace");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await apiFetch("/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify({
          email,
          password,
          organization_name: organizationName,
        }),
      });
      toast.success("Workspace created successfully!");
      router.push("/dashboard");
    } catch (err: any) {
      toast.error(err?.message || "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F2FA] flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-5xl rounded-[36px] bg-[#161224] border border-white/70 shadow-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-2">
        {/* Left: Animated MoltenMetal Lava Shader + Levitating Robot */}
        <div className="relative p-8 sm:p-10 flex flex-col justify-between overflow-hidden min-h-[460px]">
          <div className="absolute inset-0 opacity-85 pointer-events-none">
            <MoltenMetal speed={0.45} />
          </div>

          <Link href="/" className="relative z-10 flex items-center gap-2.5 w-fit">
            <div className="w-8 h-8 rounded-full bg-white/90 flex items-center justify-center p-1 shadow-md">
              <img src="/logo.png" alt="HUNTR" className="w-full h-full object-contain" />
            </div>
            <span className="font-bold text-white tracking-tight">HUNTR</span>
          </Link>

          <div className="relative z-10 my-4 flex justify-center items-center">
            <AnimatedAuthRobot3D accentColor={0x38bdf8} />
          </div>

          <div className="relative z-10 bg-black/45 backdrop-blur-md border border-white/20 rounded-2xl p-4 font-mono text-xs text-white flex items-center gap-3">
            <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
            <span>Enterprise-Grade Security · Encrypted Session</span>
          </div>
        </div>

        {/* Right: Signup Form */}
        <div className="bg-white/95 backdrop-blur-xl p-8 sm:p-12 flex flex-col justify-center">
          <div className="mb-7">
            <span className="tag-pill px-3 py-1 rounded-full font-mono text-[10px] font-bold text-[#585066]">
              CREATE WORKSPACE
            </span>
            <h1 className="text-3xl font-bold text-[#1C1921] mt-3">Register Operator</h1>
            <p className="text-sm text-[#585066] mt-1">
              Create your workspace to orchestrate autonomous desktop operations.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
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
                PASSWORD (MIN 8 CHARS)
              </label>
              <div className="flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-white border border-[#C7B5E2]/60">
                <Lock className="w-4 h-4 text-[#585066]" />
                <input
                  type="password"
                  required
                  minLength={8}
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
              {loading ? "Creating account..." : "Create Account"}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <p className="text-xs text-[#585066] text-center mt-6">
            Already registered?{" "}
            <Link href="/login" className="font-bold text-[#1C1921] underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
