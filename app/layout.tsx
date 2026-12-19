import type { Metadata, Viewport } from "next";
import "@fontsource/nunito/600.css";
import "@fontsource/nunito/700.css";
import "@fontsource/nunito/800.css";
import "@fontsource/ibm-plex-sans-arabic/400.css";
import "@fontsource/ibm-plex-sans-arabic/500.css";
import "@fontsource/ibm-plex-sans-arabic/600.css";
import "./globals.css";
import "./paper.css";
import { AdminMode } from "@/components/AdminMode";
import { MotionProvider } from "@/components/MotionProvider";

export const metadata: Metadata = {
  title: "Tomorrow First",
  description: "Taym's school companion",
  manifest: "/manifest.json",
  icons: { icon: "/icon.svg", apple: "/icon.svg" },
  appleWebApp: { capable: true, title: "Tomorrow", statusBarStyle: "default" },
};
export const viewport: Viewport = {
  themeColor: "#F27D26",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-dvh">
        <MotionProvider>
          <AdminMode>{children}</AdminMode>
        </MotionProvider>
      </body>
    </html>
  );
}
