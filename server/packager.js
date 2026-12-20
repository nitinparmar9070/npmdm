import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataRoot = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(__dirname, '..', 'data');
const pkgDir = path.join(dataRoot, 'packages');
if (!fs.existsSync(pkgDir)) fs.mkdirSync(pkgDir, { recursive: true });

const WIN_CSC_PATH = 'C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe';
const COMPILER_CMD = process.platform === 'win32' ? WIN_CSC_PATH : (fs.existsSync('/usr/bin/mcs') ? '/usr/bin/mcs' : 'mcs');

function execFileAsync(cmd, args) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { windowsHide: true }, (err, stdout, stderr) => {
      if (err) reject(new Error(`${err.message}\n${stdout}\n${stderr}`));
      else resolve({ stdout, stderr });
    });
  });
}

function escapeCs(val) {
  return String(val || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r|\n/g, ' ');
}

export function getServerLanIp() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const ni of nets[name] || []) {
      if (ni.family === 'IPv4' && !ni.internal && !ni.address.startsWith('169.254.')) {
        return ni.address;
      }
    }
  }
  return '';
}

export async function buildWindowsAgentExe({
  slug,
  tenantName,
  token,
  accountId = '',
  defaultGroup = 'All Endpoints',
  defaultDual = true,
  defaultNameMode = 'Hostname',
  serverUrl,
  lanUrl = '',
}) {
  const effectiveAccountId = accountId || token;
  const effectiveLanUrl = lanUrl || (() => {
    try {
      const u = new URL(serverUrl);
      const ip = getServerLanIp();
      if (ip && u.hostname.endsWith('.localhost')) {
        return `${u.protocol}//${ip}${u.port ? `:${u.port}` : ''}`;
      }
    } catch {}
    return '';
  })();

  const hash = crypto
    .createHash('sha1')
    .update(`agent-v5.1-gui|${slug}|${token}|${effectiveAccountId}|${defaultGroup}|${defaultDual}|${defaultNameMode}|${serverUrl}|${effectiveLanUrl}`)
    .digest('hex')
    .slice(0, 10);
  const outExe = path.join(pkgDir, `npsuremdm-agent-${slug}-${hash}.exe`);
  if (fs.existsSync(outExe)) return outExe;

  const csPath = path.join(pkgDir, `agent-${slug}-${hash}.cs`);
  const csSource = `
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Text;
using System.Text.RegularExpressions;
using System.Windows.Forms;
using System.Management;
using Microsoft.Win32;

namespace NpSureMdmAgent {
  class EndpointTarget {
    public string ConnectUrl;
    public string HostHeader;
    public EndpointTarget(string url, string host) { ConnectUrl = url; HostHeader = host; }
  }

  class EnrollResult {
    public bool Ok;
    public string Summary;
    public string UsedUrl;
    public string InstallPath;
    public string HookScope;
    public string Mode;
    public int MdmActive;
    public int Orphaned;
  }

  static class AgentCore {
    public static string DefaultServerUrl = "${escapeCs(serverUrl)}";
    public static string LanServerUrl = "${escapeCs(effectiveLanUrl)}";
    public static string DefaultToken = "${escapeCs(token)}";
    public static string DefaultAccountId = "${escapeCs(effectiveAccountId)}";
    public static string DefaultGroup = "${escapeCs(defaultGroup)}";
    public static bool DefaultDual = ${defaultDual ? 'true' : 'false'};
    public static string DefaultNameMode = "${escapeCs(defaultNameMode)}";
    public static string TenantSlug = "${escapeCs(slug)}";
    public static string TenantName = "${escapeCs(tenantName)}";

    public static string QueryWmi(string cls, string prop, string fallback) {
      try {
        using (var s = new ManagementObjectSearcher("SELECT " + prop + " FROM " + cls)) {
          foreach (ManagementObject o in s.Get()) {
            var v = o[prop];
            if (v != null && !string.IsNullOrWhiteSpace(v.ToString())) return v.ToString().Trim();
          }
        }
      } catch {}
      return fallback;
    }

    public static string GetLocalIp() {
      try {
        foreach (var ip in Dns.GetHostEntry(Dns.GetHostName()).AddressList) {
          if (ip.AddressFamily == AddressFamily.InterNetwork && !IPAddress.IsLoopback(ip)) {
            string s = ip.ToString();
            if (!s.StartsWith("169.254.")) return s;
          }
        }
      } catch {}
      return "127.0.0.1";
    }

    public static int CountMdmEnrollments(out int orphanedCount, out string activeGuid) {
      int active = 0; orphanedCount = 0; activeGuid = "";
      try {
        using (var root = Registry.LocalMachine.OpenSubKey(@"SOFTWARE\\Microsoft\\Enrollments")) {
          if (root != null) {
            foreach (var sub in root.GetSubKeyNames()) {
              using (var k = root.OpenSubKey(sub)) {
                if (k == null) continue;
                var prov = k.GetValue("ProviderID") as string;
                if (prov == "MDMServer") {
                  var stObj = k.GetValue("EnrollmentState");
                  int st = stObj != null ? Convert.ToInt32(stObj) : 0;
                  if (st == 1) { active++; activeGuid = sub; }
                  else if (st == 4) { orphanedCount++; }
                }
              }
            }
          }
        }
      } catch {}
      return active;
    }

    public static string Esc(string s) {
      return (s ?? "").Replace("\\\\", "\\\\\\\\").Replace("\\"", "\\\\\\"").Replace("\\r", "").Replace("\\n", " ");
    }

    public static string ExtractJsonValue(string json, string key) {
      try {
        var m = Regex.Match(json ?? "", "\\"" + Regex.Escape(key) + "\\"\\\\s*:\\\\s*\\"([^\\"]*)\\"");
        if (m.Success) return m.Groups[1].Value;
      } catch {}
      return "";
    }

    public static string GetInstallDir(out bool isMachine) {
      string progData = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData), "npsuremdm");
      try {
        if (!Directory.Exists(progData)) Directory.CreateDirectory(progData);
        string probe = Path.Combine(progData, ".wt");
        File.WriteAllText(probe, "1");
        File.Delete(probe);
        isMachine = true;
        return progData;
      } catch {
        string localApp = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "npsuremdm");
        if (!Directory.Exists(localApp)) Directory.CreateDirectory(localApp);
        isMachine = false;
        return localApp;
      }
    }

    public static string GetLogPath() {
      bool m;
      return Path.Combine(GetInstallDir(out m), "agent.log");
    }

    public static void WriteLog(string line) {
      try {
        File.AppendAllText(GetLogPath(), "[" + DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + "] " + line + Environment.NewLine, Encoding.UTF8);
      } catch {}
    }

    public static void CreateShortcut(string targetExe) {
      try {
        Type shellType = Type.GetTypeFromProgID("WScript.Shell");
        if (shellType == null) return;
        object shell = Activator.CreateInstance(shellType);
        string[] places = new[] {
          Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "npsuremdm Agent.lnk"),
          Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "npsuremdm Agent.lnk")
        };
        foreach (string lnkPath in places) {
          try {
            object sc = shellType.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, shell, new object[] { lnkPath });
            sc.GetType().InvokeMember("TargetPath", BindingFlags.SetProperty, null, sc, new object[] { targetExe });
            sc.GetType().InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, sc, new object[] { Path.GetDirectoryName(targetExe) });
            sc.GetType().InvokeMember("Description", BindingFlags.SetProperty, null, sc, new object[] { "npsuremdm Windows Endpoint Agent" });
            sc.GetType().InvokeMember("Save", BindingFlags.InvokeMethod, null, sc, null);
          } catch {}
        }
      } catch {}
    }

    public static void Uninstall() {
      foreach (var baseKey in new[] { Registry.CurrentUser, Registry.LocalMachine }) {
        try {
          using (var run = baseKey.OpenSubKey(@"SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run", true)) {
            if (run != null) run.DeleteValue("npsuremdmAgent", false);
          }
        } catch {}
      }
      foreach (var lnk in new[] {
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "npsuremdm Agent.lnk"),
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "npsuremdm Agent.lnk")
      }) {
        try { if (File.Exists(lnk)) File.Delete(lnk); } catch {}
      }
      foreach (var dir in new[] {
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData), "npsuremdm"),
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "npsuremdm")
      }) {
        try {
          string cfg = Path.Combine(dir, "agent-config.json");
          if (File.Exists(cfg)) File.Delete(cfg);
          string exe = Path.Combine(dir, "npsuremdm-agent.exe");
          if (File.Exists(exe) && !string.Equals(Path.GetFullPath(exe), Path.GetFullPath(Assembly.GetExecutingAssembly().Location), StringComparison.OrdinalIgnoreCase)) {
            File.Delete(exe);
          }
        } catch {}
      }
      WriteLog("Uninstalled npsuremdm agent config, startup hook, and shortcuts.");
    }

    public static List<EndpointTarget> BuildTargets(string primaryUrl, string fallbackLan) {
      var list = new List<EndpointTarget>();
      string primary = string.IsNullOrWhiteSpace(primaryUrl) ? DefaultServerUrl : primaryUrl.Trim();
      try {
        var uri = new Uri(primary);
        string hostHdr = uri.IsDefaultPort ? uri.Host : (uri.Host + ":" + uri.Port);
        string portPart = uri.IsDefaultPort ? "" : (":" + uri.Port);
        if (uri.Host.EndsWith(".localhost", StringComparison.OrdinalIgnoreCase) || string.Equals(uri.Host, "localhost", StringComparison.OrdinalIgnoreCase)) {
          list.Add(new EndpointTarget(uri.Scheme + "://127.0.0.1" + portPart, hostHdr));
          if (!string.IsNullOrWhiteSpace(fallbackLan)) list.Add(new EndpointTarget(fallbackLan.TrimEnd('/'), hostHdr));
          if (!string.IsNullOrWhiteSpace(LanServerUrl) && LanServerUrl != fallbackLan) list.Add(new EndpointTarget(LanServerUrl.TrimEnd('/'), hostHdr));
        } else {
          list.Add(new EndpointTarget(primary.TrimEnd('/'), hostHdr));
          if (!string.IsNullOrWhiteSpace(fallbackLan)) list.Add(new EndpointTarget(fallbackLan.TrimEnd('/'), hostHdr));
          if (!string.IsNullOrWhiteSpace(LanServerUrl) && !primary.StartsWith(LanServerUrl, StringComparison.OrdinalIgnoreCase)) {
            list.Add(new EndpointTarget(LanServerUrl.TrimEnd('/'), hostHdr));
          }
        }
      } catch {
        list.Add(new EndpointTarget(primary.TrimEnd('/'), ""));
      }
      return list;
    }

    public static EnrollResult EnrollAndInstall(string serverUrl, string lanOverride, string accountOrToken, string groupName, string deviceName, bool dualMode, bool dryOnly) {
      string host = string.IsNullOrWhiteSpace(deviceName) ? Environment.MachineName : deviceName.Trim();
      string user = Environment.UserName;
      string model = QueryWmi("Win32_ComputerSystem", "Model", "Windows Endpoint");
      string serial = QueryWmi("Win32_BIOS", "SerialNumber", "UNKNOWN");
      string os = QueryWmi("Win32_OperatingSystem", "Caption", "Windows");
      string build = QueryWmi("Win32_OperatingSystem", "BuildNumber", "26100");
      string localIp = GetLocalIp();
      int orphaned; string activeGuid;
      int mdmActive = CountMdmEnrollments(out orphaned, out activeGuid);
      string mode = (dualMode && mdmActive > 0) ? "Dual-Enrolled" : (dualMode ? "Dual-Enrolled" : "Agent-Only");

      var targets = BuildTargets(serverUrl, lanOverride);
      var res = new EnrollResult { MdmActive = mdmActive, Orphaned = orphaned, Mode = mode };

      if (dryOnly) {
        string first = targets.Count > 0 ? targets[0].ConnectUrl : "";
        res.Ok = true;
        res.UsedUrl = first;
        res.Summary = "DRY-RUN OK | Host=" + host + " IP=" + localIp + " Target=" + first;
        WriteLog(res.Summary);
        return res;
      }

      string json = "{"
        + "\\"enrollment_token\\":\\"" + Esc(DefaultToken) + "\\","
        + "\\"account_id\\":\\"" + Esc(accountOrToken) + "\\","
        + "\\"group_name\\":\\"" + Esc(groupName) + "\\","
        + "\\"hostname\\":\\"" + Esc(host) + "\\","
        + "\\"display_name\\":\\"" + Esc(user) + "\\","
        + "\\"user_email\\":\\"" + Esc(user + "@" + TenantSlug + ".local") + "\\","
        + "\\"platform\\":\\"Windows\\","
        + "\\"os_version\\":\\"" + Esc(os + " (" + build + ")") + "\\","
        + "\\"model\\":\\"" + Esc(model) + "\\","
        + "\\"serial_number\\":\\"" + Esc(serial) + "\\","
        + "\\"local_ip\\":\\"" + Esc(localIp) + "\\","
        + "\\"mdm_enrollment_guid\\":\\"" + Esc(activeGuid) + "\\","
        + "\\"orphaned_guid_count\\":" + orphaned + ","
        + "\\"enrollment_mode\\":\\"" + Esc(mode) + "\\""
        + "}";

      ServicePointManager.SecurityProtocol = (SecurityProtocolType)3072 | (SecurityProtocolType)12288;
      string lastErr = "No reachable server endpoint.";
      string respBody = "";
      foreach (var t in targets) {
        try {
          var req = (HttpWebRequest)WebRequest.Create(t.ConnectUrl.TrimEnd('/') + "/api/agent/enroll");
          req.Method = "POST";
          req.ContentType = "application/json";
          req.Timeout = 5000;
          req.ReadWriteTimeout = 5000;
          if (!string.IsNullOrWhiteSpace(t.HostHeader)) req.Host = t.HostHeader;
          byte[] bytes = Encoding.UTF8.GetBytes(json);
          req.ContentLength = bytes.Length;
          using (var st = req.GetRequestStream()) st.Write(bytes, 0, bytes.Length);
          using (var resp = (HttpWebResponse)req.GetResponse())
          using (var rd = new StreamReader(resp.GetResponseStream())) {
            respBody = rd.ReadToEnd();
            res.Ok = true;
            res.UsedUrl = t.ConnectUrl;
            break;
          }
        } catch (WebException wex) {
          string body = "";
          try { if (wex.Response != null) using (var r = new StreamReader(wex.Response.GetResponseStream())) body = r.ReadToEnd(); } catch {}
          lastErr = t.ConnectUrl + " -> " + wex.Message + (body.Length > 0 ? " " + body : "");
        } catch (Exception ex) {
          lastErr = t.ConnectUrl + " -> " + ex.Message;
        }
      }

      if (!res.Ok) {
        res.Summary = lastErr;
        WriteLog("ENROLL FAILED: " + lastErr);
        return res;
      }

      try {
        bool isMachine;
        string dir = GetInstallDir(out isMachine);
        string selfPath = Assembly.GetExecutingAssembly().Location;
        string destExe = Path.Combine(dir, "npsuremdm-agent.exe");
        if (!string.Equals(Path.GetFullPath(selfPath), Path.GetFullPath(destExe), StringComparison.OrdinalIgnoreCase)) {
          File.Copy(selfPath, destExe, true);
        }
        string cfg = "{"
          + "\\"tenant_slug\\":\\"" + Esc(TenantSlug) + "\\","
          + "\\"tenant_name\\":\\"" + Esc(TenantName) + "\\","
          + "\\"account_id\\":\\"" + Esc(accountOrToken) + "\\","
          + "\\"group_name\\":\\"" + Esc(groupName) + "\\","
          + "\\"server_url\\":\\"" + Esc(serverUrl) + "\\","
          + "\\"connected_url\\":\\"" + Esc(res.UsedUrl) + "\\","
          + "\\"hostname\\":\\"" + Esc(host) + "\\","
          + "\\"last_checkin\\":\\"" + Esc(DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss")) + "\\""
          + "}";
        File.WriteAllText(Path.Combine(dir, "agent-config.json"), cfg, Encoding.UTF8);

        string runCmd = "\\"" + destExe + "\\" /silent";
        string hook = "";
        if (isMachine) {
          try {
            using (var rk = Registry.LocalMachine.OpenSubKey(@"SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run", true)) {
              if (rk != null) { rk.SetValue("npsuremdmAgent", runCmd); hook = "HKLM"; }
            }
          } catch {}
        }
        if (hook.Length == 0) {
          try {
            using (var rk = Registry.CurrentUser.OpenSubKey(@"SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run", true)) {
              if (rk != null) { rk.SetValue("npsuremdmAgent", runCmd); hook = "HKCU"; }
            }
          } catch {}
        }
        CreateShortcut(destExe);
        res.InstallPath = destExe;
        res.HookScope = hook.Length > 0 ? hook : "Manual";
        res.Summary = respBody;
        WriteLog("ENROLLED OK: " + host + " via " + res.UsedUrl + " | Path=" + destExe + " | Hook=" + res.HookScope);
      } catch (Exception ex) {
        res.Summary = "Enrolled OK (local persistence note: " + ex.Message + ")";
        WriteLog(res.Summary);
      }
      return res;
    }
  }

  class AgentForm : Form {
    Label lblStatus, lblQrPreview, lblLastSync;
    TextBox txtAccount, txtServer, txtGroup, txtDevice, txtJsonPath;
    ComboBox cmbNameMode;
    CheckBox chkDual;
    TabControl tabs;
    Label lblLog;
    Button btnRegister, btnBrowse, btnValidate, btnSyncNow, btnOpenLog, btnUninstall;
    string lanOverride = "";
    bool qrValidated = false;

    public AgentForm() {
      Text = "npsuremdm Windows Agent v5.1";
      ClientSize = new Size(490, 560);
      FormBorderStyle = FormBorderStyle.FixedDialog;
      MaximizeBox = false;
      StartPosition = FormStartPosition.CenterScreen;
      BackColor = Color.FromArgb(248, 250, 252);
      Font = new Font("Segoe UI", 9.25f);

      var header = new Panel { Dock = DockStyle.Top, Height = 76, BackColor = Color.FromArgb(15, 23, 42) };
      var badge = new Panel { Location = new Point(16, 18), Size = new Size(38, 38), BackColor = Color.FromArgb(15, 118, 110) };
      var badgeTxt = new Label { Text = "NP", ForeColor = Color.White, Font = new Font("Segoe UI", 12f, FontStyle.Bold), Dock = DockStyle.Fill, TextAlign = ContentAlignment.MiddleCenter };
      badge.Controls.Add(badgeTxt);
      var title = new Label { Text = "npsuremdm Agent v5.1", ForeColor = Color.White, Font = new Font("Segoe UI", 12.5f, FontStyle.Bold), Location = new Point(64, 15), AutoSize = true };
      var sub = new Label { Text = AgentCore.TenantName + "  (" + AgentCore.TenantSlug + ".npsuremdm.io)", ForeColor = Color.FromArgb(148, 163, 184), Font = new Font("Segoe UI", 8.75f), Location = new Point(65, 41), AutoSize = true };
      lblStatus = new Label { Text = "● Ready", ForeColor = Color.FromArgb(52, 211, 153), Font = new Font("Segoe UI", 9f, FontStyle.Bold), Location = new Point(386, 26), AutoSize = true };
      header.Controls.AddRange(new Control[] { badge, title, sub, lblStatus });
      Controls.Add(header);

      tabs = new TabControl { Location = new Point(18, 90), Size = new Size(454, 246) };
      var tabAcct = new TabPage("  Enroll with Account ID  ") { BackColor = Color.White };
      var tabQr = new TabPage("  Enroll with QR / Config  ") { BackColor = Color.White };

      // TAB 1: Account ID
      int y = 14;
      tabAcct.Controls.Add(MakeLbl("Account ID / Enrollment Token", 14, y));
      txtAccount = new TextBox { Text = AgentCore.DefaultAccountId, Location = new Point(14, y + 19), Size = new Size(416, 25) };
      tabAcct.Controls.Add(txtAccount);

      y += 52;
      tabAcct.Controls.Add(MakeLbl("Server Path", 14, y));
      txtServer = new TextBox { Text = AgentCore.DefaultServerUrl, Location = new Point(14, y + 19), Size = new Size(416, 25) };
      tabAcct.Controls.Add(txtServer);

      y += 52;
      tabAcct.Controls.Add(MakeLbl("Target Group", 14, y));
      txtGroup = new TextBox { Text = AgentCore.DefaultGroup, Location = new Point(14, y + 19), Size = new Size(198, 25) };
      tabAcct.Controls.Add(txtGroup);

      tabAcct.Controls.Add(MakeLbl("Device Naming", 224, y));
      cmbNameMode = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Location = new Point(224, y + 19), Size = new Size(206, 25) };
      cmbNameMode.Items.AddRange(new object[] { "Hostname", "Serial Number", "Custom Name" });
      cmbNameMode.SelectedItem = AgentCore.DefaultNameMode;
      if (cmbNameMode.SelectedIndex < 0) cmbNameMode.SelectedIndex = 0;
      cmbNameMode.SelectedIndexChanged += (s, e) => ApplyNameMode();
      tabAcct.Controls.Add(cmbNameMode);

      y += 52;
      tabAcct.Controls.Add(MakeLbl("Device Name", 14, y));
      txtDevice = new TextBox { Text = Environment.MachineName, Location = new Point(14, y + 19), Size = new Size(416, 25) };
      tabAcct.Controls.Add(txtDevice);

      // TAB 2: QR / Config JSON
      tabQr.Controls.Add(MakeLbl("Enrollment Config File (.json exported from QR card)", 14, 16));
      txtJsonPath = new TextBox { Location = new Point(14, 37), Size = new Size(318, 25), ReadOnly = true, BackColor = Color.FromArgb(248, 250, 252) };
      tabQr.Controls.Add(txtJsonPath);

      btnBrowse = new Button { Text = "Browse...", Location = new Point(340, 36), Size = new Size(90, 27), FlatStyle = FlatStyle.Flat, Cursor = Cursors.Hand };
      btnBrowse.Click += (s, e) => BrowseJsonConfig();
      tabQr.Controls.Add(btnBrowse);

      btnValidate = new Button { Text = "Validate Config", Location = new Point(14, 72), Size = new Size(146, 30), BackColor = Color.FromArgb(15, 23, 42), ForeColor = Color.White, FlatStyle = FlatStyle.Flat, Cursor = Cursors.Hand };
      btnValidate.FlatAppearance.BorderSize = 0;
      btnValidate.Click += (s, e) => ValidateJsonConfig();
      tabQr.Controls.Add(btnValidate);

      lblQrPreview = new Label { Location = new Point(14, 114), Size = new Size(416, 88), BackColor = Color.FromArgb(241, 245, 249), ForeColor = Color.FromArgb(51, 65, 85), BorderStyle = BorderStyle.FixedSingle, Padding = new Padding(8), Text = "Select the npsuremdm-enroll-*.json file downloaded from your console QR card, then click Validate Config before registering." };
      tabQr.Controls.Add(lblQrPreview);

      tabs.TabPages.Add(tabAcct);
      tabs.TabPages.Add(tabQr);
      Controls.Add(tabs);

      chkDual = new CheckBox { Text = "Enable Windows Dual Enrollment (Agent + OS MDM Channel)", Checked = AgentCore.DefaultDual, Location = new Point(20, 344), AutoSize = true, ForeColor = Color.FromArgb(30, 41, 59) };
      Controls.Add(chkDual);

      btnRegister = new Button { Text = "Register & Install Agent", Location = new Point(18, 374), Size = new Size(292, 38), BackColor = Color.FromArgb(15, 118, 110), ForeColor = Color.White, FlatStyle = FlatStyle.Flat, Font = new Font("Segoe UI", 9.75f, FontStyle.Bold), Cursor = Cursors.Hand };
      btnRegister.FlatAppearance.BorderSize = 0;
      btnRegister.Click += (s, e) => DoEnroll();
      Controls.Add(btnRegister);

      btnSyncNow = new Button { Text = "Check-In Now", Location = new Point(318, 374), Size = new Size(154, 38), BackColor = Color.White, ForeColor = Color.FromArgb(15, 23, 42), FlatStyle = FlatStyle.Flat, Font = new Font("Segoe UI", 9.25f, FontStyle.Bold), Cursor = Cursors.Hand };
      btnSyncNow.Click += (s, e) => DoEnroll();
      Controls.Add(btnSyncNow);

      lblLastSync = new Label { Location = new Point(18, 422), Size = new Size(454, 18), ForeColor = Color.FromArgb(100, 116, 139), Font = new Font("Segoe UI", 8.25f), Text = "Last Check-In: Not enrolled yet" };
      Controls.Add(lblLastSync);

      lblLog = new Label { Location = new Point(18, 444), Size = new Size(454, 62), BackColor = Color.FromArgb(241, 245, 249), ForeColor = Color.FromArgb(51, 65, 85), BorderStyle = BorderStyle.FixedSingle, Padding = new Padding(8), Text = "Ready. Use Account ID tab or validate a console QR/JSON config, then click Register & Install Agent." };
      Controls.Add(lblLog);

      btnOpenLog = new Button { Text = "Open Log", Location = new Point(18, 516), Size = new Size(116, 30), FlatStyle = FlatStyle.Flat, Cursor = Cursors.Hand };
      btnOpenLog.Click += (s, e) => { try { Process.Start("notepad.exe", AgentCore.GetLogPath()); } catch {} };
      Controls.Add(btnOpenLog);

      btnUninstall = new Button { Text = "Uninstall Agent", Location = new Point(356, 516), Size = new Size(116, 30), FlatStyle = FlatStyle.Flat, ForeColor = Color.FromArgb(185, 28, 28), Cursor = Cursors.Hand };
      btnUninstall.Click += (s, e) => {
        if (MessageBox.Show("Remove npsuremdm Agent config, startup hook, and shortcuts?", "Uninstall Agent", MessageBoxButtons.YesNo, MessageBoxIcon.Warning) == DialogResult.Yes) {
          AgentCore.Uninstall();
          lblStatus.Text = "● Removed";
          lblStatus.ForeColor = Color.FromArgb(251, 191, 36);
          lblLastSync.Text = "Last Check-In: Uninstalled";
          lblLog.Text = "Agent configuration, startup hook, and desktop shortcut removed.";
        }
      };
      Controls.Add(btnUninstall);

      ApplyNameMode();

      try {
        bool m;
        string cfgPath = Path.Combine(AgentCore.GetInstallDir(out m), "agent-config.json");
        if (File.Exists(cfgPath)) {
          string c = File.ReadAllText(cfgPath);
          string last = AgentCore.ExtractJsonValue(c, "last_checkin");
          string used = AgentCore.ExtractJsonValue(c, "connected_url");
          if (!string.IsNullOrEmpty(last)) {
            lblStatus.Text = "● Online";
            lblLastSync.Text = "Last Check-In: " + last + (used.Length > 0 ? "  (" + used + ")" : "");
            lblLog.Text = "Device is enrolled and healthy. Click 'Check-In Now' anytime to send a fresh heartbeat.";
          }
        }
      } catch {}
    }

    void ApplyNameMode() {
      string mode = cmbNameMode.SelectedItem != null ? cmbNameMode.SelectedItem.ToString() : "Hostname";
      if (mode == "Serial Number") {
        txtDevice.Text = AgentCore.QueryWmi("Win32_BIOS", "SerialNumber", Environment.MachineName);
        txtDevice.ReadOnly = true;
      } else if (mode == "Hostname") {
        txtDevice.Text = Environment.MachineName;
        txtDevice.ReadOnly = true;
      } else {
        txtDevice.ReadOnly = false;
      }
    }

    Label MakeLbl(string txt, int x, int y) {
      return new Label { Text = txt, Location = new Point(x, y), AutoSize = true, ForeColor = Color.FromArgb(71, 85, 105), Font = new Font("Segoe UI", 8.25f, FontStyle.Bold) };
    }

    void BrowseJsonConfig() {
      using (var ofd = new OpenFileDialog { Filter = "Enrollment Config (*.json)|*.json|All Files (*.*)|*.*", Title = "Select npsuremdm Enrollment JSON" }) {
        if (ofd.ShowDialog() != DialogResult.OK) return;
        txtJsonPath.Text = ofd.FileName;
        qrValidated = false;
        lblQrPreview.Text = "File selected: " + Path.GetFileName(ofd.FileName) + ". Click 'Validate Config' to inspect & load settings.";
      }
    }

    void ValidateJsonConfig() {
      if (string.IsNullOrWhiteSpace(txtJsonPath.Text) || !File.Exists(txtJsonPath.Text)) {
        lblQrPreview.Text = "Please click Browse... and select a valid .json config file first.";
        return;
      }
      try {
        string raw = File.ReadAllText(txtJsonPath.Text);
        string acct = AgentCore.ExtractJsonValue(raw, "account_id");
        string tok = AgentCore.ExtractJsonValue(raw, "enrollment_token");
        string srv = AgentCore.ExtractJsonValue(raw, "server_url");
        string lan = AgentCore.ExtractJsonValue(raw, "lan_url");
        string grp = AgentCore.ExtractJsonValue(raw, "target_group");
        if (string.IsNullOrEmpty(acct) && string.IsNullOrEmpty(tok)) {
          lblQrPreview.Text = "VALIDATION FAILED: Missing account_id / enrollment_token in file.";
          return;
        }
        if (!string.IsNullOrEmpty(acct)) txtAccount.Text = acct;
        else txtAccount.Text = tok;
        if (!string.IsNullOrEmpty(srv)) txtServer.Text = srv;
        if (!string.IsNullOrEmpty(grp)) txtGroup.Text = grp;
        lanOverride = lan;
        qrValidated = true;
        lblQrPreview.Text = "VALIDATED OK" + Environment.NewLine + "Account ID: " + txtAccount.Text + Environment.NewLine + "Server: " + txtServer.Text + Environment.NewLine + "Group: " + txtGroup.Text;
        lblLog.Text = "QR/JSON config validated. Click 'Register & Install Agent' to complete enrollment.";
      } catch (Exception ex) {
        qrValidated = false;
        lblQrPreview.Text = "Invalid JSON config: " + ex.Message;
      }
    }

    void DoEnroll() {
      if (tabs.SelectedIndex == 1 && !qrValidated && !string.IsNullOrWhiteSpace(txtJsonPath.Text)) {
        ValidateJsonConfig();
        if (!qrValidated) return;
      }
      btnRegister.Enabled = false;
      btnSyncNow.Enabled = false;
      lblStatus.Text = "● Enrolling...";
      lblStatus.ForeColor = Color.FromArgb(251, 191, 36);
      Application.DoEvents();

      var res = AgentCore.EnrollAndInstall(txtServer.Text, lanOverride, txtAccount.Text, txtGroup.Text, txtDevice.Text, chkDual.Checked, false);
      btnRegister.Enabled = true;
      btnSyncNow.Enabled = true;

      if (res.Ok) {
        lblStatus.Text = "● Online";
        lblStatus.ForeColor = Color.FromArgb(52, 211, 153);
        lblLastSync.Text = "Last Check-In: " + DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + "  (" + res.UsedUrl + ")";
        lblLog.Text = "SUCCESS! Enrolled " + txtDevice.Text + " via " + res.UsedUrl + Environment.NewLine + "Path: " + (res.InstallPath ?? "OK") + "  |  Startup: " + (res.HookScope ?? "HKCU");
        MessageBox.Show("Device enrolled successfully and is now Online in your npsuremdm console!\\n\\nDevice: " + txtDevice.Text + "\\nMode: " + res.Mode + "\\nInstall Path: " + res.InstallPath, "npsuremdm Agent v5.1", MessageBoxButtons.OK, MessageBoxIcon.Information);
      } else {
        lblStatus.Text = "● Offline";
        lblStatus.ForeColor = Color.FromArgb(248, 113, 113);
        lblLog.Text = "FAILED: " + res.Summary;
        MessageBox.Show("Could not reach your npsuremdm server:\\n\\n" + res.Summary + "\\n\\nTip: On another office laptop, set Server Path to your server LAN address.", "Enrollment Error", MessageBoxButtons.OK, MessageBoxIcon.Error);
      }
    }
  }

  class Program {
    [STAThread]
    static int Main(string[] args) {
      bool silent = false; bool dry = false; bool uninstall = false;
      bool dual = AgentCore.DefaultDual;
      string server = AgentCore.DefaultServerUrl;
      string account = AgentCore.DefaultAccountId;
      string group = AgentCore.DefaultGroup;
      string devName = AgentCore.DefaultNameMode == "Serial Number" ? AgentCore.QueryWmi("Win32_BIOS", "SerialNumber", Environment.MachineName) : Environment.MachineName;

      for (int i = 0; i < args.Length; i++) {
        string a = args[i];
        if (a.Equals("/silent", StringComparison.OrdinalIgnoreCase) || a.Equals("--silent", StringComparison.OrdinalIgnoreCase) || a.Equals("/qn", StringComparison.OrdinalIgnoreCase)) silent = true;
        else if (a.Equals("/dry", StringComparison.OrdinalIgnoreCase) || a.Equals("--dry", StringComparison.OrdinalIgnoreCase)) dry = true;
        else if (a.Equals("/uninstall", StringComparison.OrdinalIgnoreCase) || a.Equals("--uninstall", StringComparison.OrdinalIgnoreCase)) uninstall = true;
        else if (a.Equals("/server", StringComparison.OrdinalIgnoreCase) && i + 1 < args.Length) server = args[++i];
        else if (a.Equals("/account", StringComparison.OrdinalIgnoreCase) && i + 1 < args.Length) account = args[++i];
        else if (a.Equals("/group", StringComparison.OrdinalIgnoreCase) && i + 1 < args.Length) group = args[++i];
        else if (a.Equals("/name", StringComparison.OrdinalIgnoreCase) && i + 1 < args.Length) devName = args[++i];
        else if (a.Equals("/dual", StringComparison.OrdinalIgnoreCase) && i + 1 < args.Length) dual = (args[++i] != "0" && !args[i].Equals("false", StringComparison.OrdinalIgnoreCase));
      }

      if (uninstall) { AgentCore.Uninstall(); return 0; }
      if (dry) { var r = AgentCore.EnrollAndInstall(server, "", account, group, devName, dual, true); return r.Ok ? 0 : 1; }
      if (silent) { var r = AgentCore.EnrollAndInstall(server, "", account, group, devName, dual, false); return r.Ok ? 0 : 1; }

      Application.EnableVisualStyles();
      Application.SetCompatibleTextRenderingDefault(false);
      Application.Run(new AgentForm());
      return 0;
    }
  }
}
`;
  fs.writeFileSync(csPath, csSource, 'utf8');
  const args = process.platform === 'win32'
    ? ['/nologo', '/optimize+', '/target:winexe', `/out:${outExe}`, '/r:System.Management.dll', '/r:System.Windows.Forms.dll', '/r:System.Drawing.dll', csPath]
    : ['-nologo', '-optimize+', '-target:winexe', `-out:${outExe}`, '-r:System.Management.dll', '-r:System.Windows.Forms.dll', '-r:System.Drawing.dll', csPath];
  await execFileAsync(COMPILER_CMD, args);
  return outExe;
}

