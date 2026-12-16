using System;
using System.Drawing;
using System.Windows.Forms;

namespace PoeMatic
{
    internal sealed partial class CompanionWindow
    {
        private const int PassHotkeyId = 2;
        private const int WsExTransparent = 0x20, WsExNoActivate = 0x08000000;
        private readonly MiniPlacement placement;
        private bool passRegistered;
        internal bool PassesClicks { get; private set; }
        internal bool PassAvailable => passRegistered;

        // A reminder should not make a player lose keyboard focus on the game.
        protected override bool ShowWithoutActivation => mini;

        protected override CreateParams CreateParams
        {
            get
            {
                var style = base.CreateParams;
                if (PassesClicks) style.ExStyle |= WsExTransparent | WsExNoActivate;
                return style;
            }
        }

        private void RegisterPassKey()
        {
            if (!IsHandleCreated) return;
            if (mini && !passRegistered)
                passRegistered = RegisterHotKey(Handle, PassHotkeyId, CtrlShiftNoRepeat, (uint)Keys.F10);
            else if (!mini && passRegistered)
            {
                UnregisterHotKey(Handle, PassHotkeyId);
                passRegistered = false;
            }
            if (!passRegistered && PassesClicks) SetPassThrough(false);
        }

        private void TogglePassThrough() => SetPassThrough(!PassesClicks);

        private void ApplyHudOpacity()
        {
            // Leave deliberately invisible hosts (including the smoke fixture) hidden.
            if (Opacity == 0) return;
            // A locked overlay always has a layered HWND, even at the 100% setting.
            Opacity = mini ? (placement.HudOpacity - (PassesClicks ? 8 : 0)) / 100.0 : 1;
        }

        internal void SetPassThrough(bool pass)
        {
            // Never lock an overlay without a keyboard route back to interactive mode.
            if ((pass && (!mini || !passRegistered)) || pass == PassesClicks) return;
            PassesClicks = pass;
            // Give the guide the whole window while the caption cannot be used.
            titleBar.Visible = !pass;
            UpdateFrame();
            // WinForms supplies WS_EX_LAYERED when Opacity is below 1. With
            // WS_EX_TRANSPARENT Windows then hit-tests the window underneath,
            // including when the mouse is over the WebView child or caption.
            ApplyHudOpacity();
            UpdateStyles();
            titleBar.Invalidate();
            view.CoreWebView2?.PostWebMessageAsJson(pass ? "{\"passClicks\":true}" : "{\"passClicks\":false}");
        }

        private void RememberMini()
        {
            if (!mini || WindowState != FormWindowState.Normal || IsDisposed) return;
            var screen = Screen.FromRectangle(Bounds);
            placement.Save(Bounds, screen.WorkingArea, screen.DeviceName, DeviceDpi);
        }

        protected override void OnResizeEnd(EventArgs e)
        {
            base.OnResizeEnd(e);
            // Windows raises this after a title-bar drag as well as a resize.
            RememberMini();
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            base.OnFormClosing(e);
            if (!e.Cancel) RememberMini();
        }

        private void PinWithoutFocus()
        {
            if (!mini || !Visible || !IsHandleCreated || WindowState == FormWindowState.Minimized) return;
            const uint noSizeMoveActivate = 0x0001 | 0x0002 | 0x0010 | 0x0200;
            SetWindowPos(Handle, new IntPtr(-1), 0, 0, 0, 0, noSizeMoveActivate);
        }

        protected override void OnDeactivate(EventArgs e)
        {
            base.OnDeactivate(e);
            PinWithoutFocus();
        }

        internal void RevealWindow()
        {
            SetPassThrough(false);
            if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
            if (mini && WindowState == FormWindowState.Normal &&
                !Screen.FromRectangle(Bounds).WorkingArea.IntersectsWith(Bounds))
                Bounds = placement.Restore(Screen.FromPoint(Cursor.Position), DeviceDpi);
            Show();
            if (mini) PinWithoutFocus();
            else Activate();
        }
    }
}
