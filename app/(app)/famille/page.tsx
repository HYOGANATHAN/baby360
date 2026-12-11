import type { Metadata } from "next";
import {
  InviteForm,
  LeaveHouseholdButton,
  RemoveMemberButton,
  RevokeInvitationButton,
  TaskForm,
  TaskList,
} from "@/components/family/family-forms";
import { RealtimeRefresh } from "@/components/tracking/realtime-refresh";
import { Badge } from "@/components/ui/badge";
import { HouseholdForm } from "@/app/(app)/parametres/settings-forms";
import { getAppContext } from "@/lib/auth/dal";
import { dueLabel, sortTasks } from "@/lib/calendar";
import { getPendingInvitations, getTasks } from "@/lib/household/family-queries";
import { formatDate, parisDayKey } from "@/lib/time";

export const metadata: Metadata = { title: "Famille" };

export default async function FamilyPage({ searchParams }: PageProps<"/famille">) {
  const [{ user, household, members }, params] = await Promise.all([getAppContext(), searchParams]);
  const [invitations, tasks] = await Promise.all([getPendingInvitations(household.id), getTasks(household.id)]);
  const today = parisDayKey(new Date());
  const me = members.find((m) => m.user_id === user.id);
  const isOwner = me?.role === "owner";
  const memberList = members.map((m) => ({ user_id: m.user_id, name: m.profile?.display_name || "Parent" }));
  const canInvite = members.length + invitations.length < 2;
  const sorted = sortTasks(tasks).map((t) => ({ ...t, due: dueLabel(t.due_on, today), dueText: t.due_on ? `avant le ${formatDate(t.due_on)}` : null }));

  return (
    <>
      <RealtimeRefresh householdId={household.id} tables={["family_tasks"]} />
      <div className="mb-5">
        <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">Famille</h1>
        <p className="text-sm text-muted-foreground">Deux parents au maximum partagent le suivi, les stocks, le budget et le calendrier.</p>
      </div>
      {params.bienvenue === "1" && (
        <p className="mb-4 rounded-xl bg-ok-soft px-4 py-3 text-sm font-medium text-ok" role="status">
          Bienvenue dans le foyer « {household.name} » : vous partagez maintenant ses données.
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
        <section aria-labelledby="foyer" className="grid gap-4 rounded-[28px] glass ring-1 ring-white/70 p-4">
          <h2 id="foyer" className="text-lg font-bold">
            Foyer
          </h2>
          <HouseholdForm name={household.name} canEdit={isOwner} />
          <ul aria-label="Parents du foyer" className="grid gap-2">
            {members.map((m) => {
              const name = m.profile?.display_name || "Parent";
              return (
                <li key={m.user_id} className="flex flex-wrap items-center gap-3 rounded-xl bg-muted/50 p-2 text-sm">
                  <span
                    className="grid size-9 place-items-center rounded-full text-xs font-bold text-white"
                    style={{ background: m.profile?.avatar_color ?? "#87b5a2" }}
                    aria-hidden
                  >
                    {name.charAt(0).toUpperCase()}
                  </span>
                  <span className="flex-1 font-medium">
                    {name}
                    {m.user_id === user.id && " (vous)"}
                  </span>
                  <Badge variant="secondary">{m.role === "owner" ? "Propriétaire" : "Parent"}</Badge>
                  {isOwner && m.user_id !== user.id && <RemoveMemberButton userId={m.user_id} name={name} />}
                </li>
              );
            })}
          </ul>
          {!isOwner && (
            <div>
              <LeaveHouseholdButton />
            </div>
          )}

          <div className="grid gap-3 border-t pt-4">
            <h3 className="font-semibold">Inviter le second parent</h3>
            {invitations.length > 0 && (
              <ul aria-label="Invitations en attente" className="grid gap-2">
                {invitations.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center gap-3 rounded-xl border p-2 text-sm">
                    <span className="min-w-0 flex-1">
                      <span className="font-medium break-all">{i.email}</span>
                      <span className="block text-xs text-muted-foreground">En attente · valable jusqu&apos;au {formatDate(parisDayKey(new Date(i.expires_at)))}</span>
                    </span>
                    <RevokeInvitationButton id={i.id} email={i.email} />
                  </li>
                ))}
              </ul>
            )}
            <InviteForm
              blockedReason={
                canInvite ? null : members.length >= 2 ? "Le foyer compte déjà deux parents." : "Une invitation est en attente : annulez-la pour en créer une autre."
              }
            />
          </div>
        </section>

        <section aria-labelledby="taches" className="grid gap-4 rounded-[28px] glass ring-1 ring-white/70 p-4">
          <h2 id="taches" className="text-lg font-bold">
            Tâches partagées
          </h2>
          <TaskForm members={memberList} today={today} />
          <TaskList tasks={sorted} members={memberList} />
        </section>
      </div>
    </>
  );
}
