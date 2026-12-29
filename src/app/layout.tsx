import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TRAKSYLA — Gestion intelligente de flotte",
  description: "Plateforme SaaS de géolocalisation GPS et de gestion de flotte automobile.",
  applicationName: "TRAKSYLA",
  icons: { icon: "/icon.svg", shortcut: "/icon.svg", apple: "/icon.svg" },
  themeColor: "#101015",
};

export default function RootLayout({children}:{children:React.ReactNode}) {
  return <html lang="fr"><body>{children}</body></html>;
}
