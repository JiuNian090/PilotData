param(
  [string]$Url = "",
  [string]$WorkDir = ""
)
# 从云端多维表格拉取全部数据表的记录，落成 raw 分页文件
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path   # <repo>\tools
$proj = Split-Path -Parent $root                          # <repo>
. (Join-Path $root "local-config.ps1")
$Url = Resolve-CloudUrl -RepoRoot $proj -Given $Url
if ([string]::IsNullOrWhiteSpace($WorkDir)) { $WorkDir = Join-Path $proj "data\work" }
$exe = Join-Path $env:LOCALAPPDATA "dbsheet-cli\dbsheet-cli.exe"
if (-not (Test-Path -LiteralPath $exe)) {
  $exe = "C:\Users\Jiunian\AppData\Local\dbsheet-cli\dbsheet-cli.exe"
}
if (-not (Test-Path -LiteralPath $exe)) { throw "找不到 dbsheet-cli.exe" }

$cloudDir = Join-Path $WorkDir "cloud"
if (Test-Path -LiteralPath $cloudDir) { Remove-Item -LiteralPath $cloudDir -Recurse -Force }
New-Item -ItemType Directory -Force -Path $cloudDir | Out-Null

function Invoke-Cli {
  param([string]$Service, [string]$Action, [hashtable]$Params, [string]$OutFile)
  $json = ($Params | ConvertTo-Json -Compress -Depth 8)
  $args = @($Service, $Action, '--args', $json, '--output', 'json', '--timeout', '60000')
  $p = Start-Process -FilePath $exe -ArgumentList $args -RedirectStandardOutput $OutFile -RedirectStandardError ($OutFile + ".err") -NoNewWindow -Wait -PassThru
  if ($p.ExitCode -ne 0) { throw "CLI 失败($($p.ExitCode)): $Service $Action -> $OutFile" }
  return (Get-Content -LiteralPath $OutFile -Raw -Encoding UTF8 | ConvertFrom-Json)
}

Write-Host "获取表结构..."
$schemaFile = Join-Path $WorkDir "schema.json"
$schema = Invoke-Cli -Service "dbsheet" -Action "get-schema" -Params @{ url = $Url } -OutFile $schemaFile
$sheets = $schema.data.detail.sheets
Write-Host ("共 {0} 张数据表" -f $sheets.Count)

$total = 0
$i = 0
foreach ($s in $sheets) {
  $i++
  $id = $s.id
  $name = $s.name
  $offset = ""
  $page = 0
  $count = 0
  do {
    $params = @{ url = $Url; sheet_id = [int]$id }
    if ($offset) { $params.offset = $offset }
    $outFile = Join-Path $cloudDir ("{0}_{1}.json" -f $id, $page)
    $resp = Invoke-Cli -Service "dbsheet" -Action "list-records" -Params $params -OutFile $outFile
    $detail = $resp.data.detail
    $n = @($detail.records).Count
    $count += $n
    $offset = $detail.offset
    $page++
  } while ($offset -and $page -lt 30)
  $total += $count
  Write-Host ("[{0}/{1}] {2} -> {3} 条" -f $i, $sheets.Count, $name, $count)
}

Write-Host ("完成，共 {0} 条记录，分页文件在 {1}" -f $total, $cloudDir)