export async function buildWindowsProbeExe({ slug, tenantName, token, serverUrl }) {
  const hash = crypto.createHash('sha1').update(`probe-v4|${slug}|${token}|${serverUrl}`).digest('hex').slice(0, 10);
  const outExe = path.join(pkgDir, `npsuremdm-probe-${slug}-${hash}.exe`);
  if (fs.existsSync(outExe)) return outExe;

  const csPath = path.join(pkgDir, `probe-${slug}-${hash}.cs`);
  const csSource = `
using System;
using System.Collections.Generic;
using System.Net.Sockets;
using System.Threading.Tasks;

namespace NpSureMdmProbe {
  class Program {
    static string TenantSlug = "${escapeCs(slug)}";
    static string TenantName = "${escapeCs(tenantName)}";

    static bool ProbePort(string ip, int port, int timeoutMs) {
      try {
        using (var c = new TcpClient()) {
          var ar = c.BeginConnect(ip, port, null, null);
          bool ok = ar.AsyncWaitHandle.WaitOne(timeoutMs);
          if (ok && c.Connected) { c.EndConnect(ar); return true; }
        }
      } catch {}
      return false;
    }

    static int Main(string[] args) {
      string prefix = args.Length > 0 ? args[0] : "192.168.1";
      int start = args.Length > 1 ? int.Parse(args[1]) : 1;
      int end = args.Length > 2 ? int.Parse(args[2]) : 254;

      Console.WriteLine("npsuremdm Zero-Touch IP Network Probe (" + TenantName + ")");
      Console.WriteLine("Scanning " + prefix + "." + start + " - " + prefix + "." + end + " for SMB(445) / WinRM(5985) / SSH(22)...");

      var found = new List<string>();
      var lockObj = new object();
      Parallel.For(start, end + 1, i => {
        string ip = prefix + "." + i;
        bool smb = ProbePort(ip, 445, 250);
        bool winrm = ProbePort(ip, 5985, 250);
        bool ssh = ProbePort(ip, 22, 250);
        if (smb || winrm || ssh) {
          lock (lockObj) {
            string line = ip + " [SMB=" + smb + " WinRM=" + winrm + " SSH=" + ssh + "]";
            found.Add(line);
            Console.WriteLine("  FOUND: " + line);
          }
        }
      });
      Console.WriteLine("Discovery complete. Reachable endpoints: " + found.Count);
      Console.WriteLine("Deploy agent: npsuremdm-agent-" + TenantSlug + ".exe /silent");
      try {
        if (!Console.IsInputRedirected) {
          Console.Write("Press Enter to close...");
          Console.ReadLine();
        }
      } catch {}
      return 0;
    }
  }
}
`;
  fs.writeFileSync(csPath, csSource, 'utf8');
  const probeArgs = process.platform === 'win32'
    ? ['/nologo', '/optimize+', `/out:${outExe}`, csPath]
    : ['-nologo', '-optimize+', `-out:${outExe}`, csPath];
  await execFileAsync(COMPILER_CMD, probeArgs);
  return outExe;
}

