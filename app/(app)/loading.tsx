export default function Loading() {
  return (
    <div className="grid gap-4" role="status" aria-label="Chargement">
      <div className="h-9 w-64 animate-pulse rounded-xl bg-muted" />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="h-48 animate-pulse rounded-2xl bg-muted" />
        <div className="h-48 animate-pulse rounded-2xl bg-muted" />
      </div>
    </div>
  );
}
