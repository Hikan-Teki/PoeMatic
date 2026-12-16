using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Runtime.InteropServices;
using System.Windows.Forms;

namespace PoeMatic
{
    // Leave WS_CAPTION, WS_THICKFRAME and WS_SYSMENU in place. The shell keeps
    // its move/resize loop, taskbar, keyboard shortcuts and monitor snapping.
    internal sealed partial class CompanionWindow
    {
        private readonly TitleBar titleBar;
        internal Panel SyncHost => titleBar.SyncHost;
        private int pressed;

        [StructLayout(LayoutKind.Sequential)]
        private struct WindowRect { internal int Left, Top, Right, Bottom; }
        [StructLayout(LayoutKind.Sequential)]
        private struct Tracking { internal int Size, Flags; internal IntPtr Window; internal int HoverTime; }

        [DllImport("dwmapi.dll")]
        private static extern int DwmSetWindowAttribute(IntPtr hwnd, int id, ref int value, int size);
        [DllImport("user32.dll")]
        private static extern bool SetWindowPos(IntPtr hwnd, IntPtr after, int x, int y, int w, int h, uint flags);
        [DllImport("user32.dll")]
        private static extern bool IsZoomed(IntPtr hwnd);
        [DllImport("user32.dll")]
        private static extern bool TrackMouseEvent(ref Tracking tracking);

        private void InitializeFrame()
        {
            // Win10 has two versions of the immersive dark mode attribute.
            // Win11's optional border/caption colors are ignored on older builds.
            int dark = 1;
            if (DwmSetWindowAttribute(Handle, 20, ref dark, 4) != 0)
                DwmSetWindowAttribute(Handle, 19, ref dark, 4);
            UpdateFrameColors();
            SetWindowPos(Handle, IntPtr.Zero, 0, 0, 0, 0, 0x37); // FRAMECHANGED, no move/size/activate/z-order
            UpdateFrame();
        }

        private void UpdateFrameColors()
        {
            BackColor = mini ? TitleBar.HudSurface : TitleBar.Surface;
            if (view != null) view.DefaultBackgroundColor = BackColor;
            if (!IsHandleCreated) return;
            int edge = ColorTranslator.ToWin32(TitleBar.HudEdge);
            int background = ColorTranslator.ToWin32(BackColor);
            DwmSetWindowAttribute(Handle, 34, ref edge, 4);
            DwmSetWindowAttribute(Handle, 35, ref background, 4);
        }

        private void UpdateFrame()
        {
            if (titleBar == null || titleBar.IsDisposed || WindowState == FormWindowState.Minimized) return;
            var maximized = WindowState == FormWindowState.Maximized;
            var edge = maximized || PassesClicks ? 0 : LogicalToDeviceUnits(5);
            // Reserve real client space against the child WebView2 HWND on
            // three sides. The title bar handles the top edge itself.
            Padding = new Padding(edge, 0, edge, edge);
            MinimumSize = LogicalToDeviceUnits(new Size(320, 220));
            titleBar.UpdateMetrics(DeviceDpi, maximized, mini);
        }

        protected override void OnResize(EventArgs e)
        {
            base.OnResize(e);
            UpdateFrame();
        }

        protected override void OnDpiChanged(DpiChangedEventArgs e)
        {
            base.OnDpiChanged(e);
            UpdateFrame();
        }

        internal int FrameHit(Point point)
        {
            if (!ClientRectangle.Contains(point)) return 0;
            var edge = Padding.Left;
            if (edge > 0)
            {
                var left = point.X < edge;
                var right = point.X >= ClientSize.Width - edge;
                var top = point.Y < edge;
                var bottom = point.Y >= ClientSize.Height - edge;
                if (left || right || top || bottom)
                {
                    var nearLeft = point.X < edge * 3;
                    var nearRight = point.X >= ClientSize.Width - edge * 3;
                    if (point.Y < edge * 3) return nearLeft ? 13 : nearRight ? 14 : 12;
                    if (point.Y >= ClientSize.Height - edge * 3) return nearLeft ? 16 : nearRight ? 17 : 15;
                    return left ? 10 : 11;
                }
            }
            if (!titleBar.Bounds.Contains(point)) return 1; // HTCLIENT
            return titleBar.Hit(new Point(point.X - titleBar.Left, point.Y - titleBar.Top));
        }

