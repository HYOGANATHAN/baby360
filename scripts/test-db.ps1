<#
  Baby 360 - applique les migrations sur un PostgreSQL Supabase jetable (Docker)
  puis lance supabase/tests/rls_test.sql. Ne touche a aucune base existante :
  le conteneur "baby360-db-test" est cree puis supprime.

  Usage : npm run test:db            (ou -Keep pour garder le conteneur)
  Fichier volontairement en ASCII (Windows PowerShell 5.1 lit les .ps1 sans BOM en ANSI).
#>
param([switch]$Keep)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$root = Split-Path -Parent $PSScriptRoot
$image = 'public.ecr.aws/supabase/postgres:17.12.0.006'
$name = 'baby360-db-test'

function Invoke-Psql([string]$File, [string]$User = 'postgres') {
  # psql ecrit les NOTICE sur stderr : on les affiche sans les traiter comme des erreurs
  $previous = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  docker exec -e PGCLIENTENCODING=UTF8 $name psql -U $User -d postgres -h localhost -v ON_ERROR_STOP=1 -q -t -f $File 2>&1 |
    ForEach-Object { "$_" -replace '^psql:[^ ]+ NOTICE:\s+', '' } |
    Where-Object { $_.Trim() -ne '' } |
    ForEach-Object { Write-Host $_ }
  $code = $LASTEXITCODE
  $ErrorActionPreference = $previous
  if ($code -ne 0) { throw "Echec : $File" }
}

docker rm -f $name 2>$null | Out-Null
docker run -d --name $name -e POSTGRES_PASSWORD=postgres $image | Out-Null
try {
  $ready = $false
  for ($i = 0; $i -lt 60; $i++) {
    Start-Sleep -Seconds 2
    docker exec $name pg_isready -U postgres -h localhost 2>$null | Out-Null
    if ($LASTEXITCODE -eq 0) { $ready = $true; break }
  }
  if (-not $ready) { throw 'PostgreSQL ne demarre pas' }
  Start-Sleep -Seconds 4

  # Copie des fichiers dans le conteneur (evite toute conversion d'encodage par le terminal)
  docker exec $name mkdir -p /tmp/baby360 | Out-Null
  docker cp (Join-Path $root 'supabase/migrations') "${name}:/tmp/baby360/migrations" | Out-Null
  docker cp (Join-Path $root 'supabase/tests') "${name}:/tmp/baby360/tests" | Out-Null

  Write-Host '== Compatibilite Auth (base de test)'
  Invoke-Psql '/tmp/baby360/tests/auth_compat.sql' 'supabase_admin'

  $files = Get-ChildItem (Join-Path $root 'supabase/migrations') -Filter *.sql | Sort-Object Name
  foreach ($f in $files) {
    Write-Host "== Migration $($f.Name)"
    Invoke-Psql "/tmp/baby360/migrations/$($f.Name)"
  }
  Write-Host '== Tests de securite et de regles metier'
  Invoke-Psql '/tmp/baby360/tests/rls_test.sql'
}
finally {
  if (-not $Keep) { docker rm -f $name 2>$null | Out-Null }
}
