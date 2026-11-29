param(
  [string]$Url = "https://www.kdocs.cn/l/PLACEHOLDER",
  [string]$Xlsx = "",
  [switch]$Local
)
# 飞行员资质台账 一键更新
#
#   .\更新台账.ps1                      从云端多维表格拉取（默认）
#   .\更新台账.ps1 -Url "https://..."   指定别的云端表
#   .\更新台账.ps1 -Local -Xlsx "D:\导出.xlsx"   离线模式，用本地导出的 xlsx

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$work = Join-Path $root "_work"

if (-not $Local) {
  Write-Host "1/3 从云端拉取 $Url"
  & (Join-Path $root "tools\pull-cloud.ps1") -Url $Url -WorkDir $work
  Write-Host "2/3 合并记录"
  node (Join-Path $root "tools\build-dump.js")
} else {
  if ([string]::IsNullOrWhiteSpace($Xlsx)) { $Xlsx = Join-Path $root "深圳飞行分部.xlsx" }
  if (-not (Test-Path -LiteralPath $Xlsx)) { throw "找不到数据文件：$Xlsx" }
  Write-Host "1/3 解包 $Xlsx"
  if (Test-Path -LiteralPath $work) { Remove-Item -LiteralPath $work -Recurse -Force }
  New-Item -ItemType Directory -Force -Path $work | Out-Null
  Copy-Item -LiteralPath $Xlsx -Destination (Join-Path $work "book.zip") -Force
  Expand-Archive -Path (Join-Path $work "book.zip") -DestinationPath (Join-Path $work "unz") -Force
  Write-Host "2/3 解析表格结构"
  node (Join-Path $root "tools\parse.js")
}

Write-Host "3/3 计算阶段、缺口与预警"
node (Join-Path $root "tools\gen.js")

Write-Host ""
Write-Host "完成。打开 index.html 查看台账。" -ForegroundColor Green