        // WM_NCHITTEST uses signed screen coordinates, including on monitors
        // to the left of or above the primary monitor.
        private static Point MessagePoint(IntPtr value) =>
            new Point(unchecked((short)value.ToInt64()), unchecked((short)(value.ToInt64() >> 16)));

        internal static Rectangle MaximizedClient(Rectangle outer, Rectangle workArea)
        {
            var inside = Rectangle.Intersect(outer, workArea);
            return inside.Width > 0 && inside.Height > 0 ? inside : outer;
        }

        private bool FrameMessage(ref Message message)
        {
            if (titleBar == null) return false;
            var hit = (int)message.WParam.ToInt64();
            switch (message.Msg)
            {
                case 0x0083: // WM_NCCALCSIZE. Both forms start with a RECT.
                    if (IsZoomed(message.HWnd))
                    {
                        var r = Marshal.PtrToStructure<WindowRect>(message.LParam);
                        var outer = Rectangle.FromLTRB(r.Left, r.Top, r.Right, r.Bottom);
                        var area = MaximizedClient(outer, Screen.FromRectangle(outer).WorkingArea);
                        r.Left = area.Left; r.Top = area.Top; r.Right = area.Right; r.Bottom = area.Bottom;
                        Marshal.StructureToPtr(r, message.LParam, false);
                    }
                    message.Result = IntPtr.Zero;
                    return true;
                case 0x0084: // WM_NCHITTEST. HTMAXBUTTON enables the Win11 snap flyout.
                    var region = FrameHit(PointToClient(MessagePoint(message.LParam)));
                    if (region == 0) return false;
                    message.Result = (IntPtr)region;
                    return true;
                case 0x00a0: // WM_NCMOUSEMOVE
                    titleBar.Highlight(hit, 0);
                    if (TitleBar.IsButton(hit))
                    {
                        var track = new Tracking
                        {
                            Size = Marshal.SizeOf<Tracking>(), Flags = 0x12, Window = message.HWnd // LEAVE | NONCLIENT
                        };
                        TrackMouseEvent(ref track);
                    }
                    break; // Allow Windows to handle hover and Snap Layouts.
                case 0x02a2: // WM_NCMOUSELEAVE
                    if (pressed == 0) titleBar.Highlight(0, 0);
                    break;
                case 0x00a1: // WM_NCLBUTTONDOWN
                case 0x00a3: // WM_NCLBUTTONDBLCLK
                    if (!TitleBar.IsButton(hit)) return false;
                    pressed = hit;
                    Capture = true;
                    titleBar.Highlight(hit, hit);
                    return true;
                case 0x0200: // WM_MOUSEMOVE during capture
                    if (pressed == 0) return false;
                    titleBar.Highlight(FrameHit(MessagePoint(message.LParam)), pressed);
                    return true;
                case 0x0202: // WM_LBUTTONUP during capture
                    if (pressed == 0) return false;
                    var button = pressed;
                    pressed = 0;
                    Capture = false;
                    titleBar.Highlight(0, 0);
                    if (FrameHit(MessagePoint(message.LParam)) == button) titleBar.InvokeButton(button);
                    return true;
                case 0x0215: // WM_CAPTURECHANGED
                case 0x001f: // WM_CANCELMODE
                    pressed = 0;
                    titleBar.Highlight(0, 0);
                    break;
            }
            // HTCAPTION and HTSYSMENU retain native double click and system menus.
            return false;
        }
    }

