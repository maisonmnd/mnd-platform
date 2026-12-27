<#
  MND SAUVEGARDE : LA TACHE DE NUIT (26 novembre 2026).

  "Sauvegarder hors de Supabase, et essayer une restauration" (audit du
  Trone, valide par Yeman). Ce script pose la tache Windows qui lance chaque
  nuit scripts/sauvegarde-hors-supabase.mjs. Il ne fait rien d'autre ; il se
  relance sans danger (il remplace la tache et recopie les scripts).

  CE QU'IL FAIT :
    1. Copie sauvegarde-hors-supabase.mjs et sauvegarde-commun.mjs dans
       %USERPROFILE%\.mnd\sauvegarde : la tache ne depend ni de la branche du
       depot, ni d'un verrou de OneDrive sur le dossier du depot. Apres une
       modification de ces scripts, relancer cet installateur.
    2. Ecrit %USERPROFILE%\.mnd\sauvegarde.json (adresse du projet lue dans
       .env.local, dossier, garde, cle publique, journal). Aucun secret.
    3. Pose la tache "MND Sauvegarde" : chaque jour a 03:30 HEURE DE COTONOU
       (convertie dans le fuseau du poste, quel qu'il soit).

  LES REGLAGES DE LA TACHE, ET POURQUOI :
    - "Executer des que possible si un demarrage planifie est manque"
      (StartWhenAvailable) : un PC portable eteint ou en veille a 03:30 fait
      sa sauvegarde des qu'il se rallume. C'est ce qui la fait tourner
      "quand le PC est allume".
    - ELLE REPASSE CHAQUE HEURE, avec --si-besoin (27 decembre 2026). Lancee
      une seule fois par jour, elle partait pendant un bref reveil du PC en
      veille, se faisait couper, et attendait le lendemain : aucune archive
      du 8 au 25 decembre. Tant que la derniere archive a plus de vingt
      heures, elle recommence ; sinon elle s'arrete aussitot.
    - SANS FENETRE (conhost --headless) : une fenetre noire se ferme d'un
      clic, et la sauvegarde avec elle.
    - Le script attend le reseau jusqu'a 30 minutes au reveil.
    - Sur batterie aussi ; arret au bout de 2 heures ; jamais deux a la fois.
    - PAS de reveil du PC par defaut (-Reveille pour le permettre) : un
      portable qui s'allume seul la nuit dans un sac chauffe.
    - LE COMPTE : en administrateur, la tache tourne "que la session soit
      ouverte ou non" (S4U : aucun mot de passe enregistre). Sans
      administrateur (ou avec -SessionOuverte), elle tourne quand la session
      de Yeman est ouverte, ecran verrouille compris, et rattrape a
      l'ouverture de session ce qu'elle a manque. Sur ce portable, c'est la
      meme chose a un detail pres : un PC allume et reste a l'ecran de
      connexion apres un redemarrage. Relancer ce script en administrateur
      pour couvrir ce cas aussi.

  Usage (PowerShell, depuis le depot) :
    powershell -ExecutionPolicy Bypass -File scripts\sauvegarde-installe-la-tache.ps1
      [-Dossier "<dossier>"] [-HeureDeCotonou 03:30] [-Garder 30]
      [-SessionOuverte] [-Reveille] [-Desinstalle]
  Essayer tout de suite : Start-ScheduledTask -TaskName "MND Sauvegarde"
  Le journal : %USERPROFILE%\.mnd\sauvegarde-journal.txt
#>
[CmdletBinding()]
param(
  [string]$Dossier = '',
  [string]$HeureDeCotonou = '03:30',
  [int]$Garder = 30,
  [switch]$SessionOuverte,
  [switch]$Reveille,
  [switch]$Desinstalle
)

$ErrorActionPreference = 'Stop'
$NomDeLaTache = 'MND Sauvegarde'
$Racine = Split-Path -Parent $PSScriptRoot
$Maison = Join-Path $env:USERPROFILE '.mnd'
$Installe = Join-Path $Maison 'sauvegarde'

if ($Desinstalle) {
  if (Get-ScheduledTask -TaskName $NomDeLaTache -ErrorAction SilentlyContinue) {
    Unregister-ScheduledTask -TaskName $NomDeLaTache -Confirm:$false
    Write-Output "Tache '$NomDeLaTache' retiree. Les archives et la cle ne sont pas touchees."
  } else {
    Write-Output "Aucune tache '$NomDeLaTache' sur ce poste."
  }
  return
}

# 1. Ce qu'il faut avant : Node, l'adresse du projet, la cle publique, la cle de l'API de gestion.
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { throw 'Node introuvable sur ce poste.' }

$envLocal = Join-Path $Racine '.env.local'
if (-not (Test-Path $envLocal)) { throw ".env.local introuvable dans $Racine (l'adresse du projet y est lue)." }
$ligne = Select-String -Path $envLocal -Pattern '^VITE_SUPABASE_URL=(.+)$' | Select-Object -First 1
if (-not $ligne) { throw 'VITE_SUPABASE_URL introuvable dans .env.local.' }
$url = $ligne.Matches[0].Groups[1].Value.Trim()

$clePublique = Join-Path $Maison 'sauvegarde-cle-publique.pem'
if (-not (Test-Path $clePublique)) { throw "La cle publique manque ($clePublique) : node scripts\sauvegarde-cle.mjs genere" }

$jeton = Join-Path $env:USERPROFILE '.supabase\access-token'
if (-not $env:SUPABASE_ACCESS_TOKEN -and -not (Test-Path $jeton)) { throw "La cle de l'API de gestion Supabase manque ($jeton)." }

if (-not $Dossier) {
  $od = $env:OneDrive
  if (-not $od) { $od = $env:OneDriveConsumer }
  if (-not $od) { throw 'OneDrive introuvable sur ce poste : passer -Dossier.' }
  $Dossier = Join-Path $od 'Sauvegardes MND'
}
if ($Garder -lt 1) { throw '-Garder vaut au moins 1.' }

# 2. Les scripts, copies hors du depot.
New-Item -ItemType Directory -Force -Path $Installe | Out-Null
Copy-Item -Force (Join-Path $PSScriptRoot 'sauvegarde-hors-supabase.mjs') $Installe
Copy-Item -Force (Join-Path $PSScriptRoot 'sauvegarde-commun.mjs') $Installe

# 3. Les reglages (UTF-8 sans BOM : Node les lit tels quels).
$reglages = [ordered]@{
  url = $url
  dossier = $Dossier
  garder = $Garder
  clePublique = $clePublique
  journal = (Join-Path $Maison 'sauvegarde-journal.txt')
  fichiers = $true
}
$json = $reglages | ConvertTo-Json
[System.IO.File]::WriteAllText((Join-Path $Maison 'sauvegarde.json'), $json, (New-Object System.Text.UTF8Encoding $false))

# 4. L'heure : 03:30 a Cotonou, dite dans le fuseau du poste.
$cotonou = [System.TimeZoneInfo]::FindSystemTimeZoneById('W. Central Africa Standard Time')
$heure = [datetime]::ParseExact($HeureDeCotonou, 'HH:mm', [System.Globalization.CultureInfo]::InvariantCulture)
$jour = [System.TimeZoneInfo]::ConvertTimeFromUtc([datetime]::UtcNow, $cotonou).Date
$aCotonou = [datetime]::SpecifyKind($jour.Add($heure.TimeOfDay), [System.DateTimeKind]::Unspecified)
$auPoste = [System.TimeZoneInfo]::ConvertTime($aCotonou, $cotonou, [System.TimeZoneInfo]::Local)

# 5. La tache.
$script = Join-Path $Installe 'sauvegarde-hors-supabase.mjs'
$conhost = Join-Path $env:SystemRoot 'System32\conhost.exe'
$action = New-ScheduledTaskAction -Execute $conhost -Argument ('--headless "' + $node + '" "' + $script + '" --si-besoin') -WorkingDirectory $Installe
$declencheur = New-ScheduledTaskTrigger -Daily -At $auPoste
$declencheur.Repetition = (New-ScheduledTaskTrigger -Once -At $auPoste -RepetitionInterval (New-TimeSpan -Hours 1) -RepetitionDuration (New-TimeSpan -Hours 24)).Repetition
$reglagesDeLaTache = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit (New-TimeSpan -Hours 2) -MultipleInstances IgnoreNew
if ($Reveille) { $reglagesDeLaTache.WakeToRun = $true }

$moi = [System.Security.Principal.WindowsIdentity]::GetCurrent()
$administrateur = (New-Object System.Security.Principal.WindowsPrincipal($moi)).IsInRole([System.Security.Principal.WindowsBuiltInRole]::Administrator)
if ($administrateur -and -not $SessionOuverte) {
  $principal = New-ScheduledTaskPrincipal -UserId $moi.Name -LogonType S4U -RunLevel Limited
  $quand = 'que la session soit ouverte ou non (S4U, aucun mot de passe enregistre)'
} else {
  $principal = New-ScheduledTaskPrincipal -UserId $moi.Name -LogonType Interactive -RunLevel Limited
  $quand = "quand la session est ouverte (ecran verrouille compris) ; relancer en administrateur pour qu'elle tourne aussi session fermee"
}

Register-ScheduledTask -TaskName $NomDeLaTache -Action $action -Trigger $declencheur -Settings $reglagesDeLaTache -Principal $principal `
  -Description 'Maison MND : sauvegarde scellee de la base hors de Supabase (scripts/sauvegarde-hors-supabase.mjs).' -Force | Out-Null

Write-Output "Tache '$NomDeLaTache' posee."
Write-Output "  chaque jour a $HeureDeCotonou heure de Cotonou ($($auPoste.ToString('HH:mm')) a l'heure de ce poste), puis chaque heure tant que l'archive du jour manque"
Write-Output "  tourne $quand"
Write-Output "  dossier des archives : $Dossier (garde $Garder)"
Write-Output "  scripts : $Installe"
Write-Output "  journal : $(Join-Path $Maison 'sauvegarde-journal.txt')"
Write-Output "Essayer tout de suite : Start-ScheduledTask -TaskName '$NomDeLaTache'"
