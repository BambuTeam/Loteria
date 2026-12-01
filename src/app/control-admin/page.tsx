import type { Metadata } from "next";
import { AdminDashboard } from "@/components/admin/AdminDashboard";
import { scanLocalAssets } from "@/lib/assetsScanner";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Control Admin — Lotería Corporativa 3×3 Grupo Tritech / FUCHS",
  description:
    "Consola privada protegida por PIN para controlar la tómbola, QR del evento y validador anti-trampa en AWS DynamoDB.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function ControlAdminPage() {
  const initialAssets = scanLocalAssets();
  return <AdminDashboard initialAssets={initialAssets} />;
}
