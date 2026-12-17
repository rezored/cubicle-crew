// „Агент до прозореца си“ (Windows): за всяка основна сесия на Claude Code с намерен прозорец (терминал, IDE) –
// прозрачен прозорец с човечето и бюрото в долния десен ъгъл на този прозорец (над съдържанието му).
// Не пречи на нищо: кликовете минават през него, не взима фокус, няма бутон в лентата, избледнява под мишката.
// Прозорецът на сесията се намира както при „Към терминала“ (focus.js): pid -> родителите до първия процес с прозорец;
// ако процесът има няколко прозореца – този, чието заглавие съдържа името на проекта. Позицията се чете от едно
// постоянно скрито PowerShell 5 пъти в секунда (рестартира се при нови сесии и на всеки 60 s – затворени/нови прозорци).
// Нищо не се чете от съдържанието на прозорците – само правоъгълник, минимизиран, на друг работен плот, отпред ли е.
import { BrowserWindow, screen } from 'electron';
import { spawn } from 'node:child_process';
import path from 'node:path';

const SCENE = { w: 40, h: 40 }, K = 3;           // public/buddy.js: BW × BH, по 3 DIP на пиксел (малък прозорец – по 2)
const W = SCENE.w * K, H = SCENE.h * K;
const EDGE = { l: 16, r: 28, t: 48, b: 40 };     // от ръбовете на прозореца: скролбар вдясно, заглавна лента/табове горе, лента за състояние долу
const CORNERS = ['tl', 'tr', 'bl', 'br'];
const RESTART_MS = 60000;
const FADE = 0.18;                                // мишката отгоре -> толкова прозрачно (вижда се какво има отдолу)

const PS = `
$ErrorActionPreference = 'SilentlyContinue'
Add-Type @"
using System; using System.Runtime.InteropServices; using System.Text; using System.Collections.Generic;
public class CcB {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  public struct RECT { public int L, T, R, B; }
  public struct POINT { public int X, Y; public POINT(int x, int y) { X = x; Y = y; } }
  [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(POINT p);
  [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr h, uint f);
  [DllImport("user32.dll")] public static extern IntPtr SetProcessDpiAwarenessContext(IntPtr v);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc f, IntPtr l);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr h, uint c);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int a, out RECT r, int s);
  [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int s);
  public static string Title(IntPtr h) { var s = new StringBuilder(512); GetWindowText(h, s, 512); return s.ToString(); }
  public static List<IntPtr> Wins(uint pid) {
    var o = new List<IntPtr>();
    EnumWindows((h, l) => { uint p; GetWindowThreadProcessId(h, out p); if (p == pid && IsWindowVisible(h) && GetWindow(h, 4) == IntPtr.Zero && Title(h).Length > 0) o.Add(h); return true; }, IntPtr.Zero);
    return o;
  }
  // видими ъгли (1 tl, 2 tr, 4 bl, 8 br): прозорецът отгоре в точка навътре от ъгъла е той (кликопрозрачните ни човечета не се броят)
  static bool Top(IntPtr h, int x, int y) { return GetAncestor(WindowFromPoint(new POINT(x, y)), 2) == h; }
  public static string Info(IntPtr h, IntPtr fg) {
    RECT r; DwmGetWindowAttribute(h, 9, out r, 16); int c = 0; DwmGetWindowAttribute(h, 14, out c, 4);
    int ix = 90, iy = 110, v = (Top(h, r.L + ix, r.T + iy) ? 1 : 0) | (Top(h, r.R - ix, r.T + iy) ? 2 : 0) | (Top(h, r.L + ix, r.B - iy) ? 4 : 0) | (Top(h, r.R - ix, r.B - iy) ? 8 : 0);
    return r.L + "," + r.T + "," + (r.R - r.L) + "," + (r.B - r.T) + "," + (IsIconic(h) ? 1 : 0) + "," + (IsZoomed(h) ? 1 : 0) + "," + (c != 0 ? 1 : 0) + "," + (h == fg ? 1 : 0) + "," + h.ToInt64() + "," + v;
  }
}
"@
[CcB]::SetProcessDpiAwarenessContext([IntPtr](-4)) | Out-Null
$req = [Console]::In.ReadLine() | ConvertFrom-Json
$par = @{}; Get-CimInstance Win32_Process | ForEach-Object { $par[[int]$_.ProcessId] = [int]$_.ParentProcessId }
$map = @{}
foreach ($s in $req) {
  $p = [int]$s.pid; $h = [IntPtr]::Zero
  for ($i = 0; $i -lt 12 -and $p -gt 0 -and $h -eq [IntPtr]::Zero; $i++) {
    $ws = [CcB]::Wins([uint32]$p)
    if ($ws.Count -gt 0) {
      $h = $ws[0]
      if ($s.label) { $pat = '*' + [WildcardPattern]::Escape([string]$s.label) + '*'; foreach ($w in $ws) { if ([CcB]::Title($w) -like $pat) { $h = $w; break } } }
    } else { $p = $par[$p] }
  }
  if ($h -ne [IntPtr]::Zero) { $map[[string]$s.id] = $h }
}
while ($true) {
  $fg = [CcB]::GetForegroundWindow()
  $o = foreach ($k in $map.Keys) { $h = $map[$k]; if ([CcB]::IsWindow($h)) { '"' + $k + '":"' + [CcB]::Info($h, $fg) + '"' } }
  [Console]::Out.WriteLine('{"fg":' + $fg.ToInt64() + ',"w":{' + ($o -join ',') + '}}')
  [Console]::Out.Flush()
  Start-Sleep -Milliseconds 200
}
`;

