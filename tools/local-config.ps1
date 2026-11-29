# 本地配置读取（被 更新台账.ps1 / pull-cloud.ps1 dot-source）
#
# 云端表链接属于「拿到就能看数据」的凭据，不写进仓库：
#   真实值放 data\local.json（.gitignore 忽略，不进 Git、不上 GitHub）
#   仓库里只保留 data\local.example.json 作为格式示例
#
# data\local.json 示例：
#   { "cloudUrl": "https://www.kdocs.cn/l/xxxxxxxx" }

function Get-LocalConfig {
  param([string]$RepoRoot)
  $cfg = Join-Path $RepoRoot "data\local.json"
  if (-not (Test-Path -LiteralPath $cfg)) { return $null }
  try {
    return (Get-Content -LiteralPath $cfg -Raw -Encoding UTF8 | ConvertFrom-Json)
  } catch {
    throw "data\local.json 不是合法 JSON：$($_.Exception.Message)"
  }
}

function Resolve-CloudUrl {
  param([string]$RepoRoot, [string]$Given)
  if (-not [string]::IsNullOrWhiteSpace($Given)) { return $Given.Trim() }

  $c = Get-LocalConfig -RepoRoot $RepoRoot
  if ($c -and -not [string]::IsNullOrWhiteSpace($c.cloudUrl)) { return ([string]$c.cloudUrl).Trim() }

  throw @"
没有云端表链接。二选一：
  1) 新建 data\local.json，内容 {"cloudUrl":"https://www.kdocs.cn/l/你的表ID"}（格式见 data\local.example.json）
  2) 运行时指定：.\tools\更新台账.ps1 -Url "https://..."
"@
}
