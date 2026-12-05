import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { LenisProvider } from "@/components/providers/LenisProvider";
import { FloatingCameraDock } from "@/components/gestures/FloatingCameraDock";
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
  title: "HUNTR — Human-in-the-Loop Multi-Agent Desktop Automation",
  description:
    "Autonomous multi-agent desktop automation with predictive risk intelligence, 3D spatial observability, and touchless gesture governance.",
  icons: {
    icon: "/logo.png",
    shortcut: "/logo.png",
    apple: "/logo.png",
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
          {children}
          <FloatingCameraDock />
          <Toaster position="bottom-left" />
        </LenisProvider>
      </body>
    </html>
  );
}
