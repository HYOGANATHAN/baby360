import Link from "next/link";
import { SparklesIcon } from "lucide-react";
import { getSessionUser } from "@/lib/auth/dal";
import { TRIAL_ACCOUNT_ROUTE } from "@/lib/auth/trial";

/** Rappel permanent pendant un essai sans compte. */
export async function TrialBanner() {
  const user = await getSessionUser();
  if (!user?.isAnonymous) return null;
  return (
    <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-ink px-4 py-3 text-sm text-white" role="note">
      <SparklesIcon className="size-4 shrink-0" aria-hidden />
      <p className="min-w-[14rem] flex-1">
        <strong>Essai sans compte.</strong> Vos saisies ne sont liées qu&apos;à ce navigateur : en vous déconnectant ou en effaçant ses
        données, vous les perdez. Sans activité pendant 30 jours, l&apos;essai est effacé.
      </p>
      <Link href={TRIAL_ACCOUNT_ROUTE} className="inline-flex min-h-9 items-center rounded-full bg-white px-4 font-semibold text-ink">
        Créer mon compte
      </Link>
    </div>
  );
}
