# Downloads the official, pinned MSI. No auth key or account token is shipped.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$programs = if ($env:ProgramW6432) { $env:ProgramW6432 } else { $env:ProgramFiles }
$existing = Join-Path $programs 'Tailscale\tailscale.exe'
if (Test-Path $existing) { exit 0 }
$dir = Join-Path ([IO.Path]::GetTempPath()) ('roda-network-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $dir | Out-Null
$msi = Join-Path $dir 'tailscale-setup.msi'
try {
  Invoke-WebRequest -UseBasicParsing -Uri 'https://pkgs.tailscale.com/stable/tailscale-setup-1.104.1-amd64.msi' -OutFile $msi
  $expected = '6da8bcdb0d45a214cae0e8a88c2987ad48dec134bf04dffb9c05f1354c02b0b4'
  if ((Get-FileHash -Algorithm SHA256 $msi).Hash.ToLowerInvariant() -ne $expected) { throw 'O arquivo baixado não passou pela verificação de integridade.' }
  $signature = Get-AuthenticodeSignature $msi
  if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch '(?:^|,\s*)O=Tailscale Inc\.(?:,|$)') { throw 'A assinatura oficial do Tailscale não foi validada.' }
  $process = Start-Process -FilePath "$env:SystemRoot\System32\msiexec.exe" -ArgumentList @('/i', ('"' + $msi + '"'), '/passive', '/norestart', 'TS_UNATTENDEDMODE=always') -Verb RunAs -Wait -PassThru
  if ($process.ExitCode -notin @(0, 3010, 1641)) { throw "O instalador do Tailscale terminou com código $($process.ExitCode)." }
  exit 0
} catch {
  Write-Error -ErrorAction Continue $_.Exception.Message
  exit 1
} finally {
  Remove-Item -LiteralPath $dir -Recurse -Force -ErrorAction SilentlyContinue
}
