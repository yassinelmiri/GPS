import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "FleetPilot — Gestion intelligente de flotte",
  description: "Plateforme SaaS de géolocalisation GPS et de gestion de flotte automobile."
};
export default function RootLayout({children}:{children:React.ReactNode}) {
  return <html lang="fr"><body>{children}</body></html>;
}