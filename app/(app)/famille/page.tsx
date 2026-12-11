import type { Metadata } from "next";
import {
  EditMemberButton,
  InviteForm,
  LeaveHouseholdButton,
  RemoveMemberButton,
  RevokeInvitationButton,
  TaskForm,
  TaskList,
} from "@/components/family/family-forms";
import { RealtimeRefresh } from "@/components/tracking/realtime-refresh";
import { HouseholdForm } from "@/app/(app)/parametres/settings-forms";
import { getAccess, getAppContext } from "@/lib/auth/dal";
import { TRIAL_LOCKED } from "@/lib/auth/trial";
import { AREAS, AREA_KEYS, MAX_HOUSEHOLD_MEMBERS, RELATION_KEYS, isRelation, memberAreas, relationLabel } from "@/lib/household/roles";
import { dueLabel, sortTasks } from "@/lib/calendar";
import { getPendingInvitations, getTasks } from "@/lib/household/family-queries";
import { formatDate, parisDayKey } from "@/lib/time";

export const metadata: Metadata = { title: "Famille" };

export default async function FamilyPage({ searchParams }: PageProps<"/famille">) {
  const [{ user, household, members }, { areas, isOwner, canManage }, params] = await Promise.all([getAppContext(), getAccess(), searchParams]);
  const canTasks = areas.has("taches");
  const [invitations, tasks] = await Promise.all([
    canManage ? getPendingInvitations(household.id) : Promise.resolve([]),
    canTasks ? getTasks(household.id) : Promise.resolve([]),
  ]);
  const today = parisDayKey(new Date());
  const memberList = members.map((m) => ({ user_id: m.user_id, name: m.profile?.display_name || "Membre" }));
  const canInvite = members.length + invitations.length < MAX_HOUSEHOLD_MEMBERS;
  // créateur d'abord, puis dans l'ordre de la liste des rôles (parents, famille, garde, autres)
  const order = (m: (typeof members)[number]) => (m.role === "owner" ? -1 : isRelation(m.relation) ? RELATION_KEYS.indexOf(m.relation) : RELATION_KEYS.length);
  const sortedMembers = [...members].sort((a, b) => order(a) - order(b) || a.joined_at.localeCompare(b.joined_at));
  const sorted = sortTasks(tasks).map((t) => ({ ...t, due: dueLabel(t.due_on, today), dueText: t.due_on ? `avant le ${formatDate(t.due_on)}` : null }));

  return (
    <>
      <RealtimeRefresh householdId={household.id} tables={["family_tasks"]} />
      <div className="mb-5">
        <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">Famille</h1>
        <p className="text-sm text-muted-foreground">
          Jusqu&apos;à {MAX_HOUSEHOLD_MEMBERS} membres : papa, maman et les proches qui vous aident. Chacun ne voit que ce qui lui est ouvert.
        </p>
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
          <HouseholdForm name={household.name} canEdit={canManage} />
          <h3 className="font-semibold">
            Membres ({members.length}/{MAX_HOUSEHOLD_MEMBERS})
          </h3>
          <ul aria-label="Membres du foyer" className="grid gap-2">
            {sortedMembers.map((m) => {
              const name = m.profile?.display_name || "Membre";
              const self = m.user_id === user.id;
              const owner = m.role === "owner";
              const open = memberAreas(m);
              return (
                <li key={m.user_id} className="grid gap-2 rounded-2xl bg-white/60 p-3 text-sm">
                  <div className="flex flex-wrap items-center gap-3">
                    <span
                      className="grid size-9 shrink-0 place-items-center rounded-full text-xs font-bold text-white"
                      style={{ background: m.profile?.avatar_color ?? "#87b5a2" }}
                      aria-hidden
                    >
                      {name.charAt(0).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">
                        {name}
                        {self && " (vous)"}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {relationLabel(m)}
                        {owner && " · créateur du foyer"}
                      </span>
                    </span>
                    {(self || (canManage && !owner)) && (
                      <EditMemberButton
                        member={{ user_id: m.user_id, name, relation: m.relation, relation_label: m.relation_label, areas: [...open] }}
                        self={self}
                        withAreas={!self && canManage && !owner}
                        isOwner={isOwner}
                      />
                    )}
                    {canManage && !owner && !self && <RemoveMemberButton userId={m.user_id} name={name} />}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {owner ? (
                      "Tous les droits"
                    ) : open.size === 0 ? (
                      "Aucun accès pour l'instant"
                    ) : (
                      <>
                        Accès : {AREA_KEYS.filter((a) => open.has(a)).map((a) => AREAS[a].label).join(", ")}
                      </>
                    )}
                  </p>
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
            <h3 className="font-semibold">Ajouter un membre</h3>
            {canManage ? (
              <>
                <p className="text-sm text-muted-foreground">
                  Papa, maman, grand-parent, nounou… La personne reçoit un lien, crée son compte avec cette adresse et ne voit que ce que vous activez.
                </p>
                {invitations.length > 0 && (
                  <ul aria-label="Invitations en attente" className="grid gap-2">
                    {invitations.map((i) => (
                      <li key={i.id} className="flex flex-wrap items-center gap-3 rounded-xl border p-2 text-sm">
                        <span className="min-w-0 flex-1">
                          <span className="font-medium">{i.first_name ?? i.email}</span>
                          {i.first_name && <span className="block text-xs break-all text-muted-foreground">{i.email}</span>}
                          <span className="block text-xs text-muted-foreground">
                            {relationLabel({ role: "invite", relation: i.relation, relation_label: i.relation_label })} · en
                            attente · valable jusqu&apos;au {formatDate(parisDayKey(new Date(i.expires_at)))}
                          </span>
                        </span>
                        <RevokeInvitationButton id={i.id} email={i.email} />
                      </li>
                    ))}
                  </ul>
                )}
                <InviteForm
                  isOwner={isOwner}
                  blockedReason={user.isAnonymous ? TRIAL_LOCKED.invitation : canInvite ? null : `Le foyer est complet : ${MAX_HOUSEHOLD_MEMBERS} membres au maximum, invitations en attente comprises.`}
                />
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Seuls les membres qui gèrent le foyer peuvent inviter quelqu&apos;un ou régler les droits.</p>
            )}
          </div>
        </section>

        {canTasks && (
          <section aria-labelledby="taches" className="grid gap-4 rounded-[28px] glass ring-1 ring-white/70 p-4">
            <h2 id="taches" className="text-lg font-bold">
              Tâches partagées
            </h2>
            <TaskForm members={memberList} today={today} />
            <TaskList tasks={sorted} members={memberList} />
          </section>
        )}
      </div>
    </>
  );
}
