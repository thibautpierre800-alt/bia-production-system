#Requires -Version 5.1
<#
  AMCO BIA - installation sur IIS, en 2 clics.
  Lance normalement via Installer.cmd (qui gere l'elevation des droits).
  Peut aussi etre relance seul, en administrateur, pour mettre a jour une
  installation existante : il recopie l'application et garde la
  configuration IIS et le certificat deja en place.

  Les trois parametres sont optionnels : s'ils ne sont pas fournis, ils
  sont lus dans parametres.txt (a cote de ce script), puis, a defaut,
  les valeurs ci-dessous sont utilisees.
#>
[CmdletBinding()]
param(
  [string]$HostName,
  [string]$Path,
  [string]$SiteName,
  [string]$CertThumbprint
)

$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path

function Lire-Parametres {
  $valeurs = @{}
  $fichier = Join-Path $here "parametres.txt"
  if (Test-Path $fichier) {
    Get-Content $fichier | ForEach-Object {
      $ligne = $_.Trim()
      if ($ligne -and -not $ligne.StartsWith("#") -and $ligne.Contains("=")) {
        $p = $ligne.Split("=", 2)
        $valeurs[$p[0].Trim()] = $p[1].Trim()
      }
    }
  }
  return $valeurs
}

$defauts = Lire-Parametres
if (-not $HostName)       { $HostName       = $defauts["HostName"] }
if (-not $Path)           { $Path           = $defauts["Path"] }
if (-not $SiteName)       { $SiteName       = $defauts["SiteName"] }
if (-not $CertThumbprint) { $CertThumbprint = $defauts["CertThumbprint"] }
if (-not $HostName) { $HostName = "amco-bia.bia.local" }
if (-not $Path)     { $Path     = "C:\inetpub\amco-bia" }
if (-not $SiteName) { $SiteName = "AMCO BIA" }

Write-Host "=============================================="
Write-Host " AMCO BIA - installation serveur"
Write-Host "=============================================="
Write-Host "Nom du serveur : $HostName"
Write-Host "Dossier        : $Path"
Write-Host "Site IIS       : $SiteName"
Write-Host ""

$script:certUtilise = $null
$script:certAutoSigne = $false

function Etape {
  param([string]$Nom, [scriptblock]$Action)
  Write-Host "-- $Nom" -ForegroundColor Cyan
  try {
    & $Action
    Write-Host "   OK" -ForegroundColor Green
  } catch {
    Write-Host "   ERREUR : $($_.Exception.Message)" -ForegroundColor Red
    Write-Host ""
    Write-Host "Installation interrompue a cette etape. Rien avant n'est perdu :" -ForegroundColor Yellow
    Write-Host "relancer Installer.cmd une fois le point ci-dessus corrige." -ForegroundColor Yellow
    exit 1
  }
}

Etape "Verification des droits administrateur" {
  $id = [Security.Principal.WindowsIdentity]::GetCurrent()
  $p = New-Object Security.Principal.WindowsPrincipal($id)
  if (-not $p.IsInRole([Security.Principal.WindowsBuiltinRole]::Administrator)) {
    throw "Ce script doit tourner en administrateur. Relancer en double-cliquant sur Installer.cmd, et accepter la demande de Windows."
  }
}

$source = Join-Path $here "1-a-publier"
Etape "Verification des fichiers a publier" {
  if (-not (Test-Path (Join-Path $source "index.html"))) {
    throw "Dossier '1-a-publier' introuvable ou incomplet a cote de ce script (verifier que le dossier complet du paquet a bien ete decompresse)."
  }
}

Etape "Installation des fonctionnalites IIS (site web statique)" {
  $features = "Web-Server", "Web-Common-Http", "Web-Static-Content", "Web-Default-Doc", "Web-Http-Errors", "Web-Http-Redirect", "Web-Stat-Compression"
  foreach ($f in $features) {
    $etat = (Get-WindowsFeature -Name $f -ErrorAction SilentlyContinue).InstallState
    if ($etat -ne "Installed") { Install-WindowsFeature -Name $f | Out-Null }
  }
  Import-Module WebAdministration -ErrorAction Stop
}

Etape "Copie de l'application dans $Path" {
  New-Item -ItemType Directory -Path $Path -Force | Out-Null
  Get-ChildItem -Path $Path -Force | Where-Object { $_.Name -ne "web.config" } | Remove-Item -Recurse -Force
  Copy-Item -Path (Join-Path $source "*") -Destination $Path -Recurse -Force
  $webConfigCible = Join-Path $Path "web.config"
  $webConfigFourni = Join-Path $here "2-configuration-serveur\web.config"
  if (-not (Test-Path $webConfigCible) -and (Test-Path $webConfigFourni)) {
    Copy-Item $webConfigFourni $webConfigCible
  }
}

Etape "Recherche ou creation du certificat HTTPS" {
  if ($CertThumbprint) {
    $cert = Get-ChildItem Cert:\LocalMachine\My | Where-Object { $_.Thumbprint -eq $CertThumbprint }
    if (-not $cert) { throw "Aucun certificat avec l'empreinte fournie dans Cert:\LocalMachine\My." }
    $script:certUtilise = $cert
  } else {
    $cert = Get-ChildItem Cert:\LocalMachine\My |
      Where-Object { $_.DnsNameList -and ($_.DnsNameList.Unicode -contains $HostName) -and $_.NotAfter -gt (Get-Date) } |
      Sort-Object NotAfter -Descending | Select-Object -First 1
    if ($cert) {
      $script:certUtilise = $cert
    } else {
      Write-Host "   Aucun certificat valide trouve pour $HostName : creation d'un certificat auto-signe (5 ans)." -ForegroundColor Yellow
      $script:certUtilise = New-SelfSignedCertificate -DnsName $HostName -CertStoreLocation Cert:\LocalMachine\My -NotAfter (Get-Date).AddYears(5) -FriendlyName "AMCO BIA (auto-signe, a remplacer par le certificat Xefi)"
      $script:certAutoSigne = $true
    }
  }
}

Etape "Creation ou mise a jour du site IIS" {
  if (-not (Test-Path "IIS:\Sites\$SiteName")) {
    New-Website -Name $SiteName -PhysicalPath $Path -Port 443 -HostHeader $HostName -Ssl | Out-Null
  } else {
    Set-ItemProperty "IIS:\Sites\$SiteName" -Name physicalPath -Value $Path
  }
  $liaisonHttps = Get-WebBinding -Name $SiteName | Where-Object { $_.protocol -eq "https" } | Select-Object -First 1
  if (-not $liaisonHttps) {
    New-WebBinding -Name $SiteName -Protocol https -Port 443 -HostHeader $HostName -SslFlags 1
    $liaisonHttps = Get-WebBinding -Name $SiteName | Where-Object { $_.protocol -eq "https" } | Select-Object -First 1
  }
  $liaisonHttps.AddSslCertificate($script:certUtilise.Thumbprint, "my")
}

Etape "Ouverture du port 443 dans le pare-feu" {
  if (-not (Get-NetFirewallRule -DisplayName "AMCO BIA HTTPS" -ErrorAction SilentlyContinue)) {
    New-NetFirewallRule -DisplayName "AMCO BIA HTTPS" -Direction Inbound -Protocol TCP -LocalPort 443 -Action Allow | Out-Null
  }
}

Write-Host "-- Verification (https://$HostName/release.json)" -ForegroundColor Cyan
$script:verifOk = $false
try {
  Start-Sleep -Seconds 2
  if ($PSVersionTable.PSVersion.Major -ge 6) {
    $reponse = Invoke-WebRequest -Uri "https://$HostName/release.json" -UseBasicParsing -SkipCertificateCheck -TimeoutSec 10
  } else {
    $callbackPrecedent = [System.Net.ServicePointManager]::ServerCertificateValidationCallback
    [System.Net.ServicePointManager]::ServerCertificateValidationCallback = { $true }
    try {
      $reponse = Invoke-WebRequest -Uri "https://$HostName/release.json" -UseBasicParsing -TimeoutSec 10
    } finally {
      [System.Net.ServicePointManager]::ServerCertificateValidationCallback = $callbackPrecedent
    }
  }
  if ($reponse.StatusCode -ne 200) { throw "Reponse HTTP $($reponse.StatusCode) au lieu de 200." }
  Write-Host "   OK" -ForegroundColor Green
  $script:verifOk = $true
} catch {
  $msg = $_.Exception.Message
  if ($msg -match "resolu|resolved|No such host") {
    Write-Host "   NOM NON RESOLU : '$HostName' n'est pas encore connu de ce serveur (DNS)." -ForegroundColor Yellow
  } else {
    Write-Host "   AVERTISSEMENT : $msg" -ForegroundColor Yellow
  }
}

# Cette derniere verification est informative : elle ne doit jamais annuler ce qui
# precede (site IIS, copie, certificat, pare-feu sont deja en place a ce stade).
Write-Host ""
Write-Host "=============================================="
if ($script:verifOk) {
  Write-Host " Installation terminee : https://$HostName/" -ForegroundColor Green
} else {
  Write-Host " Installation terminee (verification finale a revoir, voir ci-dessous)" -ForegroundColor Yellow
}
Write-Host "=============================================="

if (-not $script:verifOk) {
  Write-Host ""
  Write-Host "Le site IIS, la copie de l'application, le certificat et le pare-feu sont en" -ForegroundColor Yellow
  Write-Host "place : seule la verification finale depuis ce serveur n'a pas abouti. Le plus" -ForegroundColor Yellow
  Write-Host "souvent, '$HostName' n'est pas encore declare dans le DNS interne (a demander" -ForegroundColor Yellow
  Write-Host "au service informatique). En attendant, pour tester depuis ce serveur : ajouter" -ForegroundColor Yellow
  Write-Host "une ligne a C:\Windows\System32\drivers\etc\hosts : <adresse IP de ce serveur>" -ForegroundColor Yellow
  Write-Host "suivie d'un espace puis '$HostName'. Une fois le DNS (ou cette ligne) en place," -ForegroundColor Yellow
  Write-Host "ouvrir https://$HostName/ suffit : pas besoin de relancer Installer.cmd." -ForegroundColor Yellow
}

if ($script:certAutoSigne) {
  Write-Host ""
  Write-Host "Certificat auto-signe en place : les navigateurs afficheront un avertissement" -ForegroundColor Yellow
  Write-Host "('non securise') tant que Xefi n'a pas fourni le vrai certificat. C'est normal," -ForegroundColor Yellow
  Write-Host "pas une panne. Une fois le certificat recu, double-cliquer sur" -ForegroundColor Yellow
  Write-Host "Changer-certificat.ps1 (voir LISEZ-MOI.txt) pour le mettre en place." -ForegroundColor Yellow
}
