const { app, BrowserWindow, ipcMain, safeStorage, screen, desktopCapturer, dialog, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { Orchestrator } = require('./orchestrator');
const execFileAsync = promisify(execFile);

let window;
let cursorWindow;
let cursorBounds = { x: 0, y: 0 };
let orchestrator;
let desktopArmed = false;
let agentCursor = { x: 760, y: 410 };
let cursorTimer;
const settingsPath = () => path.join(app.getPath('userData'), 'settings.json');

async function readSettings() {
  try {
    const value = JSON.parse(await fs.readFile(settingsPath(), 'utf8'));
    if (value.openaiKey && safeStorage.isEncryptionAvailable()) {
      value.openaiKey = safeStorage.decryptString(Buffer.from(value.openaiKey, 'base64'));
    }
    return value;
  } catch { return {}; }
}

async function writeSettings(value) {
  const stored = { ...value };
  if (stored.openaiKey && safeStorage.isEncryptionAvailable()) {
    stored.openaiKey = safeStorage.encryptString(stored.openaiKey).toString('base64');
  }
  await fs.mkdir(path.dirname(settingsPath()), { recursive: true });
  await fs.writeFile(settingsPath(), JSON.stringify(stored, null, 2));
}

function createWindow() {
  window = new BrowserWindow({
    width: 1480, height: 940, minWidth: 1100, minHeight: 720,
    backgroundColor: '#0c0d10', titleBarStyle: 'hiddenInset',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false }
  });
  window.loadFile(path.join(__dirname, 'index.html'));
  createCursorWindow();
  window.on('closed', () => {
    if (cursorWindow && !cursorWindow.isDestroyed()) cursorWindow.close();
    cursorWindow = undefined;
    window = undefined;
  });
}

function createCursorWindow() {
  const bounds = screen.getPrimaryDisplay().bounds;
  cursorBounds = { x: bounds.x, y: bounds.y };
  cursorWindow = new BrowserWindow({
    x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height,
    frame: false, transparent: true, backgroundColor: '#00000000',
    resizable: false, movable: false, focusable: false, skipTaskbar: true,
    hasShadow: false, show: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false }
  });
  cursorWindow.setAlwaysOnTop(true, 'screen-saver');
  cursorWindow.setIgnoreMouseEvents(true, { forward: true });
  cursorWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  cursorWindow.loadFile(path.join(__dirname, 'cursor.html'));
}

