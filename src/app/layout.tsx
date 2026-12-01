import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Lotería Corporativa — Grupo Tritech / FUCHS",
  description:
    "Lotería digital interactiva en tiempo real para Grupo Tritech / FUCHS con cartones 100% únicos y validador anti-trampa.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#FFFFFF",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body className="min-h-dvh bg-[#F8FAFC] font-sans text-[#0F172A] antialiased selection:bg-slate-900 selection:text-white">
        {children}
      </body>
    </html>
  );
}