function makeTarEntry(name, contentBuf, mode = 0o755) {
  const header = Buffer.alloc(512, 0);
  Buffer.from(name).copy(header, 0);
  Buffer.from(mode.toString(8).padStart(7, '0') + '\0').copy(header, 100);
  Buffer.from('0000000\0').copy(header, 108);
  Buffer.from('0000000\0').copy(header, 116);
  Buffer.from(contentBuf.length.toString(8).padStart(11, '0') + '\0').copy(header, 124);
  Buffer.from(Math.floor(Date.now() / 1000).toString(8).padStart(11, '0') + '\0').copy(header, 136);
  Buffer.from('        ').copy(header, 148);
  header[156] = '0'.charCodeAt(0);
  Buffer.from('ustar\0').copy(header, 257);
  Buffer.from('00').copy(header, 263);

  let sum = 0;
  for (let i = 0; i < 512; i += 1) sum += header[i];
  Buffer.from(sum.toString(8).padStart(6, '0') + '\0 ').copy(header, 148);

  const padLen = (512 - (contentBuf.length % 512)) % 512;
  return Buffer.concat([header, contentBuf, Buffer.alloc(padLen, 0)]);
}

function makeArEntry(name, buf) {
  const hdr =
    name.padEnd(16, ' ') +
    String(Math.floor(Date.now() / 1000)).padEnd(12, ' ') +
    '0     ' +
    '0     ' +
    '100644  ' +
    String(buf.length).padEnd(10, ' ') +
    '`\n';
  const pad = buf.length % 2 === 1 ? Buffer.from('\n') : Buffer.alloc(0);
  return Buffer.concat([Buffer.from(hdr, 'ascii'), buf, pad]);
}

