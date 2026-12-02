# Frontend Design & Architecture Report (HUNTR Theme Blueprint)
**Target Project:** Human-in-the-Loop Multi-Agent System for Autonomous Desktop Automation and Risk Prevention  
**Reference Theme Source:** `Agent-Hack/web` (**HUNTR** — Soft Lavender Glassmorphism & Motion Design System)  

---

## 1. Brand Identity, Theme Name & Assets
To maintain complete visual parity with `Agent-Hack`, the frontend adopts the exact **HUNTR** brand aesthetic, assets, and soft-lavender glassmorphic design language:

- **Brand / Theme Name:** `HUNTR` (paired with *Astrix Intelligence Dashboard* styling)
- **Visual Assets (to copy from `Agent-Hack/web/public/`):**
  - `logo.png` — Brand mark rendered inside the top-left white notch navbar
  - `robot.png` — Hero centerpiece visual (`RobotHeroVisual`)
  - `login-robot.png` — Authentication / onboarding split-panel visual
  - `favicon.ico`, `file.svg`, `globe.svg`, `window.svg`

---

## 2. Color Palette & CSS Design Tokens
Extracted directly from `Agent-Hack/web/src/app/globals.css` and `Agent-Hack/web/design.md`:

| Token / Role | Hex / RGBA Value | Usage |
|---|---|---|
| `--bg-page` | `#F5F2FA` | Global page background (cool light violet) |
| `--bg-hero` | `#D8CBEB` | Main hero & feature showcase container (soft lavender) |
| `--bg-hero-accent` | `#C7B5E2` | Hero accents and secondary containers (muted violet) |
| **Nav Pill Track** | `#D4C5E9` | Lavender pill track inside the white notch navbar |
| `--pill-active` | `#EBE4F7` | Active pill / sidebar highlight |
| `--text-primary` | `#1C1921` | Primary headings & body text (deep near-black violet) |
| `--text-secondary` | `#585066` | Metadata, subtitles, secondary labels |
| `--card-glass` | `rgba(255, 255, 255, 0.72)` | Frosted glass cards (`backdrop-filter: blur(16px)`) |
| `--card-border` | `rgba(255, 255, 255, 0.8)` | Crisp 1px luminous border on glass surfaces |
| **Glass Shadow** | `0 10px 30px -5px rgba(95, 75, 138, 0.08)` | Soft violet-tinted ambient elevation |
| **Tag Pill** | `rgba(235, 227, 247, 0.8)` | Interactive badges (`blur(8px)`) with hover lift |

---

## 3. Typography & Shape Language
- **Primary Sans:** `Geist` (`--font-geist-sans`) via `next/font/google`
- **Monospace Telemetry:** `Geist_Mono` (`--font-geist-mono`) for risk scores, audit hashes, and latency metrics
- **Corner Radii & Curves:**
  - Main hero container: `rounded-[36px]`
  - Glass cards: `24px` border radius
  - **Signature Concave Notch Navbar:** Top-left white header block (`rounded-br-[32px]`) paired with an SVG concave inverted curve (`<path d="M 0 0 L 0 32 A 32 32 0 0 0 32 0 Z" />`) seamlessly blending into the `#D8CBEB` lavender hero frame.

---

## 4. Tech Stack & Motion Libraries
From `Agent-Hack/web/package.json`:
- **Framework:** Next.js 16 (`App Router`), React 19, TypeScript 5, Tailwind CSS v4
- **State Management:** Redux Toolkit (`@reduxjs/toolkit`, `react-redux`) + React Context
- **Animation & Smooth Scroll:**
  - `lenis` (`LenisProvider`) for buttery-smooth global scrolling
  - `framer-motion` for spring-based sidebar expansion (`HoverSidebar`) and UI transitions
  - `gsap` + `@gsap/react` for scroll-driven storytelling (`InteractiveScrollExperience`)
  - Custom `@keyframes radar-pulse` (`.animate-radar`) on primary Explore / Live Action triggers
- **WebGL & Charts:**
  - `ogl` (`MoltenMetal.tsx`) for custom WebGL shader surfaces
  - `recharts` for analytics & telemetry charts
  - `lucide-react` + `react-hot-toast` for iconography and notifications

---

## 5. Layout Architecture & Page Mapping

### A. Public Landing / Storytelling Experience (`/`)
Built on `InteractiveScrollExperience` using the exact `#F5F2FA` canvas and `#D8CBEB` rounded hero container:
1. **Notch Navbar (`Navbar.tsx`):** `HUNTR` logo + `#D4C5E9` pill navigation (`Home`, `How It Works`, `Capabilities`, `Architecture`, `Pricing`) + Dashboard/Auth CTA.
2. **Hero Section (`HeroSection.tsx`):**
   - `RobotHeroVisual` (`/robot.png`) centered behind floating glass cards
   - Top-left `ExploreButton` with `.animate-radar` pulse
   - Bottom floating `.glass-card` widgets: **5-Factor Risk Summary Card**, **Active Agent Swarm Chart**, and **TopicTagCloud** (`.tag-pill` capability badges: *LangGraph ReAct*, *Shadow Workspace*, *AST Safety*, *MediaPipe Gestures*, *SHA-256 Ledger*).
3. **Scroll Sections:** `WhyChooseSection`, `HowItWorks`, `BentoGrid`, `ArchitectureSection` (with `MoltenMetal` WebGL), `Pricing`, `Footer`.

### B. Authenticated Control Console (`/dashboard`, `/workflows`, `/approvals`, `/audit`)
Uses `HoverSidebar.tsx` (`72px` collapsed → `256px` spring-expanded on hover) with `.glass-card` panels:

| Route | Frontend Feature | Backend Endpoint Connected |
|---|---|---|
| `/login`, `/signup` | Split-screen glass auth with `/login-robot.png` | `POST /api/v1/auth/*` |
| `/dashboard` | Executive overview, active workflow cards, Recharts SLO & risk trends | `GET /api/v1/health`, `GET /api/v1/workflows`, `/metrics` |
| `/workflows` | Goal launcher (5 modes), LangGraph ReAct runner, live Socket.IO step feed | `POST /api/v1/workflows`, `POST /api/v1/workflows/{id}/run-react` |
| `/approvals` | 5-Factor Risk breakdown, Shadow Workspace diff viewer, **MediaPipe Hands** touchless gesture bar (Thumbs-Up 1.5s dwell / Open-Palm stop) | `POST /api/v1/approvals/*`, `POST /api/v1/gestures/*` |
| `/audit` | Tamper-evident SHA-256 hash-chain inspector & verification badge | `GET /api/v1/audit/*` |
| `/settings` | Device pairing (6-digit code), YAML Policy-as-Code viewer, Egress allow-list | `POST /api/v1/auth/pair` |

---

## 6. Key CSS Utilities to Reuse Verbatim
```css
.glass-card {
  background: rgba(255, 255, 255, 0.72);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.8);
  box-shadow: 0 10px 30px -5px rgba(95, 75, 138, 0.08), 0 4px 12px rgba(0, 0, 0, 0.03);
}

.glass-pill {
  background: rgba(255, 255, 255, 0.65);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.7);
}

.tag-pill {
  background: rgba(235, 227, 247, 0.8);
  backdrop-filter: blur(8px);
  border: 1px solid rgba(135, 115, 175, 0.25);
  box-shadow: 0 2px 8px rgba(70, 50, 110, 0.04);
  transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
}
```
