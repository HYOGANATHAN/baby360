import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type Common = { name: string; label: string; hint?: string; errors?: string[] };

const fieldClass =
  "w-full min-w-0 rounded-2xl border border-input bg-white/85 px-4 text-base outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive md:text-sm";

function Help({ id, hint, errors }: { id: string; hint?: string; errors?: string[] }) {
  return (
    <>
      {hint && (
        <p id={`${id}-aide`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {errors?.length ? (
        <p id={`${id}-erreur`} className="text-xs font-medium text-destructive" role="alert">
          {errors[0]}
        </p>
      ) : null}
    </>
  );
}

const describedBy = (id: string, hint?: string, errors?: string[]) =>
  [hint && `${id}-aide`, errors?.length && `${id}-erreur`].filter(Boolean).join(" ") || undefined;

/** Liste déroulante native (accessible, utilisable au clavier et sur mobile). */
export function SelectField({
  name,
  label,
  hint,
  errors,
  options,
  placeholder,
  id,
  ...props
}: Common & React.ComponentProps<"select"> & { options: { value: string; label: string }[]; placeholder?: string }) {
  const fieldId = id ?? name;
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={fieldId}>{label}</Label>
      <select
        id={fieldId}
        name={name}
        aria-invalid={errors?.length ? true : undefined}
        aria-describedby={describedBy(fieldId, hint, errors)}
        className={cn(fieldClass, "h-11")}
        {...props}
      >
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <Help id={fieldId} hint={hint} errors={errors} />
    </div>
  );
}

export function TextareaField({ name, label, hint, errors, id, ...props }: Common & React.ComponentProps<"textarea">) {
  const fieldId = id ?? name;
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={fieldId}>{label}</Label>
      <textarea
        id={fieldId}
        name={name}
        aria-invalid={errors?.length ? true : undefined}
        aria-describedby={describedBy(fieldId, hint, errors)}
        className={cn(fieldClass, "min-h-24 py-2")}
        {...props}
      />
      <Help id={fieldId} hint={hint} errors={errors} />
    </div>
  );
}

export function CheckboxField({ name, label, defaultChecked }: { name: string; label: string; defaultChecked?: boolean }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="size-5 accent-[var(--sage-strong)]" />
      {label}
    </label>
  );
}
