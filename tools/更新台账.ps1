param(
  [string]$Url = "",
  [string]$Xlsx = "",
  [switch]$Local
)
# 飞行员资质台账 一键更新
#
#   .\更新台账.ps1                              从云端多维表格拉取（默认）
#   .\更新台账.ps1 -Url "https://..."           指定别的云端表
#   .\更新台账.ps1 -Local -Xlsx "D:\导出.xlsx"  离线模式，用本地导出的 xlsx
#
# 云端表链接存在 data\local.json 的 cloudUrl 字段里（该文件被忽略，不进 Git）；
# 也可以用 -Url 临时指定。格式见 data\local.example.json。
#
# 目录约定（本文件在 tools\ 下，仓库根 = 上一级）：
#   输入/中间产物  data\raw\  data\work\
#   前端读取的成品  data\build\data.js
# 这三处都在 .gitignore 里，不会进 Git。

$ErrorActionPreference = "Stop"
$tools = Split-Path -Parent $MyInvocation.MyCommand.Path   # <repo>\tools
$root  = Split-Path -Parent $tools                          # <repo>
$work  = Join-Path $root "data\work"
$build = Join-Path $root "data\build"
$raw   = Join-Path $root "data\raw"

New-Item -ItemType Directory -Force -Path $work, $build, $raw | Out-Null

if (-not $Local) {
  . (Join-Path $tools "local-config.ps1")
  $Url = Resolve-CloudUrl -RepoRoot $root -Given $Url
  Write-Host "1/3 从云端拉取 $Url"
  & (Join-Path $tools "pull-cloud.ps1") -Url $Url -WorkDir $work
  Write-Host "2/3 合并记录"
  node (Join-Path $tools "build-dump.js")
} else {
  if ([string]::IsNullOrWhiteSpace($Xlsx)) { $Xlsx = Join-Path $raw "资质总表.xlsx" }
  if (-not (Test-Path -LiteralPath $Xlsx)) { throw "找不到数据文件：$Xlsx" }
  Write-Host "1/3 解包 $Xlsx"
  if (Test-Path -LiteralPath $work) { Remove-Item -LiteralPath $work -Recurse -Force }
  New-Item -ItemType Directory -Force -Path $work | Out-Null
  Copy-Item -LiteralPath $Xlsx -Destination (Join-Path $work "book.zip") -Force
  Expand-Archive -Path (Join-Path $work "book.zip") -DestinationPath (Join-Path $work "unz") -Force
  Write-Host "2/3 解析表格结构"
  node (Join-Path $tools "parse.js")
}

Write-Host "3/3 计算阶段、缺口与预警"
node (Join-Path $tools "gen.js")

Write-Host ""
Write-Host "完成。打开 web\index.html 查看台账。" -ForegroundColor Green
