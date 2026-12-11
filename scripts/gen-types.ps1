<#
  Baby 360 - regenere types/database.ts depuis la pile Supabase locale (npm run supabase:start)
  avec l'image postgres-meta (meme generateur que "supabase gen types").
#>
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
docker run -d --rm --name baby360-pgmeta --network baby360-local_default -e PG_META_DB_URL=postgres://postgres:postgres@db:5432/postgres -p 127.0.0.1:54480:8080 public.ecr.aws/supabase/postgres-meta:v1.1.0 | Out-Null
try {
  $r = $null
  for ($i = 0; $i -lt 30; $i++) {
    try { $r = Invoke-WebRequest 'http://127.0.0.1:54480/generators/typescript?included_schemas=public' -UseBasicParsing -TimeoutSec 5; break } catch { Start-Sleep 1 }
  }
  if (-not $r) { throw 'postgres-meta ne repond pas' }
  $body = [Text.Encoding]::UTF8.GetString($r.RawContentStream.ToArray())
  [IO.File]::WriteAllText((Join-Path $root 'types/database.ts'), $body, (New-Object Text.UTF8Encoding $false))
  Write-Host 'types/database.ts regenere.'
}
finally { docker stop baby360-pgmeta | Out-Null }
