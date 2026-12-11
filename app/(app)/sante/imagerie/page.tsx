import type { Metadata } from "next";
import { DocumentsView } from "@/components/health/documents-view";

export const metadata: Metadata = { title: "Radio / écho" };

export default function ImagingPage() {
  return <DocumentsView section="imagerie" />;
}
