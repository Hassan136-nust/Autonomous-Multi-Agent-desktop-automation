import { HeroSection } from "@/components/landing/HeroSection";
import { AgentSwarmShowcase } from "@/components/landing/AgentSwarmShowcase";
import { AgentUniverse3D } from "@/components/three/AgentUniverse3D";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

export default function HomePage() {
  return (
    <main className="w-full min-h-screen bg-[#F5F2FA]">
      <HeroSection />
      <AgentSwarmShowcase />

      {/* 3D Spatial Universe Section */}
      <section
        id="universe-3d"
        className="w-full max-w-7xl mx-auto px-4 sm:px-6 py-16"
      >
        <div className="glass-card rounded-[32px] p-6 sm:p-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
            <div>
              <span className="tag-pill inline-block px-3.5 py-1 rounded-full text-xs font-mono font-semibold text-[#585066] mb-3">
                3D SPATIAL OBSERVABILITY
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#1C1921]">
                Real-Time Three.js Agent Universe
              </h2>
            </div>
            <Link
              href="/dashboard"
              className="bg-[#1C1921] text-white px-5 py-2.5 rounded-full text-xs font-semibold flex items-center gap-2 w-fit hover:bg-[#312B3B] transition-all"
            >
              Open Live Console
              <ArrowUpRight className="w-4 h-4" />
            </Link>
          </div>
          <AgentUniverse3D riskScore={24} activeMode="chief_of_staff" />
        </div>
      </section>

      {/* Architecture Footer */}
      <footer
        id="architecture"
        className="w-full max-w-7xl mx-auto px-6 py-10 border-t border-[#C7B5E2]/40 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#585066]"
      >
        <div className="flex items-center gap-2 font-semibold text-[#1C1921]">
          <img src="/logo.png" alt="HUNTR" className="w-5 h-5 object-contain" />
          <span>HUNTR · Human-in-the-Loop Multi-Agent Platform</span>
        </div>
        <div className="font-mono">
          FastAPI · LangGraph · Groq · Redis BullMQ · PostgreSQL · Three.js · MediaPipe
        </div>
      </footer>
    </main>
  );
}
