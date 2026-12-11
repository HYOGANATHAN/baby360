import type { Metadata } from "next";
import { Suspense } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getSessionUser } from "@/lib/auth/dal";
import { JoinCard } from "./join-card";

export const metadata: Metadata = { title: "Rejoindre un foyer", referrer: "no-referrer" };

async function JoinWithSession() {
  const user = await getSessionUser();
  return <JoinCard signedInAs={user ? (user.email ?? "votre compte") : null} />;
}

export default function JoinPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle as="h1" className="text-xl">Rejoindre un foyer</CardTitle>
        <CardDescription>Vous avez été invité à partager le suivi d&apos;un bébé sur Baby 360.</CardDescription>
      </CardHeader>
      <CardContent>
        <Suspense fallback={<div className="h-32 animate-pulse rounded-xl bg-muted" aria-hidden />}>
          <JoinWithSession />
        </Suspense>
      </CardContent>
    </Card>
  );
}
