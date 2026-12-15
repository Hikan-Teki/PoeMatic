using System;
using System.ComponentModel;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace PoeMatic
{
    internal static class Program
    {
        [STAThread]
        private static void Main(string[] arguments)
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            var app = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "app");
            var profile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "PoeMatic", "WebView2");

            using (var window = new CompanionWindow())
            {
                window.Shown += async (sender, args) =>
                {
                    try
                    {
                        await window.InitializeAsync(app, profile, arguments);
                    }
                    catch (Exception ex)
                    {
                        if (window.IsDisposed) return;
                        var guidance = Localize(
                            "ZIP dosyasını tümüyle çıkart ve Microsoft Edge WebView2 Runtime kurulumunu kontrol et.",
                            "Extract the complete ZIP and check that Microsoft Edge WebView2 Runtime is installed.");
                        MessageBox.Show(window, guidance + "\n\n" + ex.Message,
                            window.Text, MessageBoxButtons.OK, MessageBoxIcon.Error);
                        window.Close();
                    }
                };
                Application.Run(window);
            }
        }

        internal static string Localize(string tr, string en) =>
            CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "tr" ? tr : en;
    }

    internal sealed class CompanionWindow : Form
    {
        private const int WmHotkey = 0x0312, HotkeyId = 1;
        private const uint CtrlShiftNoRepeat = 0x0002 | 0x0004 | 0x4000;
        private const string Host = "poematic.local";
        private const string Origin = "https://" + Host;
        private readonly WebView2 view;
        private readonly Label notice;
        private readonly Func<string, string> selectExportPath;
        private readonly CharacterSession account = new CharacterSession();
        private CancellationTokenSource companion;
        private bool detached;
        private bool registered, mini, wasMaximized;
        private Rectangle previousBounds;

        [DllImport("user32.dll")]
        private static extern bool RegisterHotKey(IntPtr handle, int id, uint modifiers, uint key);

        [DllImport("user32.dll")]
        private static extern bool UnregisterHotKey(IntPtr handle, int id);

        internal CompanionWindow(Func<string, string> selectExportPath = null)
        {
            this.selectExportPath = selectExportPath ?? SelectExportPath;
            Text = "PoeMatic";
            Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            BackColor = Color.FromArgb(16, 20, 24);
            StartPosition = FormStartPosition.Manual;
            view = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = BackColor, AllowExternalDrop = false };
            notice = new Label
            {
                Dock = DockStyle.Top, Visible = false, ForeColor = Color.White, BackColor = Color.FromArgb(104, 50, 12),
                Height = 42, Padding = new Padding(6), TextAlign = ContentAlignment.MiddleLeft
            };
            Controls.Add(view);
            Controls.Add(notice);
            var area = Screen.FromPoint(Cursor.Position).WorkingArea;
            Location = area.Location;
            var size = SizeFromClientSize(LogicalToDeviceUnits(new Size(1280, 850)));
            Bounds = Fit(area, new Rectangle(area.Left + (area.Width - size.Width) / 2,
                area.Top + (area.Height - size.Height) / 2, size.Width, size.Height));
        }

        private async void FollowCompanion(CoreWebView2 core, string documents, string[] arguments)
        {
            if (detached) return;
            CompanionFeed feed;
            try { feed = CompanionFeed.Open(documents, arguments); }
            catch (InvalidDataException)
            {
                Warn(Program.Localize("Kısayoldaki dosya adlarını kontrol et.",
                    "Check the file names in the shortcut."));
                return;
            }
            if (feed == null) return;
            companion?.Cancel();
            using (var source = new CancellationTokenSource())
            {
                companion = source;
                try
                {
                    while (!source.IsCancellationRequested)
                    {
                        var message = await Task.Run(feed.Poll, source.Token);
                        if (source.IsCancellationRequested || IsDisposed || !IsApp(core.Source)) return;
                        if (message != null) core.PostWebMessageAsJson(message);
                        await Task.Delay(feed.Delay, source.Token);
                    }
                }
                catch (OperationCanceledException) when (source.IsCancellationRequested) { }
                catch (Exception)
                {
                    if (!source.IsCancellationRequested && !IsDisposed)
                        Warn(Program.Localize("Yerel dosya takibi durdu. Kısayolu yeniden aç.",
                            "Local file refresh stopped. Reopen the shortcut."));
                }
                finally { if (companion == source) companion = null; }
            }
        }

        internal async Task InitializeAsync(string app, string profile, string[] arguments = null, string documents = null)
        {
            var index = Path.Combine(app, "index.html");
            if (!File.Exists(index)) throw new FileNotFoundException(index);
            var environment = await CoreWebView2Environment.CreateAsync(userDataFolder: profile);
            if (IsDisposed) return;
            await view.EnsureCoreWebView2Async(environment);
            if (IsDisposed) return;
            var core = view.CoreWebView2;
            core.SetVirtualHostNameToFolderMapping(Host, app, CoreWebView2HostResourceAccessKind.Deny);
            core.Settings.AreHostObjectsAllowed = false;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.AreBrowserAcceleratorKeysEnabled = false;
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.IsPasswordAutosaveEnabled = false;
            core.Settings.IsGeneralAutofillEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.NavigationStarting += (s, e) =>
            {
                e.Cancel = !IsApp(e.Uri);
                if (!e.Cancel) companion?.Cancel();
            };
            core.FrameNavigationStarting += (s, e) => e.Cancel = true;
            core.LaunchingExternalUriScheme += (s, e) => e.Cancel = true;
            core.NewWindowRequested += OpenExternal;
            core.DownloadStarting += SaveExport;
            core.WebMessageReceived += async (s, e) =>
            {
                if (!IsApp(e.Source) || !IsApp(core.Source) || e.WebMessageAsJson.Length > 2048 ||
                    !e.WebMessageAsJson.StartsWith("\"", StringComparison.Ordinal)) return;
                var command = e.TryGetWebMessageAsString();
                if (command == "toggle-mini") { ToggleMini(); return; }
                if (command == "companion-stop") { detached = true; companion?.Cancel(); return; }
                var response = await account.HandleAsync(command);
                if (response != null && !IsDisposed && IsApp(core.Source)) core.PostWebMessageAsJson(response);
            };
            core.NavigationCompleted += (s, e) =>
            {
                if (e.IsSuccess && IsApp(core.Source))
                {
                    SendMode();
                    FollowCompanion(core, documents ?? Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), arguments);
                }
                else if (e.WebErrorStatus != CoreWebView2WebErrorStatus.OperationCanceled)
                    Warn(Program.Localize("Rehber yüklenemedi.", "The guide could not load.") + " " + e.WebErrorStatus);
            };
            core.Navigate(Origin + "/index.html");
        }

        internal static bool IsApp(string location) =>
            Uri.TryCreate(location, UriKind.Absolute, out var uri) && uri.Scheme == Uri.UriSchemeHttps
            && uri.Host == Host && uri.IsDefaultPort && uri.UserInfo.Length == 0
            && (uri.AbsolutePath == "/index.html" || uri.AbsolutePath == "/");

        internal static bool IsExternal(string location) =>
            Uri.TryCreate(location, UriKind.Absolute, out var uri) && uri.Scheme == Uri.UriSchemeHttps
            && uri.Host.Length > 0 && uri.Host != Host && uri.UserInfo.Length == 0;

        private void OpenExternal(object sender, CoreWebView2NewWindowRequestedEventArgs e)
        {
            e.Handled = true;
            if (!e.IsUserInitiated || !IsApp(view.Source.AbsoluteUri) || !IsExternal(e.Uri)) return;
            try
            {
                using (Process.Start(new ProcessStartInfo(e.Uri) { UseShellExecute = true })) { }
            }
            catch (Win32Exception ex)
            {
                Warn(Program.Localize("Tarayıcı açılamadı.", "Could not open browser.") + " " + ex.Message);
            }
        }

        private async void SaveExport(object sender, CoreWebView2DownloadStartingEventArgs e)
        {
            e.Handled = true;
            e.Cancel = true;
            if (!IsApp(view.Source.AbsoluteUri) ||
                !e.DownloadOperation.Uri.StartsWith("blob:" + Origin + "/", StringComparison.Ordinal)) return;

            // A modal dialog must run outside WebView2's synchronous event callback.
            using (e.GetDeferral())
            {
                await Task.Yield();
                if (IsDisposed) return;
                try
                {
                    var name = Path.GetFileName(e.ResultFilePath);
                    var extension = Path.GetExtension(name).ToLowerInvariant();
                    if (extension != ".json" && extension != ".build") return;
                    var path = selectExportPath(name);
                    if (path == null) return;
                    if (!string.Equals(Path.GetExtension(path), extension, StringComparison.OrdinalIgnoreCase))
                    {
                        Warn(Program.Localize("Dosya uzantısını koru. ", "Keep the file extension. ") + extension);
                        return;
                    }
                    e.ResultFilePath = path;
                    e.Cancel = false;
                }
                catch (Exception ex)
                {
                    Warn(Program.Localize("Dışa aktarılamadı.", "Could not export.") + " " + ex.Message);
                }
            }
        }

        private string SelectExportPath(string fileName)
        {
            var build = fileName.EndsWith(".build", StringComparison.OrdinalIgnoreCase);
            using (var dialog = new SaveFileDialog
            {
                FileName = fileName,
                DefaultExt = build ? "build" : "json",
                Filter = build ? "PoE 2 (*.build)|*.build" : "JSON (*.json)|*.json",
                RestoreDirectory = true
            })
                return dialog.ShowDialog(this) == DialogResult.OK ? dialog.FileName : null;
        }

        private void Warn(string text)
        {
            notice.Text = text;
            notice.Visible = true;
        }

        private void SendMode() =>
            view.CoreWebView2.PostWebMessageAsJson(mini ? "{\"mini\":true}" : "{\"mini\":false}");

        internal static Rectangle Fit(Rectangle area, Rectangle desired)
        {
            var width = Math.Min(area.Width, desired.Width);
            var height = Math.Min(area.Height, desired.Height);
            return new Rectangle(Math.Max(area.Left, Math.Min(desired.Left, area.Right - width)),
                Math.Max(area.Top, Math.Min(desired.Top, area.Bottom - height)), width, height);
        }

        private void ToggleMini()
        {
            var area = Screen.FromControl(this).WorkingArea;
            mini = !mini;
            if (mini)
            {
                wasMaximized = WindowState == FormWindowState.Maximized;
                previousBounds = wasMaximized ? RestoreBounds : Bounds;
                WindowState = FormWindowState.Normal;
                var size = SizeFromClientSize(LogicalToDeviceUnits(new Size(390, 630)));
                Bounds = Fit(area, new Rectangle(area.Right - size.Width - 16, area.Top + 16, size.Width, size.Height));
            }
            else
            {
                WindowState = FormWindowState.Normal;
                Bounds = Fit(Screen.FromRectangle(previousBounds).WorkingArea, previousBounds);
                if (wasMaximized) WindowState = FormWindowState.Maximized;
            }
            TopMost = mini;
            SendMode();
        }

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            registered = RegisterHotKey(Handle, HotkeyId, CtrlShiftNoRepeat, (uint)Keys.Space);
            if (!registered) Warn(Program.Localize(
                "Ctrl+Shift+Space kullanılamıyor. Görev çubuğunu kullanabilirsin.",
                "Ctrl+Shift+Space is unavailable. Use the taskbar instead."));
        }

        protected override void OnHandleDestroyed(EventArgs e)
        {
            if (registered) UnregisterHotKey(Handle, HotkeyId);
            base.OnHandleDestroyed(e);
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing)
            {
                companion?.Cancel();
                account.Dispose();
            }
            base.Dispose(disposing);
        }

        protected override void WndProc(ref Message message)
        {
            if (message.Msg == WmHotkey && message.WParam.ToInt32() == HotkeyId)
            {
                if (Visible && WindowState != FormWindowState.Minimized) Hide();
                else
                {
                    Show();
                    if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
                    Activate();
                }
                return;
            }
            base.WndProc(ref message);
        }
    }
}