app.whenReady().then(() => {
  createWindow();
  const captureDesktop = async (targetHint = '') => {
    const display = screen.getPrimaryDisplay();
    const captureSize = { width: 960, height: Math.round(960 * display.size.height / display.size.width) };
    const wasVisible = window && !window.isDestroyed() && window.isVisible();
    const targetSettings = /settings|wi-?fi|wireless|accounts/i.test(targetHint);
    try {
      // Remove RelayDesk from the capture so the vision model sees the external app it was asked to inspect.
      if (wasVisible) window.minimize();
      if (targetSettings) {
        const activateSettings = "$shell = New-Object -ComObject WScript.Shell; if (-not $shell.AppActivate('Settings')) { throw 'Windows Settings window was not found.' }";
        try {
          await execFileAsync('powershell.exe', ['-NoProfile', '-Command', activateSettings], { windowsHide: true, timeout: 10000 });
        } catch (error) {
          throw new Error(`Could not bring Windows Settings to the foreground for capture. ${error.stderr || error.message}`);
        }
      }
      // Allow the requested external window to become the foreground before capturing.
      await new Promise(resolve => setTimeout(resolve, targetSettings ? 700 : 1200));
      const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: captureSize });
      const primarySource = sources.find(source => source.display_id && String(source.display_id) === String(display.id))
        || sources.sort((a, b) => (b.thumbnail.getSize().width * b.thumbnail.getSize().height) - (a.thumbnail.getSize().width * a.thumbnail.getSize().height))[0];
      return {
        image: primarySource?.thumbnail.toDataURL() || '', bounds: display.bounds, size: display.size, captureSize,
        sourceName: primarySource?.name || '', sourceDisplayId: primarySource?.display_id || ''
      };
    } finally {
      if (wasVisible && window && !window.isDestroyed()) window.restore();
    }
  };
  orchestrator = new Orchestrator((event) => window?.webContents.send('run:event', event), {
    openPath: async (target) => shell.openPath(target),
    openSystemSettings: (destination = '') => {
      if (/wi-?fi|wireless/i.test(destination)) return shell.openExternal('ms-settings:network-wifi');
      if (/accounts?/i.test(destination)) return shell.openExternal('ms-settings:yourinfo');
      return shell.openExternal('ms-settings:');
    },
    captureDesktop,
    setHotspotEnabled: async (enabled) => {
      const script = [
        "[Windows.Networking.Connectivity.NetworkInformation,Windows.Networking.Connectivity,ContentType=WindowsRuntime] > $null",
        "[Windows.Networking.NetworkOperators.NetworkOperatorTetheringManager,Windows.Networking.NetworkOperators,ContentType=WindowsRuntime] > $null",
        "$profile = [Windows.Networking.Connectivity.NetworkInformation]::GetInternetConnectionProfile()",
        "if ($null -eq $profile) { throw 'No active internet connection profile was found.' }",
        "$manager = [Windows.Networking.NetworkOperators.NetworkOperatorTetheringManager]::CreateFromConnectionProfile($profile)",
        enabled ? "$operation = $manager.StartTetheringAsync()" : "$operation = $manager.StopTetheringAsync()",
        "while ($operation.Status -eq 0) { Start-Sleep -Milliseconds 100 }",
        "if ($operation.Status -ne 1) { throw \"Mobile hotspot operation failed: $($operation.ErrorCode)\" }",
        "$result = $operation.GetResults()",
        "if ($result.Status -ne 0) { throw \"Windows returned hotspot status $($result.Status): $($result.AdditionalErrorMessage)\" }",
        "$manager.TetheringOperationalState.ToString()"
      ].join('; ');
      const { stdout } = await execFileAsync('powershell.exe', ['-NoProfile', '-Command', script], { windowsHide: true, timeout: 30000 });
      return { enabled, state: stdout.trim() };
    },
    setWifiEnabled: async (enabled) => {
      const command = "(Get-NetAdapter -Physical | Where-Object {$_.MediaType -eq 'Native 802.11'} | Select-Object -First 1 -ExpandProperty Name)";
      const { stdout } = await execFileAsync('powershell.exe', ['-NoProfile', '-Command', command], { windowsHide: true, timeout: 10000 });
      const adapter = stdout.trim();
      if (!adapter) throw new Error('No physical Wi-Fi adapter was detected.');
      try {
        await execFileAsync('netsh.exe', ['interface', 'set', 'interface', `name=${adapter}`, `admin=${enabled ? 'enabled' : 'disabled'}`], { windowsHide: true, timeout: 15000 });
      } catch (error) {
        const escapedAdapter = adapter.replace(/'/g, "''");
        const desiredState = enabled ? 'enabled' : 'disabled';
        const elevate = `$arguments = @('interface','set','interface','name="${escapedAdapter}"','admin=${desiredState}'); $process = Start-Process -FilePath 'netsh.exe' -ArgumentList $arguments -Verb RunAs -WindowStyle Hidden -Wait -PassThru; if ($process.ExitCode -ne 0) { exit $process.ExitCode }`;
        try {
          await execFileAsync('powershell.exe', ['-NoProfile', '-Command', elevate], { windowsHide: true, timeout: 120000 });
        } catch (elevatedError) {
          throw new Error(`Windows did not authorize the Wi-Fi change. Approve the UAC administrator prompt and retry if it was cancelled. ${elevatedError.stderr || elevatedError.message}`);
        }
      }
      return { adapter, enabled };
    }
  });
  ipcMain.handle('settings:get', readSettings);
  ipcMain.handle('settings:save', async (_, value) => { await writeSettings(value); return { ok: true }; });
  ipcMain.handle('run:start', async (_, payload) => orchestrator.start(payload, await readSettings()));
  ipcMain.handle('run:cancel', (_, id) => orchestrator.cancel(id));
  ipcMain.handle('connection:test', async (_, settings) => Orchestrator.testConnections(settings));
  ipcMain.handle('directory:choose', async () => {
    const result = await dialog.showOpenDialog(window, { title: 'Open a RelayDesk workspace', properties: ['openDirectory', 'createDirectory'] });
    if (result.canceled || !result.filePaths[0]) return { canceled: true };
    const settings = await readSettings();
    settings.workspaceDirectory = result.filePaths[0];
    await writeSettings(settings);
    return { canceled: false, path: result.filePaths[0] };
  });
  ipcMain.handle('desktop:snapshot', async () => {
    return captureDesktop();
  });
  ipcMain.handle('desktop:arm', (_, armed) => ({ armed: desktopArmed = Boolean(armed) }));
  ipcMain.handle('desktop:action', async (_, action) => {
    if (!desktopArmed) throw new Error('Desktop control is disarmed.');
    const x = Number(action?.x), y = Number(action?.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('Valid screen coordinates are required.');
    const bounds = screen.getPrimaryDisplay().bounds;
    if (x < bounds.x || y < bounds.y || x >= bounds.x + bounds.width || y >= bounds.y + bounds.height) throw new Error('Coordinates are outside the primary display.');
    if (!['move', 'click'].includes(action.type)) throw new Error('Unsupported desktop action.');
    agentCursor = { x: Math.round(x), y: Math.round(y) };
    return { ok: true, virtual: true, type: action.type, ...agentCursor };
  });
  cursorTimer = setInterval(() => {
    const state = { ...agentCursor, armed: desktopArmed, virtual: true };
    if (window && !window.isDestroyed()) window.webContents.send('desktop:cursor', state);
    if (cursorWindow && !cursorWindow.isDestroyed()) cursorWindow.webContents.send('desktop:cursor', {
      ...state, x: state.x - cursorBounds.x, y: state.y - cursorBounds.y
    });
  }, 100);
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { clearInterval(cursorTimer); if (process.platform !== 'darwin') app.quit(); });
