import type { Metadata, Viewport } from "next";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";
import { LedgerProvider } from "@/context/LedgerContext";
import "./globals.css";

export const metadata: Metadata = {
  title: "JR记账",
  description: "个人专属极简 3 秒记账 PWA 应用",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "JR记账",
  },
  icons: {
    icon: "/icon.svg",
    apple: "/icon.svg",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#FFDA44",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="antialiased select-none">
        <ServiceWorkerRegister />
        <LedgerProvider>{children}</LedgerProvider>
      </body>
    </html>
  );
}
