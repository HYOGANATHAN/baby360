"use client";

import { PencilIcon, Trash2Icon } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { SelectField, TextareaField } from "@/components/forms/choice-fields";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { errorMessage, useActionForm } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { type AdminColumn, isBooleanType, isJsonType, isNumberType, toCellText, toInputValue } from "@/lib/admin/console";
import { deleteRow, updateRow } from "../../console-actions";

type Props = {
  table: string;
  tableName: string;
  columns: AdminColumn[];
  row: Record<string, unknown>;
  rowKey: Record<string, unknown>;
  canDelete: boolean;
};

const fieldId = (key: Record<string, unknown>, column: string) =>
  `ligne-${Object.values(key).join("-").replace(/[^a-zA-Z0-9-]/g, "")}-${column}`;

function EditForm({ table, columns, row, rowKey, onDone }: Omit<Props, "tableName" | "canDelete"> & { onDone: () => void }) {
  const f = useActionForm(updateRow);
  useEffect(() => {
    if (f.state.status === "success") onDone();
  }, [f.state, onDone]);
  const editable = columns.filter((c) => c.editable);
  const readOnly = columns.filter((c) => !c.editable);
  return (
    <form key={f.key} action={f.formAction} className="grid gap-4" noValidate>
      <input type="hidden" name="table" value={table} />
      <input type="hidden" name="key" value={JSON.stringify(rowKey)} />
      {editable.length === 0 && <p className="text-sm text-muted-foreground">Aucune colonne modifiable dans cette table.</p>}
      {editable.map((c) => {
        const id = fieldId(rowKey, c.name);
        const original = toInputValue(row[c.name]);
        const name = `c:${c.name}`;
        const value = f.pick(name, original);
        const hint = `${c.type}${c.nullable ? " · vide = aucune valeur" : " · obligatoire"}`;
        return (
          <div key={c.name}>
            <input type="hidden" name={`o:${c.name}`} value={original} />
            {isBooleanType(c.type) ? (
              <SelectField
                id={id}
                name={name}
                label={c.name}
                hint={hint}
                placeholder={c.nullable ? "(aucune valeur)" : undefined}
                options={[
                  { value: "true", label: "Oui" },
                  { value: "false", label: "Non" },
                ]}
                defaultValue={value}
                errors={f.e[name]}
              />
            ) : isJsonType(c.type) || original.length > 80 ? (
              <TextareaField id={id} name={name} label={c.name} hint={hint} defaultValue={value} errors={f.e[name]} />
            ) : (
              <FormField
                id={id}
                name={name}
                label={c.name}
                hint={hint}
                defaultValue={value}
                inputMode={isNumberType(c.type) ? "decimal" : undefined}
                errors={f.e[name]}
                autoComplete="off"
              />
            )}
          </div>
        );
      })}
      {readOnly.length > 0 && (
        <details className="rounded-2xl bg-muted p-3 text-sm">
          <summary className="cursor-pointer font-semibold">Colonnes non modifiables ({readOnly.length})</summary>
          <dl className="mt-2 grid gap-1.5">
            {readOnly.map((c) => (
              <div key={c.name} className="grid gap-0.5">
                <dt className="font-mono text-xs text-muted-foreground">{c.name}</dt>
                <dd className="break-all">{c.masked ? "(masqué)" : toCellText(row[c.name], 400)}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      <FormMessage status={f.state.status === "error" ? "error" : "idle"} message={errorMessage(f.state)} />
      {editable.length > 0 && (
        <Button type="submit" disabled={f.pending} className="justify-self-start">
          {f.pending ? "Enregistrement…" : "Enregistrer"}
        </Button>
      )}
    </form>
  );
}

export function RowActions({ table, tableName, columns, row, rowKey, canDelete }: Props) {
  const [dialog, setDialog] = useState<"edit" | "delete" | null>(null);
  const [pending, startTransition] = useTransition();
  const close = () => setDialog(null);
  const label = Object.values(rowKey).map(String).join(" · ");
  const filePath = (row.storage_path ?? row.photo_path ?? null) as string | null;

  const remove = () =>
    startTransition(async () => {
      const res = await deleteRow(table, rowKey, filePath);
      if (res.ok) {
        toast.success(res.message);
        close();
      } else toast.error(res.message);
    });

  return (
    <div className="flex gap-1.5">
      <Button variant="outline" size="sm" onClick={() => setDialog("edit")} aria-label={`Modifier la ligne ${label}`}>
        <PencilIcon aria-hidden /> Modifier
      </Button>
      {canDelete && (
        <Button variant="ghost" size="icon" onClick={() => setDialog("delete")} aria-label={`Supprimer la ligne ${label}`} title="Supprimer">
          <Trash2Icon aria-hidden />
        </Button>
      )}
      <Dialog open={dialog === "edit"} onOpenChange={(o) => setDialog(o ? "edit" : null)} title={`Modifier · ${tableName}`} description={label}>
        <EditForm table={table} columns={columns} row={row} rowKey={rowKey} onDone={close} />
      </Dialog>
      <Dialog open={dialog === "delete"} onOpenChange={(o) => setDialog(o ? "delete" : null)} title="Supprimer cette ligne ?" description={`${tableName} · ${label}`}>
        <div className="grid gap-4 text-sm">
          <p>
            La ligne sera effacée définitivement, ainsi que tout ce qui en dépend dans la base (par exemple, supprimer un
            foyer efface son bébé, son suivi et ses fichiers). <strong>Action irréversible.</strong>
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="destructive" onClick={remove} disabled={pending}>
              <Trash2Icon aria-hidden /> {pending ? "Suppression…" : "Supprimer définitivement"}
            </Button>
            <Button variant="outline" onClick={close}>
              Annuler
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
