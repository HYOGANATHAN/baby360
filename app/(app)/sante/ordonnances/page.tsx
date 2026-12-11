import type { Metadata } from "next";
import { DocumentsView } from "@/components/health/documents-view";

export const metadata: Metadata = { title: "Ordonnances" };

export default function PrescriptionsPage() {
  return <DocumentsView section="ordonnances" />;
}
