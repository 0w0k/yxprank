using System.IO;
using System.Diagnostics;
using System.IO.MemoryMappedFiles;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace YxpRank;

internal static class Program
{
    [STAThread]
    static int Main(string[] args)
    {
        if (args.Length != 2 || !int.TryParse(args[0], out var pid) ||
            !args[1].StartsWith($@"Local\YxpRank-{pid}-", StringComparison.Ordinal)) return 1;
        try
        {
            Application.SetHighDpiMode(HighDpiMode.PerMonitorV2);
            Application.EnableVisualStyles();
            using var window = new Dock(Process.GetProcessById(pid), args[1]);
            Application.Run();
            return Environment.ExitCode;
        }
        catch (Exception ex) { Dock.Log(ex); return 1; }
    }
}

internal sealed class Dock : Form
{
    [StructLayout(LayoutKind.Sequential)]
    struct Rect { public int Left, Top, Right, Bottom; }
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr hwnd, out Rect rect);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hwnd);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);

    const int Slot = 8192;
    static readonly string Cache = Path.Combine(Environment.GetFolderPath(
        Environment.SpecialFolder.LocalApplicationData), "YxpRank");
    readonly Process owner;
    readonly Mutex gate;
    readonly MemoryMappedFile map;
    readonly MemoryMappedViewAccessor view;
    readonly byte[] buffer = new byte[Slot];
    readonly WebView2 browser = new() { Dock = DockStyle.Fill };
    readonly System.Windows.Forms.Timer timer = new() { Interval = 100 };
    readonly Uri page = new("https://rank.localhost/index.html");
    string sent = "";
    byte[]? pending;
    bool ready, compact;
    protected override bool ShowWithoutActivation => true;

    public Dock(Process process, string name)
    {
        owner = process;
        gate = Mutex.OpenExisting(name + "-lock");
        map = MemoryMappedFile.OpenExisting(name);
        view = map.CreateViewAccessor();
        FormBorderStyle = FormBorderStyle.None;
        ShowInTaskbar = false;
        Text = "yxprank · 弈仙牌入门助手";
        TopMost = true;
        Controls.Add(browser);
        _ = Handle;
        timer.Tick += TickDock;
        timer.Start();
        StartBrowser();
    }

    static internal void Log(Exception ex)
    {
        Directory.CreateDirectory(Cache);
        File.WriteAllText(Path.Combine(Cache, "last-error.txt"), ex.ToString());
    }

    async void StartBrowser()
    {
        try
        {
            var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Cache, "WebView"));
            if (IsDisposed) return;
            await browser.EnsureCoreWebView2Async(env);
            var core = browser.CoreWebView2;
            core.SetVirtualHostNameToFolderMapping(page.Host, Path.Combine(AppContext.BaseDirectory, "page"),
                CoreWebView2HostResourceAccessKind.DenyCors);
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.AreHostObjectsAllowed = false;
            core.NewWindowRequested += (_, e) => e.Handled = true;
            core.NavigationStarting += (_, e) => {
                if (new Uri(e.Uri) != page) { e.Cancel = true; return; }
                ready = compact = false;
                sent = "";
            };
            core.NavigationCompleted += (_, e) => {
                if (!e.IsSuccess) Fail(new IOException(e.WebErrorStatus.ToString()));
            };
            core.WebMessageReceived += (sender, e) => {
                if (new Uri(e.Source) != page) return;
                using var doc = JsonDocument.Parse(e.WebMessageAsJson);
                var msg = doc.RootElement;
                if (msg.TryGetProperty("ready", out _)) ready = true;
                if (msg.TryGetProperty("compact", out var fold)) compact = fold.GetBoolean();
                if (msg.TryGetProperty("choices", out _) && msg.TryGetProperty("key", out _))
                {
                    var bytes = Encoding.UTF8.GetBytes(e.WebMessageAsJson + "\0");
                    if (bytes.Length <= Slot) pending = bytes;
                }
            };
            core.Navigate(page.AbsoluteUri);
        }
        catch (Exception ex) { Fail(ex); }
    }

    void Fail(Exception ex)
    {
        Log(ex);
        Environment.ExitCode = 1;
        Application.ExitThread();
    }

    void TickDock(object? sender, EventArgs args)
    {
        try
        {
            if (owner.HasExited) { Application.ExitThread(); return; }
            try { if (!gate.WaitOne(0)) return; }
            catch (AbandonedMutexException) { /* acquired */ }
            long time;
            try
            {
                time = view.ReadInt64(0);
                view.ReadArray(8, buffer, 0, Slot);
                if (pending != null) { view.WriteArray(8 + Slot, pending, 0, pending.Length); pending = null; }
            }
            finally { gate.ReleaseMutex(); }
            if (Environment.TickCount64 - time > 10000) { Application.ExitThread(); return; }
            if (!ready) return;
            var input = Encoding.UTF8.GetString(buffer, 0, Array.IndexOf(buffer, (byte)0));
            if (sent != input)
            {
                browser.CoreWebView2.PostWebMessageAsJson(input);
                sent = input;
                if (input == "{}") compact = false;
            }
            GetWindowThreadProcessId(GetForegroundWindow(), out var focus);
            owner.Refresh();
            var game = owner.MainWindowHandle;
            if (input == "{}" || game == IntPtr.Zero || IsIconic(game) ||
                (focus != owner.Id && focus != Environment.ProcessId) || !GetWindowRect(game, out var area))
            {
                if (Visible) Hide();
                return;
            }
            var screen = Screen.FromHandle(game).WorkingArea;
            var height = Math.Min(area.Bottom - area.Top, screen.Height);
            var y = Math.Clamp(area.Top, screen.Top, screen.Bottom - height);
            int width = (compact ? 34 : 408) * DeviceDpi / 96;
            int x = area.Right + width <= screen.Right ? area.Right : Math.Min(screen.Right, area.Right) - width;
            var bounds = new Rectangle(Math.Max(screen.Left, x), y, width, height);
            if (Bounds != bounds) Bounds = bounds;
            if (!Visible) Show();
        }
        catch (Exception ex) { Fail(ex); }
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing) { timer.Dispose(); view.Dispose(); map.Dispose(); gate.Dispose(); owner.Dispose(); }
        base.Dispose(disposing);
    }
}
