# 매주 한 번 돌리는 것: main을 최신으로 받고 → 분야별 상위 10개 유지(넣고 빼기) → 바뀐 게 있으면 PR
# 재기·판정은 Claude Code가 있어야 해서 이 컴퓨터에서만 돌아요(GitHub에서는 못 돌림).
# 손으로 돌리기:  powershell -ExecutionPolicy Bypass -File data\update\run_weekly.ps1
# 매주 자동으로 돌리기(작업 스케줄러에 등록)는 data/update/새도구-넣기.md의 '매주 자동' 참고
$ErrorActionPreference = "Continue"
$root = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
Set-Location $root
$env:PYTHONIOENCODING = "utf-8"
$log = Join-Path $env:USERPROFILE "inventory-sandbox\weekly_$(Get-Date -Format yyyy-MM-dd).log"
New-Item -ItemType Directory -Force (Split-Path $log) | Out-Null

# 손대던 변경이 있으면 건드리지 않고 멈춤(자동 작업이 사람의 작업을 덮지 않게)
if (git status --porcelain --untracked-files=no) { "작업 중인 변경이 있어 이번 주는 건너뜀" | Tee-Object -FilePath $log; exit 0 }
$start = git rev-parse --abbrev-ref HEAD
git checkout main 2>&1 | Out-File $log -Append
git pull 2>&1 | Out-File $log -Append
try {
    python data/update/auto_top.py --apply --pr 2>&1 | Tee-Object -FilePath $log -Append
} finally {
    # PR에 담고 남은 변경(바꿀 게 없던 주의 보고서 등)은 main에 남기지 않음. 처음에 변경이 없을 때만 여기까지 옴
    git checkout -- . 2>&1 | Out-Null
    git checkout $start 2>&1 | Out-File $log -Append
}
