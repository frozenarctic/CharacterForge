#requires -Version 5.1
<#
    Portable launcher: locate a Python interpreter, then run generate_image.py
    from the same folder. ASCII-only on purpose: it must survive being exported
    to a machine with a different console code page.

    Lookup order:
      1. environment variable DSH_PYTHON (explicit override)
      2. the DSH runtime interpreter ($DSH_HOME or ~\.dsh\dsh-runtimes\*\dependencies\python\python.exe)
      3. python / python3 / py on PATH

    Usage (same arguments as generate_image.py):
      .\run_draw.ps1 --prompt "16:9 dusk, seaside container cafe" --ratio 16:9 --out "cafe.png"
#>
param(
    [Parameter(ValueFromRemainingArguments = $true)]
    [string[]] $Rest
)

$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$target = Join-Path $here 'generate_image.py'

if (-not (Test-Path $target)) {
    Write-Error "generate_image.py not found next to run_draw.ps1 - the skill folder is incomplete; export/import the whole skill directory."
    exit 1
}

$candidates = New-Object System.Collections.Generic.List[string]

if ($env:DSH_PYTHON) { $candidates.Add($env:DSH_PYTHON) }

$roots = @()
if ($env:DSH_HOME) { $roots += $env:DSH_HOME }
if ($env:USERPROFILE) { $roots += (Join-Path $env:USERPROFILE '.dsh') }
foreach ($root in ($roots | Select-Object -Unique)) {
    $pattern = Join-Path $root 'dsh-runtimes\*\dependencies\python\python.exe'
    Get-ChildItem $pattern -ErrorAction SilentlyContinue |
        Sort-Object FullName -Descending |
        ForEach-Object { $candidates.Add($_.FullName) }
}

foreach ($name in @('python', 'python3', 'py')) {
    $cmd = Get-Command $name -ErrorAction SilentlyContinue
    if ($cmd) { $candidates.Add($cmd.Source) }
}

$python = $candidates | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1

if (-not $python) {
    Write-Error 'No Python interpreter found. Fix it in one of these ways: (1) set DSH_PYTHON to python.exe; (2) install Python 3.10+ and put it on PATH; (3) let DSH install its runtime under ~\.dsh\dsh-runtimes\.'
    exit 1
}

& $python $target @Rest
exit $LASTEXITCODE
