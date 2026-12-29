param([string] $Version)

& {
  param([string] $RequestedVersion)

  $ErrorActionPreference = 'Stop'
  $asset = 'hancrafted-windows-x64.exe'
  $moveAttempts = 10
  $base = 'https://github.com/hancrafted/cli/releases'
  if ($env:HANCRAFTED_RELEASE_BASE) { $base = $env:HANCRAFTED_RELEASE_BASE }

  function Stop-Install([string] $Message) {
    throw "hancrafted install: $Message"
  }

  function Save-Asset([string] $Name, [string] $Destination) {
    & curl.exe -fsSL --proto-redir '=https' "$prefix/$Name" -o $Destination
    if ($LASTEXITCODE -ne 0) { Stop-Install "could not download $prefix/$Name. Nothing was installed." }
  }

  function Get-Sha256([string] $Path) {
    $algorithm = [System.Security.Cryptography.SHA256]::Create()
    $stream = [System.IO.File]::OpenRead($Path)
    try {
      return [System.BitConverter]::ToString($algorithm.ComputeHash($stream)).Replace('-', '').ToLowerInvariant()
    } finally {
      $stream.Dispose()
      $algorithm.Dispose()
    }
  }

  $machine = $env:PROCESSOR_ARCHITECTURE
  if ($env:PROCESSOR_ARCHITEW6432) { $machine = $env:PROCESSOR_ARCHITEW6432 }
  if ($env:OS -ne 'Windows_NT') {
    Stop-Install "this installer is for Windows. On macOS and Linux run: curl -fsSL $base/latest/download/install.sh | sh. Nothing was installed."
  }
  if ($machine -ne 'AMD64') {
    Stop-Install "this installer ships hancrafted for Windows on x64 (AMD64), and this machine is $machine. Nothing was installed."
  }
  if (-not $env:USERPROFILE) { Stop-Install 'USERPROFILE is not set.' }
  if (-not (Get-Command curl.exe -ErrorAction SilentlyContinue)) {
    Stop-Install 'curl.exe was not found. Windows 10 version 1803 and later include it. Nothing was installed.'
  }

  if ($RequestedVersion) {
    $number = $RequestedVersion -creplace '\Av', ''
    if ($number -notmatch '\A[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.]+)?\z') {
      Stop-Install "the version ""$RequestedVersion"" is not a semantic version such as 1.2.3 or v1.2.3-rc.1. Nothing was installed."
    }
    $prefix = "$base/download/v$number"
  } else {
    $prefix = "$base/latest/download"
  }

  $folder = Join-Path $env:USERPROFILE '.local\bin'
  $target = Join-Path $folder 'hancrafted.exe'
  if (Test-Path -LiteralPath $target -PathType Container) {
    Stop-Install "$target is a directory. Move it away and run the installer again. Nothing was installed."
  }

  $work = Join-Path ([System.IO.Path]::GetTempPath()) ('hancrafted-install-' + [System.Guid]::NewGuid().ToString('N'))
  $staged = Join-Path $folder ".hancrafted.$PID.exe"
  [void] [System.IO.Directory]::CreateDirectory($work)
  try {
    $download = Join-Path $work $asset
    Save-Asset $asset $download
    Save-Asset "$asset.sha256" "$download.sha256"

    $expected = ([System.IO.File]::ReadAllText("$download.sha256") -split '\s+')[0].ToLowerInvariant()
    if ($expected -notmatch '\A[0-9a-f]{64}\z') {
      Stop-Install "$asset.sha256 does not start with a sha256 sum. Nothing was installed."
    }
    $actual = Get-Sha256 $download
    if ($actual -ne $expected) {
      $hint = ''
      if (-not $RequestedVersion) {
        $hint = ' No version was given, so a new release may have been published between the two downloads: run the installer again, or pass a version.'
      }
      Stop-Install "sha256 mismatch for ${asset}: the release publishes $expected and the download is $actual. The download is corrupted or replaced, so nothing was installed.$hint"
    }

    [void] [System.IO.Directory]::CreateDirectory($folder)
    Copy-Item -LiteralPath $download -Destination $staged
    for ($attempt = 1; $attempt -le $moveAttempts; $attempt++) {
      try {
        Move-Item -LiteralPath $staged -Destination $target -Force
        break
      } catch {
        if ($attempt -eq $moveAttempts) {
          Stop-Install "could not replace $target. Close every running hancrafted and run the installer again. $_"
        }
        Start-Sleep -Milliseconds 500
      }
    }
  } finally {
    Remove-Item -LiteralPath $staged -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue
  }

  $installed = & $target --version
  if ($LASTEXITCODE -ne 0) { Stop-Install "installed $target, but it did not run." }
  Write-Output "installed hancrafted $installed at $target"

  $onPath = $env:Path -split ';' | ForEach-Object { $_.TrimEnd('\') }
  if ($onPath -notcontains $folder) {
    Write-Output ''
    Write-Output "$folder is not on your PATH. Run this line once, then open a new terminal:"
    Write-Output ''
    Write-Output '[Environment]::SetEnvironmentVariable(''Path'', [Environment]::GetEnvironmentVariable(''Path'', ''User'') + '';'' + $env:USERPROFILE + ''\.local\bin'', ''User'')'
  }
} $Version
