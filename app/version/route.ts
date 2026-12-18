/** Version en ligne (commit déployé) : l'application ouverte la compare à la sienne. */
export function GET() {
  return Response.json({ version: process.env.NEXT_PUBLIC_BUILD_ID ?? "local" }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}