    internal sealed class TitleBar : Panel
    {
        internal static readonly Color Surface = Color.FromArgb(20, 18, 15);
        internal static readonly Color HudSurface = Color.FromArgb(18, 16, 13);
        internal static readonly Color HudEdge = Color.FromArgb(108, 86, 53);
        internal static readonly Color HudBrass = Color.FromArgb(209, 186, 141);
        internal static readonly Color HudGold = Color.FromArgb(245, 218, 162);
        internal static readonly Color HudTeal = Color.FromArgb(137, 204, 181);
        internal static readonly Color HudHover = Color.FromArgb(54, 43, 28);
        internal const int Minimize = 8, Maximize = 9, Close = 20;
        private readonly CompanionWindow owner;
        private readonly CaptionButton minimize, maximize, close;
        private int dpi = 96;
        private bool mini;
        internal Panel SyncHost { get; }

        internal TitleBar(CompanionWindow owner)
        {
            this.owner = owner;
            Dock = DockStyle.Top;
            Name = "TitleBar";
            BackColor = Surface;
            DoubleBuffered = true;
            ResizeRedraw = true;
            AccessibleRole = AccessibleRole.TitleBar;
            AccessibleName = owner.Text;
            SyncHost = new Panel
            {
                Name = "SyncHost", BackColor = Color.Transparent, Visible = false,
                AccessibleName = Program.Localize("Yerel eşitleme", "Local sync")
            };
            minimize = new CaptionButton(Minimize, Program.Localize("Simge durumuna küçült", "Minimize"));
            maximize = new CaptionButton(Maximize, Program.Localize("Ekranı kapla", "Maximize"));
            close = new CaptionButton(Close, Program.Localize("Kapat", "Close"));
            minimize.Click += (s, e) => InvokeButton(Minimize);
            maximize.Click += (s, e) => InvokeButton(Maximize);
            close.Click += (s, e) => InvokeButton(Close);
            Controls.AddRange(new Control[] { SyncHost, minimize, maximize, close });
        }

        internal int Px(int logical) => (int)Math.Round(logical * dpi / 96.0);
        internal static bool IsButton(int hit) => hit == Minimize || hit == Maximize || hit == Close;

        internal void UpdateMetrics(int scale, bool zoomed, bool pinned)
        {
            var height = pinned ? 30 : 34;
            if (scale == dpi && maximize.Restore == zoomed && mini == pinned && Height == Px(height)) return;
            dpi = scale;
            mini = pinned;
            BackColor = SyncHost.BackColor = mini ? HudSurface : Surface;
            maximize.Restore = zoomed;
            maximize.AccessibleName = zoomed ? Program.Localize("Önceki boyuta dön", "Restore") :
                Program.Localize("Ekranı kapla", "Maximize");
            Height = Px(height);
            PerformLayout();
            Invalidate(true);
        }

        protected override void OnLayout(LayoutEventArgs e)
        {
            base.OnLayout(e);
            if (close == null) return;
            var width = mini ? Px(Width < Px(350) ? 28 : 34) : Px(Width < Px(520) ? 38 : 45);
            var x = Width - 3 * width;
            minimize.SetBounds(x, 0, width, Height - 1);
            maximize.SetBounds(x + width, 0, width, Height - 1);
            close.SetBounds(x + 2 * width, 0, width, Height - 1);
            var available = Math.Min(Px(420), Math.Max(0, x - Px(mini ? 114 : 119)));
            SyncHost.SetBounds(x - Px(6) - available, Px(5), available, Height - Px(6));
        }

        internal int Hit(Point p)
        {
            if (minimize.Bounds.Contains(p)) return Minimize;
            if (maximize.Bounds.Contains(p)) return Maximize;
            if (close.Bounds.Contains(p)) return Close;
            if (SyncHost.Visible && SyncHost.Bounds.Contains(p)) return 1;
            return p.X < Px(31) ? 3 : 2; // HTSYSMENU or HTCAPTION
        }

        internal void Highlight(int hot, int pressed)
        {
            minimize.Highlight(hot, pressed);
            maximize.Highlight(hot, pressed);
            close.Highlight(hot, pressed);
        }

