<#
  Downloads the ingredients of every Wizard101 crafting recipe from Wizard404's public API
  (https://wizard404.com/api/v1) into data-import/w404_recipes.jsonl, one line per recipe.
  scripts/gen_tc_recipes.py then builds the Treasure Card recipes from it into the app.

  Run it from the repo folder in PowerShell:
      powershell -ExecutionPolicy Bypass -File .\scripts\w404\Get-W404Recipes.ps1

  - Slow on purpose: 50 requests a minute, under Wizard404's limit of 60 a minute for detail requests.
    About 13,400 recipes, so roughly 4 and a half hours. Leave it running (e.g. overnight).
  - Safe to stop (Ctrl+C or close the window) and run again: it skips recipes it already saved.
  - Wizard404 blocks plain scripts with a browser check unless they send an API key. Put your key in the
    W404_API_KEY environment variable first (it isn't saved anywhere and never goes in the repo):
        $env:W404_API_KEY = Read-Host 'Wizard404 API key'
    then run the command above in the same window. The key is sent only to wizard404.com.
  - Only reads public data; sends no password or personal information.
#>
param(
  [int]$PerMinute = 50,
  [string]$Out = (Join-Path $PSScriptRoot '..\..\data-import\w404_recipes.jsonl'),
  [string]$Base = 'https://wizard404.com/api/v1',
  [int]$Limit = 0  # for testing: stop after this many recipes (0 = all)
)
$ErrorActionPreference = 'Stop'
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch { }
$ua = 'w101-dmg-calculator-recipe-import/1.0 (fan tool; under 1 request a second)'
$headers = @{ Accept = 'application/json' }
$key = [string]$env:W404_API_KEY
if ($key.Trim()) {
  # Wizard404's docs don't say which header the key goes in, so send it the two usual ways.
  $headers['Authorization'] = 'Bearer ' + $key.Trim()
  $headers['X-API-Key'] = $key.Trim()
  Write-Host 'Using your Wizard404 API key.'
} else {
  Write-Host 'No API key set (W404_API_KEY). Wizard404 may refuse the requests; see the notes at the top of this script.' -ForegroundColor Yellow
}
$Out = [IO.Path]::GetFullPath($Out)
$listFile = [IO.Path]::ChangeExtension($Out, '.ids.txt')
New-Item -ItemType Directory -Force -Path (Split-Path $Out) | Out-Null

function Get-Json([string]$url) {
  for ($try = 1; $try -le 6; $try++) {
    try {
      return Invoke-RestMethod -Uri $url -UserAgent $ua -TimeoutSec 90 -Headers $headers
    } catch {
      $code = 0
      if ($_.Exception.Response) { $code = [int]$_.Exception.Response.StatusCode }
      if ($code -eq 404) { return $null }
      if ($code -eq 403) {
        if ($key.Trim()) { Write-Host "Wizard404 refused the request (403) even with your API key. Stopping; tell Claude." -ForegroundColor Red }
        else { Write-Host "Wizard404 refused the request (403): it wants an API key. Set W404_API_KEY (see the top of this script) and run it again." -ForegroundColor Red }
        exit 1
      }
      $wait = if ($code -eq 429) { 65 } else { [Math]::Min(300, 5 * [Math]::Pow(2, $try)) }
      Write-Host "  Request failed ($code). Waiting $wait seconds, then trying again..."
      Start-Sleep -Seconds $wait
    }
  }
  throw "Gave up on $url"
}

# 1. The list of every recipe (about 135 requests of 100).
if (-not (Test-Path $listFile)) {
  $ids = New-Object System.Collections.Generic.List[string]
  $page = 1
  do {
    $r = Get-Json "$Base/items?type=recipe&page=$page&per_page=100"
    foreach ($it in $r.data.items) { $ids.Add([string]$it.templateIdString) }
    Write-Host ("Recipe list: page {0}, {1} of {2} recipes" -f $page, $ids.Count, $r.data.pagination.total)
    $page++
    Start-Sleep -Milliseconds 1500
  } while ($r.data.pagination.has_next -and ($Limit -eq 0 -or $ids.Count -lt $Limit))
  [IO.File]::WriteAllLines($listFile, $ids)
}
$ids = [IO.File]::ReadAllLines($listFile)
if ($Limit -gt 0) { $ids = $ids | Select-Object -First $Limit }

# 2. Each recipe's ingredients. Recipes already in the output file are skipped.
$done = @{}
if (Test-Path $Out) {
  foreach ($line in [IO.File]::ReadAllLines($Out)) { if ($line -match '"id":"(\d+)"') { $done[$Matches[1]] = $true } }
}
Write-Host ("{0} recipes, {1} already saved. Saving to {2}" -f $ids.Count, $done.Count, $Out)
$delay = [int](60000 / [Math]::Max(1, [Math]::Min(55, $PerMinute)))
$utf8 = New-Object System.Text.UTF8Encoding($false)
$n = 0; $saved = 0; $start = Get-Date
foreach ($id in $ids) {
  $n++
  if ($done.ContainsKey($id)) { continue }
  $t0 = Get-Date
  $r = Get-Json "$Base/recipes/$id/preview"
  $rec = [ordered]@{ id = $id }
  if ($r -and $r.data) {
    $p = $r.data.parsed_data
    $res = $p.crafting_output.result
    $prev = $p.crafting_output.preview
    $rec.name = [string]$r.data.display_name
    if ($res) { $rec.makes = [string]$res.display_name; $rec.makes_type = [string]$res.item_type; $rec.makes_sub = [string]$res.sub_type; $rec.makes_obj = [string]$res.object_name }
    elseif ($prev) { $rec.makes_type = [string]$prev.item_type; $rec.makes_sub = [string]$prev.sub_type }
    $rec.stations = @($p.crafting_stations | ForEach-Object { [string]$_.display_name })
    $rec.ing = @($p.ingredients | ForEach-Object {
      [ordered]@{ n = [string]$_.display_name; q = $_.quantity; t = [string]$_.item_type; o = [string]$_.object_name }
    })
  } else {
    $rec.missing = $true
  }
  [IO.File]::AppendAllText($Out, ($rec | ConvertTo-Json -Compress -Depth 6) + "`n", $utf8)
  $saved++
  if ($saved % 25 -eq 0) {
    $left = ($ids.Count - $n) * $delay / 60000
    Write-Host ("{0} / {1} recipes  (about {2:N0} minutes left)" -f $n, $ids.Count, $left)
  }
  $wait = $delay - ((Get-Date) - $t0).TotalMilliseconds
  if ($wait -gt 0) { Start-Sleep -Milliseconds ([int]$wait) }
}
Write-Host ("Done: {0} recipes in {1}. Upload or commit that file." -f $ids.Count, $Out) -ForegroundColor Green