export function buildLinuxDebBuffer({ slug, tenantName, token, serverUrl }) {
  const controlText = `Package: npsuremdm-agent-${slug}
Version: 5.0.0
Section: admin
Priority: optional
Architecture: all
Maintainer: npsuremdm <support@npsuremdm.io>
Description: npsuremdm Enterprise Linux Endpoint Agent for ${tenantName}
`;
  const scriptText = `#!/usr/bin/env bash
set -euo pipefail
HOST_NAME=$(hostname -s)
OS_VER=$(uname -srm)
curl -fsSL -X POST "${serverUrl}/api/agent/enroll" -H "Content-Type: application/json" \\
  -d "{\\"enrollment_token\\":\\"${token}\\",\\"hostname\\":\\"$HOST_NAME\\",\\"display_name\\":\\"$USER\\",\\"user_email\\":\\"$USER@${slug}.local\\",\\"platform\\":\\"Linux\\",\\"os_version\\":\\"$OS_VER\\",\\"model\\":\\"Linux Endpoint\\",\\"enrollment_mode\\":\\"Agent-Only\\"}"
`;
  const postinstText = `#!/bin/sh
chmod +x /usr/local/bin/npsuremdm-agent
/usr/local/bin/npsuremdm-agent || true
`;

  const controlTar = zlib.gzipSync(
    Buffer.concat([
      makeTarEntry('./control', Buffer.from(controlText, 'utf8'), 0o644),
      makeTarEntry('./postinst', Buffer.from(postinstText, 'utf8'), 0o755),
      Buffer.alloc(1024, 0),
    ])
  );
  const dataTar = zlib.gzipSync(
    Buffer.concat([
      makeTarEntry('./usr/local/bin/npsuremdm-agent', Buffer.from(scriptText, 'utf8'), 0o755),
      makeTarEntry('./etc/npsuremdm/tenant.json', Buffer.from(JSON.stringify({ slug, tenantName, token, serverUrl }, null, 2)), 0o644),
      Buffer.alloc(1024, 0),
    ])
  );

  return Buffer.concat([
    Buffer.from('!<arch>\n', 'ascii'),
    makeArEntry('debian-binary', Buffer.from('2.0\n', 'ascii')),
    makeArEntry('control.tar.gz', controlTar),
    makeArEntry('data.tar.gz', dataTar),
  ]);
}
