import { Suspense } from "react";
import { LogOutIcon } from "lucide-react";
import { signOut } from "@/app/(auth)/actions";
import { Logo } from "@/components/brand/logo";
import { BottomNav, SideNav } from "@/components/layout/app-nav";
import { Button } from "@/components/ui/button";
import { getAppContext } from "@/lib/auth/dal";

/** Phase du plan de développement actuellement livrée (voir docs/TASKS.md). */
const AVAILABLE_PHASE = 5;

/**
 * Coquille statique (Cache Components) : le logo et la structure s'affichent
 * immédiatement ; tout ce qui lit la session est rendu derrière un <Suspense>.
 * Chaque page privée vérifie elle-même la session via lib/auth/dal.ts.
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[256px_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col gap-6 border-r bg-sidebar p-4 lg:flex">
        <Logo className="px-2 pt-1" />
        <Suspense fallback={<SidebarSkeleton />}>
          <SidebarContent />
        </Suspense>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b bg-background/90 px-4 py-3 backdrop-blur lg:hidden">
          <Logo />
          <SignOutButton />
        </header>
        <main className="mx-auto w-full max-w-6xl px-4 pt-6 pb-28 lg:px-8 lg:pb-10">{children}</main>
      </div>

      <Suspense>
        <BottomNav availablePhase={AVAILABLE_PHASE} />
      </Suspense>
    </div>
  );
}

async function SidebarContent() {
  const { profile, household } = await getAppContext();
  const initial = profile.display_name.trim().charAt(0).toUpperCase() || "?";
  return (
    <>
      <div className="flex-1 overflow-y-auto">
        <SideNav availablePhase={AVAILABLE_PHASE} isAdmin={profile.is_admin} />
      </div>
      <div className="flex items-center gap-3 rounded-2xl bg-muted p-3">
        <span
          className="grid size-9 shrink-0 place-items-center rounded-full text-sm font-bold text-white"
          style={{ background: profile.avatar_color }}
          aria-hidden
        >
          {initial}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{profile.display_name}</p>
          <p className="truncate text-xs text-muted-foreground">{household.name}</p>
        </div>
        <SignOutButton />
      </div>
    </>
  );
}

function SignOutButton() {
  return (
    <form action={signOut}>
      <Button type="submit" variant="ghost" size="icon" aria-label="Se déconnecter" title="Se déconnecter">
        <LogOutIcon />
      </Button>
    </form>
  );
}

function SidebarSkeleton() {
  return (
    <div className="grid flex-1 content-start gap-2" aria-hidden>
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className="h-10 animate-pulse rounded-xl bg-muted" />
      ))}
    </div>
  );
}
