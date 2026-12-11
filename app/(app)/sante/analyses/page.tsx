import type { Metadata } from "next";
import { DocumentsView } from "@/components/health/documents-view";

export const metadata: Metadata = { title: "Analyses sanguines" };

export default function BloodTestsPage() {
  return <DocumentsView section="analyses" />;
}
