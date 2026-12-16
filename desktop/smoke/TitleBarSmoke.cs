using System.Drawing;
using System.Linq;
using System.Windows.Forms;
using Microsoft.Web.WebView2.WinForms;
using static PoeMatic.Smoke;

namespace PoeMatic
{
    // Exercise only the hidden test form. No pointer movement or keyboard input.
    internal static class TitleBarSmoke
    {
        internal static void CheckLayout(CompanionWindow form, bool compact)
        {
            var title = form.Controls.OfType<TitleBar>().Single();
            var browser = form.Controls.OfType<WebView2>().Single();
            var host = form.SyncHost;
            var grip = form.Padding.Left;
            Assert(title.Top == 0 && title.Height == title.Px(compact ? 30 : 34) && browser.Top >= title.Bottom &&
                browser.Left >= grip && browser.Right <= form.ClientSize.Width - grip &&
                browser.Bottom <= form.ClientSize.Height - grip, "WebView leaves room for title and resize grips");
            var surface = compact ? TitleBar.HudSurface : TitleBar.Surface;
            Assert(form.BackColor == surface && title.BackColor == surface && host.BackColor == surface &&
                browser.DefaultBackgroundColor == surface, "caption, resize area, optional sync and web host use one palette");
            Assert(host.Parent == title && host.Width >= title.Px(compact ? 110 : 70) &&
                host.Height >= title.Px(compact ? 23 : 27) &&
                host.Right < title.Controls["Minimize"].Left, "optional status host fits the caption");
            var middle = title.Height / 2;
            Assert(form.FrameHit(new Point(title.Left + title.Px(50), middle)) == 2 &&
                form.FrameHit(new Point(title.Left + title.Px(15), middle)) == 3,
                "native caption drag and system menu targets");
            foreach (var hit in new[] { TitleBar.Minimize, TitleBar.Maximize, TitleBar.Close })
            {
                var name = hit == TitleBar.Minimize ? "Minimize" : hit == TitleBar.Maximize ? "Maximize" : "Close";
                var control = title.Controls[name];
                Assert(control is Button && control.TabStop && !string.IsNullOrWhiteSpace(control.AccessibleName) &&
                    form.FrameHit(new Point(title.Left + control.Left + control.Width / 2, middle)) == hit,
                    name + " accessible button and native hit code");
            }
        }

        internal static void Check(CompanionWindow form)
        {
            var title = form.Controls.OfType<TitleBar>().Single();
            Assert(form.Icon != null && title.BackColor == Color.FromArgb(20, 18, 15) &&
                form.FormBorderStyle == FormBorderStyle.Sizable && form.ControlBox && form.MaximizeBox &&
                form.MinimizeBox, "dark caption and native shell frame");
            Assert(form.ClientSize == form.Size, "no extra system caption above the custom bar");
            Assert(!form.SyncHost.Visible, "optional status host starts collapsed");
            CheckLayout(form, false);
            int w = form.ClientSize.Width - 1, h = form.ClientSize.Height - 1;
            var hits = new[] { new Point(0, h / 2), new Point(w, h / 2), new Point(w / 2, 0),
                new Point(0, 0), new Point(w, 0), new Point(w / 2, h), new Point(0, h), new Point(w, h) };
            Assert(hits.Select(form.FrameHit).SequenceEqual(Enumerable.Range(10, 8)), "eight resize regions");
            Assert(form.FrameHit(new Point(w / 2, h / 2)) == 1, "web content remains interactive");
            var area = new Rectangle(-1920, 44, 1920, 1036);
            Assert(CompanionWindow.MaximizedClient(new Rectangle(-1928, 36, 1936, 1052), area) == area,
                "maximize respects taskbar on secondary monitor");
            var caption = title.Controls["Maximize"];
            var normal = caption.AccessibleName;
            title.UpdateMetrics(144, true, false);
            Assert(title.Height == 51 && caption.AccessibleName != normal, "150 percent DPI and restore label");
            title.UpdateMetrics(144, false, true);
            Assert(title.Height == 45 && title.BackColor == TitleBar.HudSurface, "150 percent DPI compact title bar");
            title.UpdateMetrics(form.DeviceDpi, false, false);
            using (var bitmap = new Bitmap(title.Width, title.Height))
            {
                title.Highlight(TitleBar.Close, 0);
                title.DrawToBitmap(bitmap, title.ClientRectangle);
                var button = title.Controls["Close"];
                button.DrawToBitmap(bitmap, button.Bounds);
                Assert(bitmap.GetPixel(title.Px(110), title.Px(10)).ToArgb() == TitleBar.Surface.ToArgb() &&
                    bitmap.GetPixel(button.Left + 2, 3).R > 100, "painted dark chrome and close hover color");
                title.Highlight(0, 0);
            }
            title.InvokeButton(TitleBar.Maximize);
            Assert(form.WindowState == FormWindowState.Maximized, "maximize command");
            title.InvokeButton(TitleBar.Maximize);
            Assert(form.WindowState == FormWindowState.Normal, "restore command");
            title.InvokeButton(TitleBar.Minimize);
            Assert(form.WindowState == FormWindowState.Minimized, "minimize command");
            form.WindowState = FormWindowState.Normal;
            bool closing = false;
            FormClosingEventHandler cancel = (s, e) => { closing = true; e.Cancel = true; };
            form.FormClosing += cancel;
            title.InvokeButton(TitleBar.Close);
            form.FormClosing -= cancel;
            Assert(closing && !form.IsDisposed, "close command respects FormClosing");
        }
    }
}