        internal void InvokeButton(int hit)
        {
            switch (hit)
            {
                case Minimize: owner.WindowState = FormWindowState.Minimized; break;
                case Maximize:
                    owner.WindowState = owner.WindowState == FormWindowState.Maximized
                        ? FormWindowState.Normal : FormWindowState.Maximized;
                    break;
                case Close: owner.Close(); break;
            }
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            base.OnPaint(e);
            var g = e.Graphics;
            using (var line = new Pen(HudEdge))
                g.DrawLine(line, 0, Height - 1, Width, Height - 1);
            if (owner.Icon != null) g.DrawIcon(owner.Icon, new Rectangle(Px(8), (Height - Px(18)) / 2, Px(18), Px(18)));
            using (var font = new Font("Georgia", Px(13), FontStyle.Bold, GraphicsUnit.Pixel))
                TextRenderer.DrawText(g, owner.Text, font, new Rectangle(Px(33), 0, Px(69), Height - 1), HudGold,
                    TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding |
                    TextFormatFlags.EndEllipsis | TextFormatFlags.SingleLine);
            if (mini && !SyncHost.Visible)
                using (var brush = new SolidBrush(HudTeal))
                {
                    g.SmoothingMode = SmoothingMode.AntiAlias;
                    g.FillEllipse(brush, Px(104), (Height - Px(5)) / 2, Px(5), Px(5));
                }
        }

        protected override void WndProc(ref Message m)
        {
            // Forward hit testing to the form. Child controls in SyncHost stay interactive.
            if (m.Msg == 0x0084) { m.Result = (IntPtr)(-1); return; }
            base.WndProc(ref m);
        }

        private sealed class CaptionButton : Button
        {
            private readonly int hit;
            private bool hot, down;
            internal bool Restore;

            internal CaptionButton(int hit, string label)
            {
                this.hit = hit;
                Name = hit == Minimize ? "Minimize" : hit == Maximize ? "Maximize" : "Close";
                AccessibleName = label;
                AccessibleRole = AccessibleRole.PushButton;
                FlatStyle = FlatStyle.Flat;
                BackColor = Surface;
                TabStop = true;
                DoubleBuffered = true;
            }

            internal void Highlight(int hover, int pressed)
            {
                var next = hover == hit && (pressed == 0 || pressed == hit);
                var active = next && pressed == hit;
                if (hot == next && down == active) return;
                hot = next;
                down = active;
                Invalidate();
            }

            protected override void WndProc(ref Message m)
            {
                // Use the form's non-client mouse path, while preserving a real
                // WinForms button for keyboard focus and accessibility clients.
                if (m.Msg == 0x0084) { m.Result = (IntPtr)(-1); return; }
                base.WndProc(ref m);
            }

            protected override void OnPaint(PaintEventArgs e)
            {
                var g = e.Graphics;
                var bar = (TitleBar)Parent;
                var color = hit == Close ? Color.FromArgb(192, 51, 67) :
                    HudHover;
                g.Clear(hot ? down ? ControlPaint.Dark(color) : color : bar.BackColor);
                var size = bar.Px(10);
                var x = (Width - size) / 2;
                var y = (Height - size) / 2;
                var glyph = hot ? Color.White : HudBrass;
                using (var pen = new Pen(glyph, Math.Max(1, bar.Px(1))))
                {
                    if (hit == Minimize) g.DrawLine(pen, x, y + size / 2, x + size, y + size / 2);
                    else if (hit == Close)
                    {
                        g.SmoothingMode = SmoothingMode.AntiAlias;
                        g.DrawLine(pen, x, y, x + size, y + size);
                        g.DrawLine(pen, x + size, y, x, y + size);
                    }
                    else if (Restore)
                    {
                        var offset = bar.Px(2);
                        g.DrawRectangle(pen, x, y + offset, size - offset, size - offset);
                        g.DrawLines(pen, new[] { new Point(x + offset, y + offset), new Point(x + offset, y),
                            new Point(x + size, y), new Point(x + size, y + size - offset),
                            new Point(x + size - offset, y + size - offset) });
                    }
                    else g.DrawRectangle(pen, x, y, size, size);
                }
                if (Focused && ShowFocusCues)
                    using (var pen = new Pen(HudGold)) g.DrawRectangle(pen, 2, 2, Width - 5, Height - 5);
            }
        }
    }
}
