import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "RoadGuard AI – Pedestrian–Vehicle Interaction Alerts",
  description:
    "Real-time vehicle–pedestrian interaction monitoring with risk assessment and a simulated roadside alert display.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-950 text-slate-200 antialiased">{children}</body>
    </html>
  );
}
