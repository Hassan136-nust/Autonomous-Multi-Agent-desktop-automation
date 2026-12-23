import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { LenisProvider } from "@/components/providers/LenisProvider";
import { SessionGate } from "@/components/auth/SessionGate";
import { FloatingCameraDock } from "@/components/gestures/FloatingCameraDock";
import { LiveCoach } from "@/components/studio/LiveCoach";
import { Toaster } from "react-hot-toast";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Orbii — Human-in-the-Loop Multi-Agent Desktop Automation",
  description:
    "Autonomous multi-agent desktop automation with predictive risk intelligence, 3D spatial observability, and touchless gesture governance.",
  icons: {
    icon: [{ url: "/orbii-crew.svg", type: "image/svg+xml", sizes: "any" }],
    shortcut: "/favicon.ico?v=crew",
    apple: "/orbii-apple.png?v=crew",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#F5F2FA] text-[#1C1921]">
        <LenisProvider>
          <SessionGate>
            {children}
            <LiveCoach />
            <FloatingCameraDock />
          </SessionGate>
          <Toaster position="bottom-left" />
        </LenisProvider>
      </body>
    </html>
  );
}
