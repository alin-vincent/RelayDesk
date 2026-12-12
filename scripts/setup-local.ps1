$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$runtime = Join-Path $root 'local/runtime'
$models = Join-Path $root 'local/models'
$downloads = Join-Path $root 'work/downloads'
$sdRuntime = Join-Path $root 'local/sd-runtime'
$imageModels = Join-Path $root 'local/image-models'
New-Item -ItemType Directory -Force -Path $runtime,$models,$downloads,$sdRuntime,$imageModels | Out-Null

$llamaZip = Join-Path $downloads 'llama-b13171-vulkan.zip'
node (Join-Path $PSScriptRoot 'download-file.mjs') 'https://github.com/ggml-org/llama.cpp/releases/download/b13171/llama-b13171-bin-win-vulkan-x64.zip' $llamaZip
if ($LASTEXITCODE -ne 0) { throw 'llama.cpp runtime download failed.' }
if (-not (Test-Path (Join-Path $runtime 'llama-server.exe'))) {
  Expand-Archive -LiteralPath $llamaZip -DestinationPath $runtime -Force
}

$sdZip = Join-Path $downloads 'sd-master-d813f43-vulkan.zip'
node (Join-Path $PSScriptRoot 'download-file.mjs') 'https://github.com/leejet/stable-diffusion.cpp/releases/download/master-1231-d813f43/sd-master-d813f43-bin-win-vulkan-x64.zip' $sdZip
if ($LASTEXITCODE -ne 0) { throw 'stable-diffusion.cpp runtime download failed.' }
if (-not (Test-Path (Join-Path $sdRuntime 'sd-server.exe'))) {
  Expand-Archive -LiteralPath $sdZip -DestinationPath $sdRuntime -Force
}

$modelFiles = @(
  @('https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_k_m.gguf?download=true', (Join-Path $models 'qwen2.5-1.5b-instruct-q4_k_m.gguf')),
  @('https://huggingface.co/bartowski/SmolLM2-1.7B-Instruct-GGUF/resolve/main/SmolLM2-1.7B-Instruct-Q4_K_M.gguf?download=true', (Join-Path $models 'SmolLM2-1.7B-Instruct-Q4_K_M.gguf')),
  @('https://huggingface.co/Qwen/Qwen2.5-Coder-1.5B-Instruct-GGUF/resolve/main/qwen2.5-coder-1.5b-instruct-q4_k_m.gguf?download=true', (Join-Path $models 'qwen2.5-coder-1.5b-instruct-q4_k_m.gguf')),
  @('https://huggingface.co/runanywhere/SmolVLM-500M-Instruct-GGUF/resolve/main/SmolVLM-500M-Instruct-Q8_0.gguf?download=true', (Join-Path $models 'SmolVLM-500M-Instruct-Q8_0.gguf')),
  @('https://huggingface.co/runanywhere/SmolVLM-500M-Instruct-GGUF/resolve/main/mmproj-SmolVLM-500M-Instruct-f16.gguf?download=true', (Join-Path $models 'mmproj-SmolVLM-500M-Instruct-f16.gguf')),
  @('https://huggingface.co/Qwen/Qwen3-0.6B-GGUF/resolve/main/Qwen3-0.6B-Q8_0.gguf?download=true', (Join-Path $models 'Qwen3-0.6B-Q8_0.gguf')),
  @('https://huggingface.co/nomic-ai/nomic-embed-text-v1.5-GGUF/resolve/main/nomic-embed-text-v1.5.Q4_K_M.gguf?download=true', (Join-Path $models 'nomic-embed-text-v1.5.Q4_K_M.gguf')),
  @('https://huggingface.co/gpustack/stable-diffusion-v1-5-GGUF/resolve/main/stable-diffusion-v1-5-Q4_0.gguf?download=true', (Join-Path $imageModels 'stable-diffusion-v1-5-Q4_0.gguf'))
)
foreach ($item in $modelFiles) {
  node (Join-Path $PSScriptRoot 'download-file.mjs') $item[0] $item[1]
  if ($LASTEXITCODE -ne 0) { throw "Model download failed: $($item[1])" }
}
Write-Output 'Local runtime and models are ready.'
