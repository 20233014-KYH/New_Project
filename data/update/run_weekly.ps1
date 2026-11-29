# 매주 한 번 돌리는 것: main을 최신으로 받고 → 분야별 상위 10개 유지(넣고 빼기) → 바뀐 게 있으면 PR
# 재기·판정은 Claude Code가 있어야 해서 이 컴퓨터에서만 돌아요(GitHub에서는 못 돌림).
# 손으로 돌리기:  powershell -ExecutionPolicy Bypass -File data\update\run_weekly.ps1
# 매주 자동으로 돌리기(작업 스케줄러에 등록)는 data/update/새도구-넣기.md의 '매주 자동' 참고
$ErrorActionPreference = "Continue"
$root = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
Set-Location $root
$env:PYTHONIOENCODING = "utf-8"
$log = Join-Path $env:USERPROFILE "inventory-sandbox\weekly_$(Get-Date -Format yyyy-MM-dd-HHmm).log"
New-Item -ItemType Directory -Force (Split-Path $log) | Out-Null
function Say($m) { $m | Tee-Object -FilePath $log -Append }

# 1) 사람이 하던 작업을 덮지 않게: 바뀐 파일이 있거나, 자동 작업이 쓰는 폴더에 커밋 안 된 파일이 있으면 건너뜀
$generated = @("data/archive", "judgment/new-tools", "judgment/review", "data/update", "web/app/src/data", "server/sample-data", "data/features.json")
if (git status --porcelain --untracked-files=no) { Say "작업 중인 변경이 있어 이번 주는 건너뜀"; exit 0 }
if (git status --porcelain --untracked-files=all -- $generated) { Say "자동 작업 폴더에 커밋 안 된 파일이 있어 이번 주는 건너뜀"; exit 0 }

# 2) 지난주 자동 PR이 아직 안 합쳐졌으면 같은 도구를 또 재고 판정하게 되므로 건너뜀
$open = gh pr list --state open --search "head:auto-top-" --json number --jq "length" 2>$null
if ($open -and [int]$open -gt 0) { Say "아직 안 합친 자동 PR이 있어 이번 주는 건너뜀(먼저 합쳐 주세요)"; exit 0 }

$start = git rev-parse --abbrev-ref HEAD
git checkout main 2>&1 | Out-File $log -Append
if ($LASTEXITCODE -ne 0) { Say "main으로 못 바꿔서 멈춤"; exit 1 }
git pull --ff-only 2>&1 | Out-File $log -Append
if ($LASTEXITCODE -ne 0) { Say "main을 못 받아서 멈춤"; git checkout $start 2>&1 | Out-Null; exit 1 }
try {
    python data/update/auto_top.py --apply --pr 2>&1 | Tee-Object -FilePath $log -Append
} finally {
    # 3) PR에 담고 남은 것(바꿀 게 없던 주의 보고서, 중간에 멈춘 기록 등)은 main에 남기지 않음.
    #    1)에서 이 폴더들에 사람 파일이 없음을 확인했으므로 자동 작업이 만든 것만 지워짐
    git checkout -- . 2>&1 | Out-Null
    git clean -fdq -- $generated 2>&1 | Out-Null
    git checkout $start 2>&1 | Out-File $log -Append
}
