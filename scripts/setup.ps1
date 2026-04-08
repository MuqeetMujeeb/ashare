# Ashare Development Setup (PowerShell)
# Run from the project root: .\scripts\setup.ps1

$ErrorActionPreference = "Stop"

Write-Host "`n🎬 Ashare Development Environment Setup" -ForegroundColor Cyan
Write-Host "========================================`n" -ForegroundColor Cyan

# --- Check prerequisites ---
function Check-Command($cmd, $name) {
    if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
        Write-Host "❌ $name is not installed. Please install it first." -ForegroundColor Red
        exit 1
    }
    Write-Host "✅ $name found" -ForegroundColor Green
}

Check-Command "node" "Node.js"
Check-Command "pnpm" "pnpm"
Check-Command "docker" "Docker"

# --- Check Node.js version ---
$nodeVersion = (node -v) -replace 'v', ''
$major = [int]($nodeVersion -split '\.')[0]
if ($major -lt 20) {
    Write-Host "❌ Node.js >= 20 required (found: $nodeVersion)" -ForegroundColor Red
    exit 1
}
Write-Host "✅ Node.js v$nodeVersion" -ForegroundColor Green

# --- Install dependencies ---
Write-Host "`n📦 Installing dependencies..." -ForegroundColor Yellow
pnpm install

# --- Build shared packages ---
Write-Host "`n🔨 Building shared packages..." -ForegroundColor Yellow
pnpm --filter @ashare/types build
pnpm --filter @ashare/constants build
pnpm --filter @ashare/utils build
pnpm --filter @ashare/api-client build

# --- Copy env files ---
Write-Host "`n📋 Setting up environment files..." -ForegroundColor Yellow

$envFiles = @(
    @{ src = "apps/backend/.env.example"; dest = "apps/backend/.env" },
    @{ src = "apps/admin/.env.example"; dest = "apps/admin/.env" }
)

foreach ($envFile in $envFiles) {
    if (-not (Test-Path $envFile.dest)) {
        Copy-Item $envFile.src $envFile.dest
        Write-Host "  Created $($envFile.dest)" -ForegroundColor Gray
    } else {
        Write-Host "  Skipped $($envFile.dest) [already exists]" -ForegroundColor Gray
    }
}

# --- Start infrastructure ---
Write-Host "`n🐳 Starting infrastructure services..." -ForegroundColor Yellow
docker compose up -d postgres redis minio minio-init mailhog

# --- Wait for services ---
Write-Host "`n⏳ Waiting for services to be ready..." -ForegroundColor Yellow
Start-Sleep -Seconds 8

# --- Run migrations ---
Write-Host "`n🗄️  Running database migrations..." -ForegroundColor Yellow
pnpm --filter @ashare/backend db:migrate

# --- Seed database ---
Write-Host "`n🌱 Seeding database..." -ForegroundColor Yellow
pnpm --filter @ashare/backend db:seed

Write-Host "`n✅ Setup complete! Start development with:" -ForegroundColor Green
Write-Host ""
Write-Host "  Backend:  pnpm --filter @ashare/backend dev" -ForegroundColor White
Write-Host "  Admin:    pnpm --filter @ashare/admin dev" -ForegroundColor White
Write-Host "  All:      pnpm dev" -ForegroundColor White
Write-Host ""
Write-Host "  Infrastructure:" -ForegroundColor Gray
Write-Host "    PostgreSQL:  localhost:5432" -ForegroundColor Gray
Write-Host "    Redis:       localhost:6379" -ForegroundColor Gray
Write-Host "    MinIO:       localhost:9000 (console: :9001)" -ForegroundColor Gray
Write-Host "    MailHog:     localhost:8025" -ForegroundColor Gray
Write-Host ""
