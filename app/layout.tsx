import type { Metadata, Viewport } from "next";
import { ServiceWorker } from "@/components/pwa/service-worker";
import { UpdateCheck } from "@/components/pwa/update-check";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Baby 360", template: "%s · Baby 360" },
  description: "Le quotidien de bébé, les achats et l'organisation familiale réunis dans une seule application.",
  robots: { index: false, follow: false },
  applicationName: "Baby 360",
  // iPhone : plein écran une fois ajoutée à l'écran d'accueil (icône : app/apple-icon.png)
  appleWebApp: { capable: true, title: "Baby 360", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#faf9f6",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className="h-full">
      <body className="min-h-full">
        {children}
        <Toaster position="top-center" />
        <ServiceWorker />
        <UpdateCheck />
      </body>
    </html>
  );
}
