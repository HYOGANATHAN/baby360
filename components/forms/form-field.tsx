import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Props = React.ComponentProps<"input"> & {
  name: string;
  label: string;
  hint?: string;
  errors?: string[];
};

/** Champ de formulaire accessible : libellé, aide et erreurs reliés au champ. */
export function FormField({ name, label, hint, errors, id, ...props }: Props) {
  const fieldId = id ?? name;
  const hintId = hint ? `${fieldId}-aide` : undefined;
  const errorId = errors?.length ? `${fieldId}-erreur` : undefined;
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={fieldId}>{label}</Label>
      <Input
        id={fieldId}
        name={name}
        aria-invalid={errors?.length ? true : undefined}
        aria-describedby={[hintId, errorId].filter(Boolean).join(" ") || undefined}
        {...props}
      />
      {hint && (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {errors?.length ? (
        <p id={errorId} className="text-xs font-medium text-destructive" role="alert">
          {errors[0]}
        </p>
      ) : null}
    </div>
  );
}

export function FormMessage({ status, message }: { status: string; message?: string }) {
  if (!message) return null;
  const tone =
    status === "success" ? "bg-ok-soft text-ok" : status === "error" ? "bg-low-soft text-low" : "bg-muted text-foreground";
  return (
    <p className={`rounded-xl px-3 py-2.5 text-sm font-medium ${tone}`} role={status === "error" ? "alert" : "status"}>
      {message}
    </p>
  );
}
