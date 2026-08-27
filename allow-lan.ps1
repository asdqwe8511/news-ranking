# 휴대폰·다른 PC에서 이 PC의 뉴스 사이트에 접속할 수 있게 한다.
# 관리자 권한이 필요하다. 하는 일은 아래 두 가지뿐이다.
#   1) 지금 연결된 Wi-Fi를 Public -> Private 으로 바꾼다 (집 네트워크의 정상 분류)
#   2) 5195 포트 인바운드 허용 규칙을 Private 프로필에 추가한다
# 되돌리려면 이 파일 맨 아래 주석의 명령을 실행하면 된다.

$PORT = 5195
$RULE = "뉴스실시간 $PORT"

if (-not ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()
    ).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  Write-Host "관리자 권한이 필요합니다." -ForegroundColor Red
  Write-Host "이 파일을 마우스 오른쪽 클릭 -> 'PowerShell에서 실행' 이 아니라,"
  Write-Host "시작 메뉴에서 PowerShell을 '관리자 권한으로 실행' 한 뒤 아래를 붙여넣으세요:"
  Write-Host "  powershell -ExecutionPolicy Bypass -File `"$PSCommandPath`"" -ForegroundColor Yellow
  pause
  exit 1
}

Write-Host "=== 실행 전 상태 ===" -ForegroundColor Cyan
Get-NetConnectionProfile | Select-Object Name, InterfaceAlias, NetworkCategory | Format-Table -AutoSize

# 1) 연결된 Wi-Fi를 Private 으로
$profiles = Get-NetConnectionProfile | Where-Object { $_.NetworkCategory -eq 'Public' }
foreach ($p in $profiles) {
  Set-NetConnectionProfile -InterfaceIndex $p.InterfaceIndex -NetworkCategory Private
  Write-Host "[변경] $($p.Name) : Public -> Private" -ForegroundColor Green
}
if (-not $profiles) { Write-Host "[건너뜀] 이미 Private 입니다." }

# 2) 방화벽 규칙 (있으면 다시 만들지 않는다)
$existing = Get-NetFirewallRule -DisplayName $RULE -ErrorAction SilentlyContinue
if ($existing) {
  Write-Host "[건너뜀] 방화벽 규칙 '$RULE' 이 이미 있습니다."
} else {
  New-NetFirewallRule -DisplayName $RULE -Direction Inbound -Protocol TCP `
    -LocalPort $PORT -Action Allow -Profile Private, Domain | Out-Null
  Write-Host "[추가] 방화벽 인바운드 허용 : TCP $PORT (Private)" -ForegroundColor Green
}

# 3) 결과 안내
Write-Host ""
Write-Host "=== 실행 후 상태 ===" -ForegroundColor Cyan
Get-NetConnectionProfile | Select-Object Name, InterfaceAlias, NetworkCategory | Format-Table -AutoSize

$ips = Get-NetIPAddress -AddressFamily IPv4 |
  Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' }
Write-Host "휴대폰 브라우저에서 아래 주소로 접속하세요 (같은 Wi-Fi):" -ForegroundColor Cyan
foreach ($ip in $ips) { Write-Host "  http://$($ip.IPAddress):$PORT" -ForegroundColor Yellow }
Write-Host ""
Write-Host "접속이 여전히 안 되면 공유기의 '단말 간 차단(AP isolation)' 설정이거나,"
Write-Host "휴대폰이 다른 Wi-Fi/모바일데이터에 붙어 있는 경우입니다."
pause

# ── 되돌리기 ──
# Remove-NetFirewallRule -DisplayName "뉴스실시간 5195"
# Set-NetConnectionProfile -InterfaceAlias "Wi-Fi" -NetworkCategory Public
