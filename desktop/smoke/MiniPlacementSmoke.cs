using System;
using System.Drawing;
using System.IO;
using System.Windows.Forms;
using static PoeMatic.Smoke;

namespace PoeMatic
{
    internal static class MiniPlacementSmoke
    {
        internal static void Check(string tempRoot)
        {
            var file = Path.Combine(tempRoot, "mini-" + Guid.NewGuid().ToString("N") + ".json");
            var area = new Rectangle(-1920, -1040, 1920, 1040);
            var panel = new Rectangle(-1170, -840, 420, 640);
            const string missing = "Test display (disconnected)";
            try
            {
                var placement = new MiniPlacement(file);
                Assert(!placement.HasSavedPosition && placement.Restore(area, 96) ==
                    new Rectangle(-406, -1024, 390, 630), "mini default fits negative display coordinates");
                placement.Save(panel, area, missing, 96);
                var reopened = new MiniPlacement(file);
                Assert(reopened.HasSavedPosition && reopened.Restore(area, 96) == panel,
                    "mini position and user-resized bounds persist across launches");
                var moved = new Rectangle(100, 80, 2560, 1400);
                Assert(reopened.Restore(moved, 144) == new Rectangle(1065, 300, 630, 960),
                    "mini follows changed work area and scales to 150 percent DPI");
                var corner = new Rectangle(-490, -650, 490, 650);
                reopened.Save(corner, area, missing, 96);
                reopened.Save(new Rectangle(-32000, -32000, 160, 24), area, missing, 96);
                var updated = new MiniPlacement(file);
                Assert(updated.Restore(area, 96) == corner, "mini replaces previous bounds and ignores minimized bounds");
                var fallback = Screen.PrimaryScreen;
                var restored = updated.Restore(fallback, 96);
                Assert(fallback.WorkingArea.Contains(restored) && restored.Right == fallback.WorkingArea.Right &&
                    restored.Bottom == fallback.WorkingArea.Bottom, "missing monitor restores to same corner of available display");
                var small = new Rectangle(10, 20, 400, 480);
                Assert(updated.Restore(small, 144) == small, "mini cannot extend past a smaller working area");
                File.WriteAllText(file, "{");
                Assert(!new MiniPlacement(file).HasSavedPosition, "truncated mini placement ignored");
                File.WriteAllText(file, "{\"Device\":\"test\",\"Dpi\":0,\"Width\":-1}");
                Assert(!new MiniPlacement(file).HasSavedPosition, "invalid mini placement ignored");
                var memory = new MiniPlacement(null);
                memory.Save(panel, area, missing, 96);
                Assert(memory.Restore(area, 96) == panel, "mini remembers position without a settings file");
                var blocked = new MiniPlacement(Path.Combine(file, "blocked.json"));
                blocked.Save(panel, area, missing, 96);
                Assert(blocked.Restore(area, 96) == panel, "unwritable mini settings preserve session position");
            }
            finally { File.Delete(file); }
        }
    }
}
