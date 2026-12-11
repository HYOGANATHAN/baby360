import type { Metadata } from "next";
import { DocumentsView } from "@/components/health/documents-view";

export const metadata: Metadata = { title: "Carte mutuelle" };

export default function InsuranceCardPage() {
  return <DocumentsView section="mutuelle" />;
}
