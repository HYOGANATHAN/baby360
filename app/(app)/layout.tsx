import { Suspense } from "react";
import Link from "next/link";
import { LogOutIcon, ShieldCheckIcon } from "lucide-react";
import { signOut } from "@/app/(auth)/actions";
import { TrialBanner } from "@/components/auth/trial-banner";
import { InstallAppButton } from "@/components/pwa/install-app-button";
import { Logo } from "@/components/brand/logo";
import { BottomNav, MobileSectionNav, SideNav } from "@/components/layout/app-nav";
import { Button } from "@/components/ui/button";
import { getAccess, getAppContext } from "@/lib/auth/dal";

/** Phase du plan de développement actuellement livrée (voir docs/TASKS.md). */
const AVAILABLE_PHASE = 6;

/**
 * Coquille statique (Cache Components) : le logo et la structure s'affichent
 * immédiatement ; tout ce qui lit la session est rendu derrière un <Suspense>.
 * Chaque page privée vérifie elle-même la session via lib/auth/dal.ts.
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[288px_1fr]">
      <aside className="sticky top-0 hidden h-dvh p-3 lg:flex">
        <div className="glass flex w-full flex-col gap-6 rounded-[32px] p-4 ring-1 ring-white/70">
          <Logo className="px-2 pt-1" />
          <Suspense fallback={<SidebarSkeleton />}>
            <SidebarContent />
          </Suspense>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex items-center justify-between bg-white/45 px-4 py-3 backdrop-blur-xl lg:hidden">
          <div className="flex items-center gap-2">
            <Logo />
            <Suspense>
              <MobileAdminLink />
            </Suspense>
          </div>
          <div className="flex items-center gap-1">
            <InstallAppButton />
            <SignOutButton />
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl px-4 pt-6 pb-32 lg:px-8 lg:pb-10">
          <Suspense>
            <TrialBanner />
          </Suspense>
          <Suspense>
            <SectionNav />
          </Suspense>
          {children}
        </main>
      </div>

      <Suspense>
        <MobileNav />
      </Suspense>
    </div>
  );
}

async function MobileNav() {
  const { areas } = await getAccess();
  return <BottomNav availablePhase={AVAILABLE_PHASE} allowed={[...areas]} />;
}

async function SectionNav() {
  const { areas } = await getAccess();
  return <MobileSectionNav availablePhase={AVAILABLE_PHASE} allowed={[...areas]} />;
}

async function SidebarContent() {
  const [{ profile, household }, { areas }] = await Promise.all([getAppContext(), getAccess()]);
  const initial = profile.display_name.trim().charAt(0).toUpperCase() || "?";
  return (
    <>
      <div className="flex-1 overflow-y-auto">
        <SideNav availablePhase={AVAILABLE_PHASE} isAdmin={profile.is_admin} allowed={[...areas]} />
      </div>
      <InstallAppButton className="w-full" label="Installer l'application" />
      <div className="flex items-center gap-3 rounded-3xl bg-white/75 p-3 ring-1 ring-white">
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

/** Sur mobile, la barre du bas n'a que 5 rubriques : l'administration passe dans l'en-tête. */
async function MobileAdminLink() {
  const { profile } = await getAppContext();
  if (!profile.is_admin) return null;
  return (
    <Link
      href="/admin"
      className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-ink px-3.5 text-sm font-semibold text-white shadow-sm"
    >
      <ShieldCheckIcon className="size-4" aria-hidden /> Admin
    </Link>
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
        <div key={i} className="h-11 animate-pulse rounded-2xl bg-muted" />
      ))}
    </div>
  );
}
