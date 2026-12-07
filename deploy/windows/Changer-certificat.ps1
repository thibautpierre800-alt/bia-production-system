#Requires -Version 5.1
<#
  A utiliser une seule fois, quand Xefi fournit le vrai certificat HTTPS,
  pour remplacer le certificat auto-signe pose par Installer.cmd - sans
  toucher au reste de l'installation (fichiers, site IIS, pare-feu).

  Utilisation : clic droit sur ce fichier > "Executer avec PowerShell",
  en administrateur, puis entrer l'empreinte (thumbprint) du certificat
  quand elle est demandee. L'empreinte se trouve dans le gestionnaire de
  certificats (certlm.msc), Personnel > Certificats, colonne "Empreinte
  numerique" (l'afficher par clic droit sur l'entete de colonne si besoin).
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)][string]$CertThumbprint,
  [string]$SiteName,
  [string]$HostName
)

$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$defauts = @{}
$fichier = Join-Path $here "parametres.txt"
if (Test-Path $fichier) {
  Get-Content $fichier | ForEach-Object {
    $ligne = $_.Trim()
    if ($ligne -and -not $ligne.StartsWith("#") -and $ligne.Contains("=")) {
      $p = $ligne.Split("=", 2)
      $defauts[$p[0].Trim()] = $p[1].Trim()
    }
  }
}
if (-not $SiteName) { $SiteName = $defauts["SiteName"]; if (-not $SiteName) { $SiteName = "AMCO BIA" } }
if (-not $HostName) { $HostName = $defauts["HostName"]; if (-not $HostName) { $HostName = "amco-bia.bia.local" } }

$CertThumbprint = $CertThumbprint -replace "\s", ""
Import-Module WebAdministration

$cert = Get-ChildItem Cert:\LocalMachine\My | Where-Object { $_.Thumbprint -eq $CertThumbprint }
if (-not $cert) {
  throw "Aucun certificat avec l'empreinte '$CertThumbprint' dans Cert:\LocalMachine\My. L'importer d'abord (certlm.msc > Personnel > Importer)."
}

$liaisonHttps = Get-WebBinding -Name $SiteName | Where-Object { $_.protocol -eq "https" } | Select-Object -First 1
if (-not $liaisonHttps) {
  throw "Aucune liaison https trouvee sur le site IIS '$SiteName'. Lancer d'abord Installer.cmd."
}

$liaisonHttps.AddSslCertificate($CertThumbprint, "my")
Write-Host "Certificat mis a jour sur '$SiteName' ($HostName)." -ForegroundColor Green
Write-Host "Ouvrir https://$HostName/ dans un navigateur pour verifier qu'il n'y a plus d'avertissement."
