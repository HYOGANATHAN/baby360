import type { Metadata } from "next";
import { DocumentsView } from "@/components/health/documents-view";

export const metadata: Metadata = { title: "Documents" };

export default async function DocumentsPage({ searchParams }: PageProps<"/sante/documents">) {
  const params = await searchParams;
  return <DocumentsView section="documents" typeParam={params.type} />;
}