export class Buddies {
  /** port – на сървъра; pids() – Map сесия -> pid (server.js); log – дневникът; own() – нашите прозорци (да не броим фокуса в тях). */
  constructor({ port, pids, log, preload }) {
    this.port = port; this.pids = pids; this.log = log; this.preload = preload;
    this.on = false; this.list = []; this.wins = new Map(); this.ps = null; this.psKey = ''; this.psAt = 0; this.pos = { fg: 0, w: {} };
    this.lastFg = 0; this.timer = null; this.lang = 'en';
    this.size = 1; this.corner = 'br';
  }

  /** Настройки → Изглед: размер (1 = 120 DIP, 0.5–2) и ъгъл в прозореца на сесията. */
  setLook(size, corner) {
    this.size = Math.min(2, Math.max(0.5, Number(size) || 1));
    this.corner = CORNERS.includes(corner) ? corner : 'br';
    for (const b of this.wins.values()) b.x = null; // наново на следващия tick
  }

  setEnabled(on, lang) {
    this.lang = lang || this.lang;
    if (on === this.on) return;
    this.on = on;
    if (on) { this.timer = setInterval(() => this.tick(), 200); this.sync(); }
    else { clearInterval(this.timer); this.timer = null; this.stopPs(); for (const id of [...this.wins.keys()]) this.drop(id); }
  }

  /** От офиса (IPC 'buddies'): [{id, label, state, look, subs}] – основните сесии. */
  update(list) {
    this.list = Array.isArray(list) ? list.slice(0, 12) : [];
    for (const d of this.list) this.wins.get(d.id)?.win.webContents.send('buddy', d);
    if (this.on) this.sync();
  }

