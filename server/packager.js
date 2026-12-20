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
  defaultEmail = '',
  defaultOsLogin = true,
  serverUrl,
  lanUrl = '',
}) {
  const effectiveAccountId = accountId || token;
  let normalizedServerUrl = String(serverUrl || '').trim().replace(/\/+$/, '');
  try {
    const parsed = new URL(normalizedServerUrl);
    if (parsed.protocol === 'http:' && (parsed.hostname.endsWith('.sslip.io') || parsed.hostname.endsWith('.kritva.com'))) {
      parsed.protocol = 'https:';
      normalizedServerUrl = parsed.toString().replace(/\/+$/, '');
    }
  } catch {}

  const effectiveLanUrl = lanUrl || (() => {
    try {
      const u = new URL(normalizedServerUrl);
      const ip = getServerLanIp();
      if (ip && u.hostname.endsWith('.localhost')) {
        return `${u.protocol}//${ip}${u.port ? `:${u.port}` : ''}`;
      }
    } catch {}
    return '';
  })();

  const cleanDefaultEmail = String(defaultEmail || '').trim().toLowerCase();
  const hash = crypto
    .createHash('sha1')
    .update(`agent-v5.2.1-gui|${slug}|${token}|${effectiveAccountId}|${defaultGroup}|${defaultDual}|${defaultNameMode}|${cleanDefaultEmail}|${defaultOsLogin}|${normalizedServerUrl}|${effectiveLanUrl}`)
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
using System.Threading;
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
    public string UserEmail;
    public bool OsLoginEnabled;
    public bool IdpSynced;
    public int MdmActive;
    public int Orphaned;
  }

  static class AgentCore {
    public static string DefaultServerUrl = "${escapeCs(normalizedServerUrl)}";
    public static string LanServerUrl = "${escapeCs(effectiveLanUrl)}";
    public static string DefaultToken = "${escapeCs(token)}";
    public static string DefaultAccountId = "${escapeCs(effectiveAccountId)}";
    public static string DefaultGroup = "${escapeCs(defaultGroup)}";
    public static bool DefaultDual = ${defaultDual ? 'true' : 'false'};
    public static string DefaultNameMode = "${escapeCs(defaultNameMode)}";
    public static string DefaultUserEmail = "${escapeCs(cleanDefaultEmail)}";
    public static bool DefaultOsLogin = ${defaultOsLogin ? 'true' : 'false'};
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

    public static bool IsValidEmail(string email) {
      string e = (email ?? "").Trim();
      if (e.Length == 0) return false;
      return Regex.IsMatch(e, @"^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$") && !e.EndsWith(".local", StringComparison.OrdinalIgnoreCase);
    }

    public static string FriendlyNameFromEmail(string email, string fallback) {
      try {
        if (!string.IsNullOrEmpty(email) && email.Contains("@")) {
          string local = email.Substring(0, email.IndexOf('@')).Replace('.', ' ').Replace('_', ' ').Replace('-', ' ').Trim();
          if (local.Length > 0) {
            string[] parts = local.Split(new char[] { ' ' }, StringSplitOptions.RemoveEmptyEntries);
            for (int i = 0; i < parts.Length; i++) {
              if (parts[i].Length > 1) parts[i] = char.ToUpper(parts[i][0]) + parts[i].Substring(1);
              else parts[i] = parts[i].ToUpper();
            }
            return string.Join(" ", parts);
          }
        }
      } catch {}
      return fallback;
    }

    public static string StripSlash(string url) {
      string s = url ?? "";
      while (s.Length > 0 && s[s.Length - 1] == '/') s = s.Substring(0, s.Length - 1);
      return s;
    }

    public static string NormalizeServerUrl(string url) {
      string s = string.IsNullOrWhiteSpace(url) ? DefaultServerUrl : url.Trim();
      s = StripSlash(s);
      try {
        if (!s.StartsWith("http://", StringComparison.OrdinalIgnoreCase) && !s.StartsWith("https://", StringComparison.OrdinalIgnoreCase)) {
          s = "https://" + s;
        }
        var u = new Uri(s);
        if (string.Equals(u.Scheme, "http", StringComparison.OrdinalIgnoreCase)) {
          if (u.Host.EndsWith(".sslip.io", StringComparison.OrdinalIgnoreCase) || u.Host.EndsWith(".kritva.com", StringComparison.OrdinalIgnoreCase)) {
            s = "https://" + u.Host + (u.IsDefaultPort ? "" : ":" + u.Port);
          }
        }
      } catch {}
      return s;
    }

    public static string ExtractJsonValue(string json, string key) {
      try {
        var m = Regex.Match(json ?? "", "\\"" + Regex.Escape(key) + "\\"\\\\s*:\\\\s*\\"([^\\"]*)\\"");
        if (m.Success) return m.Groups[1].Value;
      } catch {}
      return "";
    }

    public static bool ExtractJsonBool(string json, string key, bool fallback) {
      try {
        var m = Regex.Match(json ?? "", "\\"" + Regex.Escape(key) + "\\"\\\\s*:\\\\s*(true|false|1|0)", RegexOptions.IgnoreCase);
        if (m.Success) {
          string v = m.Groups[1].Value.ToLowerInvariant();
          return (v == "true" || v == "1");
        }
      } catch {}
      return fallback;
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
      string primary = NormalizeServerUrl(primaryUrl);
      try {
        var uri = new Uri(primary);
        string hostHdr = uri.IsDefaultPort ? uri.Host : (uri.Host + ":" + uri.Port);
        string portPart = uri.IsDefaultPort ? "" : (":" + uri.Port);
        if (uri.Host.EndsWith(".localhost", StringComparison.OrdinalIgnoreCase) || string.Equals(uri.Host, "localhost", StringComparison.OrdinalIgnoreCase)) {
          list.Add(new EndpointTarget(uri.Scheme + "://127.0.0.1" + portPart, hostHdr));
          if (!string.IsNullOrWhiteSpace(fallbackLan)) list.Add(new EndpointTarget(StripSlash(fallbackLan), hostHdr));
          if (!string.IsNullOrWhiteSpace(LanServerUrl) && LanServerUrl != fallbackLan) list.Add(new EndpointTarget(StripSlash(LanServerUrl), hostHdr));
        } else {
          // Cloud URL: only connect to normalized HTTPS/HTTP host (never VM private LAN IP!)
          list.Add(new EndpointTarget(StripSlash(primary), hostHdr));
          if (!string.IsNullOrWhiteSpace(fallbackLan)) list.Add(new EndpointTarget(StripSlash(fallbackLan), hostHdr));
        }
      } catch {
        list.Add(new EndpointTarget(StripSlash(primary), ""));
      }
      return list;
    }

    static string PostJsonFollowRedirect(string url, string hostHeader, string json, out string finalUrl) {
      finalUrl = url;
      string currentUrl = url;
      byte[] bytes = Encoding.UTF8.GetBytes(json);

      for (int hop = 0; hop < 3; hop++) {
        var req = (HttpWebRequest)WebRequest.Create(currentUrl);
        req.Method = "POST";
        req.ContentType = "application/json";
        req.UserAgent = "npsuremdm-WindowsAgent/5.2";
        req.AllowAutoRedirect = false;
        req.Timeout = 10000;
        req.ReadWriteTimeout = 10000;
        req.KeepAlive = false;
        if (!string.IsNullOrWhiteSpace(hostHeader) && hop == 0) req.Host = hostHeader;
        req.ContentLength = bytes.Length;
        using (var st = req.GetRequestStream()) st.Write(bytes, 0, bytes.Length);

        HttpWebResponse resp = null;
        try {
          resp = (HttpWebResponse)req.GetResponse();
        } catch (WebException wex) {
          resp = wex.Response as HttpWebResponse;
          if (resp == null) throw;
        }

        using (resp) {
          int code = (int)resp.StatusCode;
          if (code == 301 || code == 302 || code == 307 || code == 308) {
            string loc = resp.Headers["Location"];
            if (!string.IsNullOrEmpty(loc)) {
              if (!loc.StartsWith("http", StringComparison.OrdinalIgnoreCase)) {
                loc = new Uri(new Uri(currentUrl), loc).ToString();
              }
              currentUrl = loc;
              finalUrl = loc.Replace("/api/agent/enroll", "");
              continue;
            }
          }
          using (var rd = new StreamReader(resp.GetResponseStream())) {
            string body = rd.ReadToEnd();
            if (code >= 400) {
              throw new InvalidOperationException("HTTP " + code + ": " + body);
            }
            return body;
          }
        }
      }
      throw new InvalidOperationException("Too many HTTP redirects.");
    }

    public static EnrollResult EnrollAndInstall(string serverUrl, string lanOverride, string accountOrToken, string groupName, string deviceName, string userEmail, bool osLogin, bool dualMode, bool dryOnly) {
      string cleanServer = NormalizeServerUrl(serverUrl);
      string cleanEmail = (userEmail ?? "").Trim().ToLowerInvariant();
      string host = string.IsNullOrWhiteSpace(deviceName) ? Environment.MachineName : deviceName.Trim();
      string model = QueryWmi("Win32_ComputerSystem", "Model", "Windows Endpoint");
      string serial = QueryWmi("Win32_BIOS", "SerialNumber", "UNKNOWN");
      string os = QueryWmi("Win32_OperatingSystem", "Caption", "Windows");
      string build = QueryWmi("Win32_OperatingSystem", "BuildNumber", "26100");
      string localIp = GetLocalIp();
      int orphaned; string activeGuid;
      int mdmActive = CountMdmEnrollments(out orphaned, out activeGuid);
      string mode = dualMode ? "Dual-Enrolled" : "Agent-Only";

      var res = new EnrollResult {
        MdmActive = mdmActive,
        Orphaned = orphaned,
        Mode = mode,
        UserEmail = cleanEmail,
        OsLoginEnabled = osLogin
      };

      if (osLogin && !IsValidEmail(cleanEmail)) {
        res.Ok = false;
        res.Summary = "Please enter a valid work email (e.g. name@company.com) to enable OS Login (npIDP) binding.";
        return res;
      }

      string finalEmail = IsValidEmail(cleanEmail) ? cleanEmail : (Environment.UserName + "@" + TenantSlug + ".local");
      string displayName = IsValidEmail(cleanEmail) ? FriendlyNameFromEmail(cleanEmail, Environment.UserName) : Environment.UserName;
      string enrolledVia = IsValidEmail(cleanEmail) ? (osLogin ? "email+oslogin" : "email") : "account-id";

      var targets = BuildTargets(cleanServer, lanOverride);
      if (dryOnly) {
        string first = targets.Count > 0 ? targets[0].ConnectUrl : "";
        res.Ok = true;
        res.UsedUrl = first;
        res.Summary = "DRY-RUN OK | Host=" + host + " Email=" + finalEmail + " OSLogin=" + osLogin + " Target=" + first;
        WriteLog(res.Summary);
        return res;
      }

      string json = "{"
        + "\\"enrollment_token\\":\\"" + Esc(DefaultToken) + "\\","
        + "\\"account_id\\":\\"" + Esc(accountOrToken) + "\\","
        + "\\"group_name\\":\\"" + Esc(groupName) + "\\","
        + "\\"hostname\\":\\"" + Esc(host) + "\\","
        + "\\"display_name\\":\\"" + Esc(displayName) + "\\","
        + "\\"user_email\\":\\"" + Esc(finalEmail) + "\\","
        + "\\"os_login_enabled\\":" + (osLogin ? "true" : "false") + ","
        + "\\"enrolled_via\\":\\"" + Esc(enrolledVia) + "\\","
        + "\\"agent_version\\":\\"5.2.0\\","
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
      ServicePointManager.Expect100Continue = false;
      string lastErr = "No reachable server endpoint.";
      string respBody = "";
      foreach (var t in targets) {
        try {
          string finalBase;
          string endpoint = StripSlash(t.ConnectUrl) + "/api/agent/enroll";
          WriteLog("Connecting to " + endpoint + " (Email=" + finalEmail + ", OSLogin=" + osLogin + ")...");
          respBody = PostJsonFollowRedirect(endpoint, t.HostHeader, json, out finalBase);
          res.Ok = true;
          res.UsedUrl = StripSlash(finalBase.Replace("/api/agent/enroll", ""));
          res.IdpSynced = ExtractJsonBool(respBody, "idp_synced", false);
          res.UserEmail = ExtractJsonValue(respBody, "user_email");
          if (string.IsNullOrEmpty(res.UserEmail)) res.UserEmail = finalEmail;
          break;
        } catch (Exception ex) {
          lastErr = t.ConnectUrl + " -> " + ex.Message;
          WriteLog("Attempt failed: " + lastErr);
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
          + "\\"user_email\\":\\"" + Esc(res.UserEmail) + "\\","
          + "\\"os_login_enabled\\":" + (osLogin ? "true" : "false") + ","
          + "\\"server_url\\":\\"" + Esc(cleanServer) + "\\","
          + "\\"connected_url\\":\\"" + Esc(res.UsedUrl) + "\\","
          + "\\"hostname\\":\\"" + Esc(host) + "\\","
          + "\\"last_checkin\\":\\"" + Esc(DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss")) + "\\""
          + "}";
        File.WriteAllText(Path.Combine(dir, "agent-config.json"), cfg, Encoding.UTF8);

        string runCmd = "\\"" + destExe + "\\" /silent";
        if (IsValidEmail(res.UserEmail)) runCmd += " /email \\"" + res.UserEmail + "\\"";
        if (osLogin) runCmd += " /oslogin 1";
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
        WriteLog("ENROLLED OK: " + host + " (" + res.UserEmail + ") via " + res.UsedUrl + " | OSLogin=" + osLogin + " | Hook=" + res.HookScope);
      } catch (Exception ex) {
        res.Summary = "Enrolled OK (local persistence note: " + ex.Message + ")";
        WriteLog(res.Summary);
      }
      return res;
    }
  }

  class AgentForm : Form {
    Label lblStatus, lblQrPreview, lblLastSync;
    TextBox txtEmail, txtAccount, txtServer, txtGroup, txtDevice, txtJsonPath;
    ComboBox cmbNameMode;
    CheckBox chkOsLogin, chkDual;
    TabControl tabs;
    Label lblLog;
    Button btnRegister, btnBrowse, btnValidate, btnSyncNow, btnOpenLog, btnUninstall;
    string lanOverride = "";
    bool qrValidated = false;
    bool enrollBusy = false;

    public AgentForm() {
      Text = "npsuremdm Windows Agent v5.2.1";
      ClientSize = new Size(504, 640);
      FormBorderStyle = FormBorderStyle.FixedDialog;
      MaximizeBox = false;
      StartPosition = FormStartPosition.CenterScreen;
      BackColor = Color.FromArgb(248, 250, 252);
      Font = new Font("Segoe UI", 9.25f);

      var header = new Panel { Dock = DockStyle.Top, Height = 76, BackColor = Color.FromArgb(15, 23, 42) };
      var badge = new Panel { Location = new Point(16, 18), Size = new Size(38, 38), BackColor = Color.FromArgb(67, 56, 202) };
      var badgeTxt = new Label { Text = "NP", ForeColor = Color.White, Font = new Font("Segoe UI", 12f, FontStyle.Bold), Dock = DockStyle.Fill, TextAlign = ContentAlignment.MiddleCenter };
      badge.Controls.Add(badgeTxt);
      var title = new Label { Text = "npsuremdm Agent v5.2.1", ForeColor = Color.White, Font = new Font("Segoe UI", 12.5f, FontStyle.Bold), Location = new Point(64, 15), AutoSize = true };
      var sub = new Label { Text = AgentCore.TenantName + "  (" + AgentCore.TenantSlug + ".npsuremdm.io)", ForeColor = Color.FromArgb(148, 163, 184), Font = new Font("Segoe UI", 8.5f), Location = new Point(65, 42), Size = new Size(305, 18) };
      lblStatus = new Label { Text = "● Ready", ForeColor = Color.FromArgb(52, 211, 153), Font = new Font("Segoe UI", 9f, FontStyle.Bold), Location = new Point(374, 26), Size = new Size(116, 22), TextAlign = ContentAlignment.MiddleRight };
      header.Controls.AddRange(new Control[] { badge, title, sub, lblStatus });
      Controls.Add(header);

      tabs = new TabControl { Location = new Point(18, 88), Size = new Size(468, 298) };
      var tabAcct = new TabPage("  Enroll with Email / Account ID  ") { BackColor = Color.White };
      var tabQr = new TabPage("  Enroll with QR / Config  ") { BackColor = Color.White };

      // TAB 1: User Email + Account ID
      int y = 12;
      tabAcct.Controls.Add(MakeLbl("User Email (Registration & npIDP OS Login)", 14, y));
      txtEmail = new TextBox { Text = AgentCore.DefaultUserEmail, Location = new Point(14, y + 19), Size = new Size(430, 25) };
      tabAcct.Controls.Add(txtEmail);

      y += 52;
      tabAcct.Controls.Add(MakeLbl("Account ID / Enrollment Token", 14, y));
      txtAccount = new TextBox { Text = AgentCore.DefaultAccountId, Location = new Point(14, y + 19), Size = new Size(430, 25) };
      tabAcct.Controls.Add(txtAccount);

      y += 52;
      tabAcct.Controls.Add(MakeLbl("Server Path (HTTPS)", 14, y));
      txtServer = new TextBox { Text = AgentCore.DefaultServerUrl, Location = new Point(14, y + 19), Size = new Size(430, 25) };
      tabAcct.Controls.Add(txtServer);

      y += 52;
      tabAcct.Controls.Add(MakeLbl("Target Group", 14, y));
      txtGroup = new TextBox { Text = AgentCore.DefaultGroup, Location = new Point(14, y + 19), Size = new Size(206, 25) };
      tabAcct.Controls.Add(txtGroup);

      tabAcct.Controls.Add(MakeLbl("Device Naming", 232, y));
      cmbNameMode = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Location = new Point(232, y + 19), Size = new Size(212, 25) };
      cmbNameMode.Items.AddRange(new object[] { "Hostname", "Serial Number", "Custom Name" });
      cmbNameMode.SelectedItem = AgentCore.DefaultNameMode;
      if (cmbNameMode.SelectedIndex < 0) cmbNameMode.SelectedIndex = 0;
      cmbNameMode.SelectedIndexChanged += delegate { ApplyNameMode(); };
      tabAcct.Controls.Add(cmbNameMode);

      y += 52;
      tabAcct.Controls.Add(MakeLbl("Device Name", 14, y));
      txtDevice = new TextBox { Text = Environment.MachineName, Location = new Point(14, y + 19), Size = new Size(430, 25) };
      tabAcct.Controls.Add(txtDevice);

      // TAB 2: QR / Config JSON
      tabQr.Controls.Add(MakeLbl("Enrollment Config File (.json exported from QR card)", 14, 16));
      txtJsonPath = new TextBox { Location = new Point(14, 37), Size = new Size(332, 25), ReadOnly = true, BackColor = Color.FromArgb(248, 250, 252) };
      tabQr.Controls.Add(txtJsonPath);

      btnBrowse = new Button { Text = "Browse...", Location = new Point(354, 36), Size = new Size(90, 27), FlatStyle = FlatStyle.Flat, Cursor = Cursors.Hand };
      btnBrowse.Click += delegate { BrowseJsonConfig(); };
      tabQr.Controls.Add(btnBrowse);

      btnValidate = new Button { Text = "Validate Config", Location = new Point(14, 72), Size = new Size(146, 30), BackColor = Color.FromArgb(15, 23, 42), ForeColor = Color.White, FlatStyle = FlatStyle.Flat, Cursor = Cursors.Hand };
      btnValidate.FlatAppearance.BorderSize = 0;
      btnValidate.Click += delegate { ValidateJsonConfig(); };
      tabQr.Controls.Add(btnValidate);

      lblQrPreview = new Label { Location = new Point(14, 116), Size = new Size(430, 128), BackColor = Color.FromArgb(241, 245, 249), ForeColor = Color.FromArgb(51, 65, 85), BorderStyle = BorderStyle.FixedSingle, Padding = new Padding(8), Text = "Select the npsuremdm-enroll-*.json file downloaded from your console QR card, then click Validate Config before registering." };
      tabQr.Controls.Add(lblQrPreview);

      tabs.TabPages.Add(tabAcct);
      tabs.TabPages.Add(tabQr);
      Controls.Add(tabs);

      chkOsLogin = new CheckBox { Text = "Enable OS Login Binding (npIDP User Sign-In Ready)", Checked = AgentCore.DefaultOsLogin, Location = new Point(20, 396), AutoSize = true, ForeColor = Color.FromArgb(30, 41, 59), Font = new Font("Segoe UI", 9f, FontStyle.Bold) };
      Controls.Add(chkOsLogin);

      chkDual = new CheckBox { Text = "Enable Windows Dual Enrollment (Agent + OS MDM Channel)", Checked = AgentCore.DefaultDual, Location = new Point(20, 421), AutoSize = true, ForeColor = Color.FromArgb(51, 65, 85) };
      Controls.Add(chkDual);

      btnRegister = new Button { Text = "Register && Install Agent", UseMnemonic = false, Location = new Point(18, 452), Size = new Size(304, 40), BackColor = Color.FromArgb(67, 56, 202), ForeColor = Color.White, FlatStyle = FlatStyle.Flat, Font = new Font("Segoe UI", 9.75f, FontStyle.Bold), Cursor = Cursors.Hand };
      btnRegister.FlatAppearance.BorderSize = 0;
      btnRegister.Click += delegate { DoEnroll(); };
      Controls.Add(btnRegister);

      btnSyncNow = new Button { Text = "Check-In Now", Location = new Point(330, 452), Size = new Size(156, 40), BackColor = Color.White, ForeColor = Color.FromArgb(15, 23, 42), FlatStyle = FlatStyle.Flat, Font = new Font("Segoe UI", 9.25f, FontStyle.Bold), Cursor = Cursors.Hand };
      btnSyncNow.Click += delegate { DoEnroll(); };
      Controls.Add(btnSyncNow);

      lblLastSync = new Label { Location = new Point(18, 500), Size = new Size(468, 18), ForeColor = Color.FromArgb(100, 116, 139), Font = new Font("Segoe UI", 8.25f), Text = "Last Check-In: Not enrolled in " + AgentCore.TenantSlug + " yet" };
      Controls.Add(lblLastSync);

      lblLog = new Label { Location = new Point(18, 522), Size = new Size(468, 66), BackColor = Color.FromArgb(241, 245, 249), ForeColor = Color.FromArgb(51, 65, 85), BorderStyle = BorderStyle.FixedSingle, Padding = new Padding(8), Text = "Enter your work email (e.g. nitin@company.com) and click Register & Install Agent. Calls run in background so the UI stays responsive." };
      Controls.Add(lblLog);

      btnOpenLog = new Button { Text = "Open Log", Location = new Point(18, 598), Size = new Size(118, 30), FlatStyle = FlatStyle.Flat, Cursor = Cursors.Hand };
      btnOpenLog.Click += delegate { try { Process.Start("notepad.exe", AgentCore.GetLogPath()); } catch {} };
      Controls.Add(btnOpenLog);

      btnUninstall = new Button { Text = "Uninstall Agent", Location = new Point(368, 598), Size = new Size(118, 30), FlatStyle = FlatStyle.Flat, ForeColor = Color.FromArgb(185, 28, 28), Cursor = Cursors.Hand };
      btnUninstall.Click += delegate {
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
          string savedSlug = AgentCore.ExtractJsonValue(c, "tenant_slug");
          string last = AgentCore.ExtractJsonValue(c, "last_checkin");
          string used = AgentCore.ExtractJsonValue(c, "connected_url");
          string savedEmail = AgentCore.ExtractJsonValue(c, "user_email");
          bool savedOsLogin = AgentCore.ExtractJsonBool(c, "os_login_enabled", AgentCore.DefaultOsLogin);
          if (!string.IsNullOrEmpty(savedSlug) && !string.Equals(savedSlug, AgentCore.TenantSlug, StringComparison.OrdinalIgnoreCase)) {
            lblStatus.Text = "● New Tenant";
            lblStatus.ForeColor = Color.FromArgb(251, 191, 36);
            lblLastSync.Text = "Previous Install: " + last + " | Tenant: " + savedSlug + " (" + used + ")";
            lblLog.Text = "Cached config belongs to '" + savedSlug + "'. Enter your work email above and click Register & Install Agent to switch this laptop to '" + AgentCore.TenantSlug + "'.";
          } else if (!string.IsNullOrEmpty(last)) {
            if (string.IsNullOrEmpty(txtEmail.Text) && AgentCore.IsValidEmail(savedEmail)) txtEmail.Text = savedEmail;
            chkOsLogin.Checked = savedOsLogin;
            lblStatus.Text = "● Online";
            lblLastSync.Text = "Last Check-In: " + last + " | Tenant: " + AgentCore.TenantSlug + (savedEmail.Length > 0 ? " | " + savedEmail : "");
            lblLog.Text = "Device is enrolled in " + AgentCore.TenantSlug + " (" + used + "). Click 'Check-In Now' anytime to send a fresh heartbeat.";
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
        string em = AgentCore.ExtractJsonValue(raw, "default_user_email");
        bool osl = AgentCore.ExtractJsonBool(raw, "os_login_enabled", chkOsLogin.Checked);
        if (string.IsNullOrEmpty(acct) && string.IsNullOrEmpty(tok)) {
          lblQrPreview.Text = "VALIDATION FAILED: Missing account_id / enrollment_token in file.";
          return;
        }
        txtAccount.Text = !string.IsNullOrEmpty(acct) ? acct : tok;
        if (!string.IsNullOrEmpty(srv)) txtServer.Text = AgentCore.NormalizeServerUrl(srv);
        if (!string.IsNullOrEmpty(grp)) txtGroup.Text = grp;
        if (!string.IsNullOrEmpty(em)) txtEmail.Text = em;
        chkOsLogin.Checked = osl;
        lanOverride = lan;
        qrValidated = true;
        lblQrPreview.Text = "VALIDATED OK" + Environment.NewLine + "Account ID: " + txtAccount.Text + Environment.NewLine + "Server: " + txtServer.Text + Environment.NewLine + "Group: " + txtGroup.Text + (em.Length > 0 ? Environment.NewLine + "Email: " + em : "");
        lblLog.Text = "QR/JSON config validated. Click 'Register & Install Agent' to complete enrollment.";
      } catch (Exception ex) {
        qrValidated = false;
        lblQrPreview.Text = "Invalid JSON config: " + ex.Message;
      }
    }

    void SetBusy(bool busy, string statusText, Color statusColor) {
      enrollBusy = busy;
      btnRegister.Enabled = !busy;
      btnSyncNow.Enabled = !busy;
      btnUninstall.Enabled = !busy;
      lblStatus.Text = statusText;
      lblStatus.ForeColor = statusColor;
    }

    void DoEnroll() {
      if (enrollBusy) return;
      if (tabs.SelectedIndex == 1 && !qrValidated && !string.IsNullOrWhiteSpace(txtJsonPath.Text)) {
        ValidateJsonConfig();
        if (!qrValidated) return;
      }

      string userEmail = txtEmail.Text.Trim();
      bool osLogin = chkOsLogin.Checked;
      if (osLogin && !AgentCore.IsValidEmail(userEmail)) {
        tabs.SelectedIndex = 0;
        txtEmail.Focus();
        lblLog.Text = "Work email required: enter a valid email (e.g. name@company.com) to bind OS Login (npIDP), or uncheck OS Login Binding.";
        MessageBox.Show("Please enter a valid work email address (e.g. nitin.parmar@company.com) to register this device and enable OS Login (npIDP) binding.", "User Email Required", MessageBoxButtons.OK, MessageBoxIcon.Warning);
        return;
      }

      string srvUrl = AgentCore.NormalizeServerUrl(txtServer.Text);
      txtServer.Text = srvUrl;
      string acct = txtAccount.Text.Trim();
      string grp = txtGroup.Text.Trim();
      string dev = txtDevice.Text.Trim();
      string lan = lanOverride;
      bool dual = chkDual.Checked;

      SetBusy(true, "● Enrolling...", Color.FromArgb(251, 191, 36));
      lblLog.Text = "Connecting to " + srvUrl + " as " + (userEmail.Length > 0 ? userEmail : "device") + "...";

      ThreadPool.QueueUserWorkItem(delegate {
        EnrollResult res = null;
        try {
          res = AgentCore.EnrollAndInstall(srvUrl, lan, acct, grp, dev, userEmail, osLogin, dual, false);
        } catch (Exception ex) {
          res = new EnrollResult { Ok = false, Summary = ex.Message };
        }

        if (IsDisposed || !IsHandleCreated) return;
        try {
          BeginInvoke((MethodInvoker)delegate {
            try {
              if (res != null && res.Ok) {
                SetBusy(false, "● Online", Color.FromArgb(52, 211, 153));
                lblLastSync.Text = "Last Check-In: " + DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + " | Tenant: " + AgentCore.TenantSlug + " | " + res.UserEmail;
                lblLog.Text = "SUCCESS! Enrolled " + dev + " for " + res.UserEmail + (res.OsLoginEnabled ? " [OS Login Ready]" : "") + Environment.NewLine + "Server: " + res.UsedUrl + "  |  Startup: " + (res.HookScope ?? "HKCU");
                string msg = "Device enrolled successfully and is now Online in your npsuremdm console!\\n\\nDevice: " + dev + "\\nTenant: " + AgentCore.TenantSlug + "\\nUser Email: " + res.UserEmail + "\\nMode: " + res.Mode;
                if (res.OsLoginEnabled) {
                  msg += "\\nOS Login (npIDP): Ready & synced to directory" + (res.IdpSynced ? " (OK)" : "") + "\\n\\nNote: Physical Windows lock-screen replacement requires the signed Credential Provider DLL module.";
                }
                MessageBox.Show(msg, "npsuremdm Agent v5.2", MessageBoxButtons.OK, MessageBoxIcon.Information);
              } else {
                string errText = res != null ? res.Summary : "Unknown enrollment error.";
                SetBusy(false, "● Offline", Color.FromArgb(248, 113, 113));
                lblLog.Text = "FAILED: " + errText;
                MessageBox.Show("Could not enroll with your npsuremdm server:\\n\\n" + errText + "\\n\\nCheck Server Path (" + srvUrl + ") and internet access, then try again.", "Enrollment Error", MessageBoxButtons.OK, MessageBoxIcon.Error);
              }
            } catch {
              SetBusy(false, "● Offline", Color.FromArgb(248, 113, 113));
            }
          });
        } catch {}
      });
    }
  }

  class Program {
    [STAThread]
    static int Main(string[] args) {
      bool silent = false; bool dry = false; bool uninstall = false;
      bool dual = AgentCore.DefaultDual;
      bool osLogin = AgentCore.DefaultOsLogin;
      string server = AgentCore.DefaultServerUrl;
      string account = AgentCore.DefaultAccountId;
      string group = AgentCore.DefaultGroup;
      string email = AgentCore.DefaultUserEmail;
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
        else if (a.Equals("/email", StringComparison.OrdinalIgnoreCase) && i + 1 < args.Length) email = args[++i];
        else if (a.Equals("/oslogin", StringComparison.OrdinalIgnoreCase) && i + 1 < args.Length) osLogin = (args[++i] != "0" && !args[i].Equals("false", StringComparison.OrdinalIgnoreCase));
        else if (a.Equals("/dual", StringComparison.OrdinalIgnoreCase) && i + 1 < args.Length) dual = (args[++i] != "0" && !args[i].Equals("false", StringComparison.OrdinalIgnoreCase));
      }

      if (uninstall) { AgentCore.Uninstall(); return 0; }
      if (dry) { var r = AgentCore.EnrollAndInstall(server, "", account, group, devName, email, osLogin, dual, true); return r.Ok ? 0 : 1; }
      if (silent) { var r = AgentCore.EnrollAndInstall(server, "", account, group, devName, email, osLogin && AgentCore.IsValidEmail(email), dual, false); return r.Ok ? 0 : 1; }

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
