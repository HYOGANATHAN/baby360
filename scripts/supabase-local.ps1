<#
  Baby 360 - pile Supabase locale (Docker) pour developper et tester sans compte Supabase.
  start : demarre la base, l'authentification, l'API et la passerelle, puis applique
          les migrations et le jeu de demonstration (supabase/seed.sql).
  stop  : arrete et supprime les conteneurs (les donnees de la pile locale sont perdues).
  Fichier en ASCII (Windows PowerShell 5.1).
#>
param([ValidateSet('start', 'stop')][string]$Action = 'start', [switch]$NoSeed)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$root = Split-Path -Parent $PSScriptRoot
$compose = Join-Path $root 'supabase/local/docker-compose.yml'
# Jetons de la pile locale pour le conteneur de stockage (signes avec le secret de dev public)
Push-Location $root
$env:BABY360_LOCAL_ANON_KEY = (node -e "import('./scripts/local-keys.mjs').then(m => console.log(m.localAnonKey()))").Trim()
$env:BABY360_LOCAL_SERVICE_KEY = (node -e "import('./scripts/local-keys.mjs').then(m => console.log(m.localServiceKey()))").Trim()
Pop-Location

function Invoke-Native([scriptblock]$Block) {
  $previous = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  & $Block 2>&1 | ForEach-Object { "$_" } | Where-Object { $_ -match '\S' -and $_ -notmatch 'NOTICE' } | ForEach-Object { Write-Host "  $_" }
  $code = $LASTEXITCODE; $ErrorActionPreference = $previous
  if ($code -ne 0) { throw "Commande en echec (code $code)" }
}

if ($Action -eq 'stop') {
  Invoke-Native { docker compose -f $compose down -v --remove-orphans }
  Write-Host 'Pile Supabase locale arretee.'
  return
}

Write-Host '== Demarrage de la base'
Invoke-Native { docker compose -f $compose up -d --wait db }

# Mots de passe des roles de service (pile locale uniquement)
$sql = "alter role authenticator with password 'postgres'; alter role supabase_auth_admin with password 'postgres'; alter role supabase_admin with password 'postgres'; alter role supabase_storage_admin with password 'postgres'; create schema if not exists _realtime; alter schema _realtime owner to supabase_admin;"
Invoke-Native { docker compose -f $compose exec -T db psql -U supabase_admin -h localhost -d postgres -v ON_ERROR_STOP=1 -q -c $sql }

Write-Host "== Demarrage de l'authentification (migrations GoTrue)"
Invoke-Native { docker compose -f $compose up -d auth }
$ok = $false
for ($i = 0; $i -lt 60; $i++) {
  Start-Sleep -Seconds 2
  $logs = docker compose -f $compose logs auth 2>&1 | Out-String
  if ($logs -match 'GoTrue API started|API started') { $ok = $true; break }
}
if (-not $ok) { docker compose -f $compose logs auth; throw "GoTrue ne demarre pas" }

Write-Host '== Demarrage du stockage de fichiers (schema storage)'
Invoke-Native { docker compose -f $compose up -d storage }
$ok = $false
for ($i = 0; $i -lt 60; $i++) {
  Start-Sleep -Seconds 2
  $has = docker compose -f $compose exec -T db psql -U postgres -h localhost -tAc "select to_regclass('storage.objects') is not null"
  if ("$has".Trim() -eq 't') { $ok = $true; break }
}
if (-not $ok) { docker compose -f $compose logs storage; throw "Le stockage ne demarre pas" }

Write-Host '== Migrations Baby 360'
Invoke-Native { docker compose -f $compose exec -T db mkdir -p /tmp/baby360 }
Invoke-Native { docker compose -f $compose cp (Join-Path $root 'supabase/migrations') db:/tmp/baby360/ }
Invoke-Native { docker compose -f $compose cp (Join-Path $root 'supabase/seed.sql') db:/tmp/baby360/seed.sql }
# Suivi des migrations appliquees : relancer start ne rejoue pas une migration.
Invoke-Native { docker compose -f $compose exec -T db psql -U postgres -h localhost -v ON_ERROR_STOP=1 -q -c "create schema if not exists local_meta; create table if not exists local_meta.applied_migrations (name text primary key, applied_at timestamptz not null default now());" }
Get-ChildItem (Join-Path $root 'supabase/migrations') -Filter *.sql | Sort-Object Name | ForEach-Object {
  $name = $_.Name
  $done = docker compose -f $compose exec -T db psql -U postgres -h localhost -tAc "select 1 from local_meta.applied_migrations where name = '$name'"
  if ("$done".Trim() -eq '1') { Write-Host "   $name (deja appliquee)"; return }
  Write-Host "   $name"
  $file = "/tmp/baby360/migrations/$name"
  Invoke-Native { docker compose -f $compose exec -T -e PGCLIENTENCODING=UTF8 db psql -U postgres -h localhost -v ON_ERROR_STOP=1 -q -f $file }
  Invoke-Native { docker compose -f $compose exec -T db psql -U postgres -h localhost -q -c "insert into local_meta.applied_migrations (name) values ('$name')" }
}
if (-not $NoSeed) {
  Write-Host '== Jeu de demonstration'
  Invoke-Native { docker compose -f $compose exec -T -e PGCLIENTENCODING=UTF8 db psql -U postgres -h localhost -v ON_ERROR_STOP=1 -q -f /tmp/baby360/seed.sql }
}

Write-Host "== Demarrage de l'API et de la passerelle"
Invoke-Native { docker compose -f $compose up -d rest realtime storage }
# Passerelle recreee : relit kong.yml si les routes ont change
Invoke-Native { docker compose -f $compose up -d --force-recreate kong }
$ok = $false
for ($i = 0; $i -lt 40; $i++) {
  Start-Sleep -Seconds 1
  try { Invoke-WebRequest 'http://127.0.0.1:54421/auth/v1/health' -UseBasicParsing -TimeoutSec 2 | Out-Null; $ok = $true; break } catch { }
}
if (-not $ok) { throw 'La passerelle ne repond pas sur le port 54421' }
Write-Host 'Pile Supabase locale prete : http://127.0.0.1:54421 (variables : node scripts/local-keys.mjs)'