  /** Кои сесии имат pid -> PowerShell за тях (рестарт при промяна или на RESTART_MS). */
  sync() {
    const pids = this.pids();
    const want = this.list.filter((d) => pids.has(d.id)).map((d) => ({ id: d.id, pid: pids.get(d.id), label: String(d.label || '').slice(0, 60) }));
    const key = JSON.stringify(want);
    if (key === this.psKey && this.ps && Date.now() - this.psAt < RESTART_MS) return;
    this.stopPs();
    this.psKey = key;
    for (const id of [...this.wins.keys()]) if (!want.some((w) => w.id === id)) this.drop(id);
    if (!want.length) return;
    this.psAt = Date.now();
    const ps = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', PS], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    this.ps = ps;
    let buf = '';
    ps.stdout.on('data', (c) => {
      buf += c;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!line.startsWith('{')) continue;
        try { this.pos = JSON.parse(line); } catch { /* */ }
      }
    });
    ps.on('exit', () => { if (this.ps === ps) { this.ps = null; this.psKey = ''; } });
    ps.on('error', (e) => this.log('buddy ps', e.message));
    ps.stdin.write(JSON.stringify(want) + '\n');
  }

  stopPs() { if (this.ps) { try { this.ps.kill(); } catch { /* */ } this.ps = null; } this.pos = { fg: 0, w: {} }; }

  drop(id) { const b = this.wins.get(id); if (b && !b.win.isDestroyed()) b.win.destroy(); this.wins.delete(id); }

  make(id) {
    const win = new BrowserWindow({
      width: W, height: H, frame: false, transparent: true, backgroundColor: '#00000000', resizable: false, movable: false,
      focusable: false, skipTaskbar: true, show: false, hasShadow: false, maximizable: false, minimizable: false, fullscreenable: false, title: 'Cubicle Crew',
      webPreferences: { preload: this.preload, contextIsolation: true, nodeIntegration: false, backgroundThrottling: true },
    });
    win.setIgnoreMouseEvents(true); // всички кликове – към прозореца отдолу
    win.loadURL(`http://localhost:${this.port}/buddy.html?lang=${this.lang}`);
    win.webContents.on('did-finish-load', () => { const d = this.list.find((x) => x.id === id); if (d) win.webContents.send('buddy', d); });
    const b = { win, shown: false, x: null, y: null, w: W, alpha: 1 };
    this.wins.set(id, b);
    return b;
  }

  tick() {
    if (!this.on) return;
    if (this.ps && Date.now() - this.psAt > RESTART_MS) this.sync();
    const fg = Number(this.pos.fg) || 0, cur = screen.getCursorScreenPoint();
    const slot = new Map(); // прозорец -> колко човечета вече са на него (едно до друго наляво)
    for (const d of this.list) {
      const raw = this.pos.w?.[d.id];
      let b = this.wins.get(d.id);
      const p = raw ? raw.split(',').map(Number) : null;
      // няма го / минимизиран / на друг работен плот / ъгълът му е закрит от друг прозорец -> скрит
      const bit = { tl: 1, tr: 2, bl: 4, br: 8 }[this.corner];
      if (!p || p.length < 10 || p[4] || p[6] || p[2] < 120 || p[3] < 60 || !(p[9] & bit)) { if (b?.shown) { b.win.hide(); b.shown = false; } continue; }
      if (!b) b = this.make(d.id);
      const r = screen.screenToDipRect(null, { x: p[0], y: p[1], width: p[2], height: p[3] });
      const n = slot.get(p[8]) || 0; slot.set(p[8], n + 1);
      // вътре в прозореца, долу вдясно (над скролбара и лентата за състояние); в малък прозорец – по-малко
      // размерът от настройките; в малък прозорец – колкото се побира (до 1/3 широчина, 1/2.5 височина)
      const w = Math.round(Math.max(SCENE.w, Math.min(W * this.size, r.width / 3, r.height / 2.5))), h = w;
      const right = this.corner[1] === 'r', bottom = this.corner[0] === 'b', step = n * (w + 6);
      const x = Math.round(right ? Math.max(r.x + 8, r.x + r.width - w - EDGE.r - step) : Math.min(r.x + r.width - w - 8, r.x + EDGE.l + step));
      const y = Math.round(bottom ? r.y + r.height - h - EDGE.b : r.y + EDGE.t);
      if (x !== b.x || y !== b.y || w !== b.w) { b.win.setBounds({ x, y, width: w, height: h }); b.x = x; b.y = y; b.w = w; }
      // под мишката -> избледнява (кликовете и без това минават)
      const over = cur.x >= x - 6 && cur.x < x + w + 6 && cur.y >= y - 6 && cur.y < y + h + 6;
      const a = over ? FADE : 1;
      if (a !== b.alpha) { b.win.setOpacity(a); b.alpha = a; }
      if (!b.shown) { b.win.showInactive(); b.shown = true; b.win.moveTop(); }
      // прозорецът на сесията е отпред -> човечето над него (не е „винаги отгоре“: другите прозорци го покриват нормално)
      if (p[7]) b.win.moveTop();
    }
    for (const [id, b] of this.wins) if (!this.list.some((d) => d.id === id) && b.shown) { b.win.hide(); b.shown = false; }
    this.lastFg = fg;
  }

  close() { this.setEnabled(false); }
}

export const buddyPreload = (dir) => path.join(dir, 'preload.cjs');
