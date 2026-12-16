using System;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace PoeMatic
{
    internal sealed class MiniPlacement
    {
        // Keep the position relative to the usable space for this window. A
        // right-aligned panel stays right-aligned if the monitor moves or scales.
        private sealed class Position
        {
            public string Device;
            public int Dpi, X, Y, Width, Height, AreaWidth, AreaHeight;

            internal bool Valid => !string.IsNullOrWhiteSpace(Device) && Device.Length <= 256 &&
                Dpi >= 48 && Dpi <= 960 && Width > 0 && Height > 0 && AreaWidth <= 65536 && AreaHeight <= 65536 &&
                AreaWidth >= Width && AreaHeight >= Height &&
                X >= 0 && X <= AreaWidth - Width && Y >= 0 && Y <= AreaHeight - Height;
        }

        private readonly string file;
        private Position saved;
        internal bool HasSavedPosition => saved != null;
        private const int MinOpacity = 65, MaxOpacity = 100;
        internal int HudOpacity { get; private set; } = 88;

        internal MiniPlacement(string filePath)
        {
            file = filePath;
            if (file == null) return;
            try
            {
                var info = new FileInfo(file);
                if (!info.Exists || info.Length > 4096) return;
                // Keep placement and appearance independent: a missing or malformed
                // opacity must never invalidate an existing monitor or window size.
                var data = JObject.Parse(File.ReadAllText(file));
                var opacity = data[nameof(HudOpacity)];
                if (opacity?.Type == JTokenType.Integer && int.TryParse(opacity.ToString(), out var percent)
                    && percent >= MinOpacity && percent <= MaxOpacity) HudOpacity = percent;
                var value = data.ToObject<Position>();
                if (value != null && value.Valid) saved = value;
            }
            catch (Exception e) when (StorageError(e) || e is JsonException) { }
        }

        private static bool StorageError(Exception e) => e is IOException || e is UnauthorizedAccessException ||
            e is System.Security.SecurityException || e is ArgumentException || e is NotSupportedException;

        internal void Save(Rectangle bounds, Rectangle workArea, string deviceName, int dpi)
        {
            if (!bounds.IntersectsWith(workArea)) return;
            var fit = CompanionWindow.Fit(workArea, bounds);
            var value = new Position
            {
                Device = deviceName, Dpi = dpi, X = fit.Left - workArea.Left, Y = fit.Top - workArea.Top,
                Width = fit.Width, Height = fit.Height, AreaWidth = workArea.Width, AreaHeight = workArea.Height
            };
            if (!value.Valid) return;
            saved = value;
            Persist();
        }

        internal void SetHudOpacity(int percent)
        {
            var next = Math.Max(MinOpacity, Math.Min(percent, MaxOpacity));
            if (HudOpacity == next) return;
            HudOpacity = next;
            Persist();
        }

        private void Persist()
        {
            if (file == null) return;
            var temp = file + "." + Guid.NewGuid().ToString("N") + ".tmp";
            try
            {
                Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(file)));
                var data = saved == null ? new JObject() : JObject.FromObject(saved);
                data[nameof(HudOpacity)] = HudOpacity;
                File.WriteAllText(temp, data.ToString(Formatting.None));
                if (File.Exists(file)) File.Replace(temp, file, null);
                else File.Move(temp, file);
            }
            catch (Exception e) when (StorageError(e))
            {
                // A read-only profile still retains placement for this session.
                try { File.Delete(temp); } catch (Exception cleanup) when (StorageError(cleanup)) { }
            }
        }

        [DllImport("user32.dll")]
        private static extern IntPtr MonitorFromPoint(Point point, uint flags);

        [DllImport("shcore.dll")]
        private static extern int GetDpiForMonitor(IntPtr monitor, int type, out uint dpiX, out uint dpiY);

        internal Rectangle Restore(Screen fallback, int fallbackDpi)
        {
            var screen = Screen.AllScreens.FirstOrDefault(s =>
                string.Equals(s.DeviceName, saved?.Device, StringComparison.OrdinalIgnoreCase)) ?? fallback;
            var area = screen.WorkingArea;
            try
            {
                var monitor = MonitorFromPoint(area.Location, 2);
                if (GetDpiForMonitor(monitor, 0, out var dpi, out _) == 0) fallbackDpi = (int)dpi;
            }
            catch (DllNotFoundException) { }
            catch (EntryPointNotFoundException) { }
            return Restore(area, fallbackDpi);
        }

        internal Rectangle Restore(Rectangle area, int dpi)
        {
            if (dpi < 48 || dpi > 960) dpi = 96;
            int Scale(int pixels, int originalDpi = 96) => (int)Math.Round(pixels * (double)dpi / originalDpi);
            int Offset(int pixels, int oldSpace, int space) => oldSpace > 0
                ? (int)Math.Round(pixels * (double)Math.Max(0, space) / oldSpace) : 0;
            if (saved == null)
                return CompanionWindow.Fit(area, new Rectangle(area.Right - Scale(390) - Scale(16),
                    area.Top + Scale(16), Scale(390), Scale(630)));
            var width = Math.Max(Scale(320), Scale(saved.Width, saved.Dpi));
            var height = Math.Max(Scale(220), Scale(saved.Height, saved.Dpi));
            var x = area.Left + Offset(saved.X, saved.AreaWidth - saved.Width, area.Width - width);
            var y = area.Top + Offset(saved.Y, saved.AreaHeight - saved.Height, area.Height - height);
            return CompanionWindow.Fit(area, new Rectangle(x, y, width, height));
        }
    }
}
