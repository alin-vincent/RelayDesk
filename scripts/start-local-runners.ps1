$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$server = Join-Path $root 'local/runtime/llama-server.exe'
$models = Join-Path $root 'local/models'
$sdServer = Join-Path $root 'local/sd-runtime/sd-server.exe'
$imageModel = Join-Path $root 'local/image-models/stable-diffusion-v1-5-Q4_0.gguf'
if (-not (Test-Path $server)) { throw 'Run scripts/setup-local.ps1 first.' }

$runners = @(
  @{ Port=1234; Alias='Qwen/Qwen2.5-1.5B-Instruct-GGUF'; Model=(Join-Path $models 'qwen2.5-1.5b-instruct-q4_k_m.gguf'); Gpu=99 },
  @{ Port=8000; Alias='bartowski/SmolLM2-1.7B-Instruct-GGUF'; Model=(Join-Path $models 'SmolLM2-1.7B-Instruct-Q4_K_M.gguf'); Gpu=0 },
  @{ Port=8080; Alias='Qwen/Qwen2.5-Coder-1.5B-Instruct-GGUF'; Model=(Join-Path $models 'qwen2.5-coder-1.5b-instruct-q4_k_m.gguf'); Gpu=0; Mmproj=$null },
  @{ Port=8090; Alias='runanywhere/SmolVLM-500M-Instruct-GGUF'; Model=(Join-Path $models 'SmolVLM-500M-Instruct-Q8_0.gguf'); Gpu=0; Mmproj=(Join-Path $models 'mmproj-SmolVLM-500M-Instruct-f16.gguf') },
  @{ Port=8091; Alias='Qwen/Qwen3-0.6B-GGUF'; Model=(Join-Path $models 'Qwen3-0.6B-Q8_0.gguf'); Gpu=0; Mmproj=$null },
  @{ Port=8092; Alias='nomic-ai/nomic-embed-text-v1.5-GGUF'; Model=(Join-Path $models 'nomic-embed-text-v1.5.Q4_K_M.gguf'); Gpu=0; Mmproj=$null; Extra=@('--embeddings') }
)
foreach ($runner in $runners) {
  $existing = Get-NetTCPConnection -LocalPort $runner.Port -State Listen -ErrorAction SilentlyContinue
  if ($existing) { Write-Output "Port $($runner.Port) is already online."; continue }
  $log = Join-Path $root "work/runner-$($runner.Port).log"
  $arguments = @('-m', $runner.Model, '--alias', $runner.Alias, '--host', '127.0.0.1', '--port', "$($runner.Port)", '-c', '2048', '-ngl', "$($runner.Gpu)", '--parallel', '1')
  if ($runner.Mmproj) { $arguments += @('--mmproj', $runner.Mmproj) }
  if ($runner.Extra) { $arguments += $runner.Extra }
  Start-Process -FilePath $server -ArgumentList $arguments -WindowStyle Hidden -RedirectStandardOutput $log -RedirectStandardError "$log.err"
  Write-Output "Started $($runner.Alias) on port $($runner.Port)."
}

if ((Test-Path $sdServer) -and (Test-Path $imageModel) -and -not (Get-NetTCPConnection -LocalPort 7861 -State Listen -ErrorAction SilentlyContinue)) {
  $sdLog = Join-Path $root 'work/runner-7861.log'
  Start-Process -FilePath $sdServer -ArgumentList @('--model', $imageModel, '--listen-ip', '127.0.0.1', '--listen-port', '7861', '--offload-to-cpu', '--max-vram', '2.5') -WindowStyle Hidden -RedirectStandardOutput $sdLog -RedirectStandardError "$sdLog.err"
  Write-Output 'Started Stable Diffusion image worker on port 7861.'
}
