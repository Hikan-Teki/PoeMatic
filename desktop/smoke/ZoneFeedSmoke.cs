using System;
using System.IO;
using System.Text;
using static PoeMatic.Smoke;

namespace PoeMatic
{
    // Synthetic install below the test fixture. No running game is needed.
    internal static class ZoneFeedSmoke
    {
        private const string Prefix = "2026/12/15 18:12:41 541967671 2caa05ff ";
        private static string Record(string area, int pid = 12472) =>
            Prefix + "[DEBUG Client " + pid + "] Generating level 42 area \"" + area + "\" with seed 2539258090\r\n";
        private static string Expected(string state, string area = "") =>
            "{\"zoneFeed\":\"" + state + "\",\"area\":\"" + area + "\"}";

        internal static void Check(string fixture)
        {
            var root = Directory.CreateDirectory(Path.Combine(fixture, Guid.NewGuid().ToString("N"), "Path of Exile 2"));
            var exe = Path.Combine(root.FullName, "PathOfExileSteam.exe");
            var file = Path.Combine(root.FullName, "logs", "Client.txt");
            var since = new DateTime(2026, 12, 15, 18, 10, 21);
            ZoneFeed.Source source = null;
            var feed = new ZoneFeed(() => source);
            Assert(feed.Poll() == Expected("waiting") && feed.Poll() == null, "wait for a running PoE 2 client");
            foreach (var other in new[] { exe.Replace("Exile 2", "Exile"), exe.Replace("Steam.exe", "Tools.exe"),
                @"\\server\Path of Exile 2\PathOfExile.exe" })
            {
                var bad = new ZoneFeed(() => new ZoneFeed.Source(other, 12472));
                Assert(bad.Poll() == Expected("unavailable"), "reject unrelated client or remote log");
            }
            source = new ZoneFeed.Source(exe, 12472, since);
            Assert(feed.Poll() == Expected("missing") && feed.Poll() == null, "wait for Client.txt creation");
            Directory.CreateDirectory(Path.GetDirectoryName(file));
            File.WriteAllText(file, "");
            Assert(feed.Poll() == Expected("watching"), "empty log has no zone");
            File.AppendAllText(file, Record("G1_1", 20744) + Record("G2_1").Replace("18:12:41", "18:00:00") +
                Prefix + "[INFO Client 12472] @From Other: " + Record("G4_2_2") +
                Prefix + "[INFO Client 12472] @To Other: \u2028" + Record("G5_1") +
                Record("G6_1").Replace("DEBUG", "INFO") + Record("A<script>") +
                Record("G1_3").Replace("\r\n", " extra\n") + Record(new string('A', 97)));
            Assert(feed.Poll() == null, "ignore chat, other clients, old sessions and malformed zone records");

            File.AppendAllText(file, Record("G3_town") + Record("G3_12") + Record("G3_14", 999));
            Assert(feed.Poll() == Expected("watching", "G3_12") && feed.Poll() == null,
                "latest zone for active PID only, no other log details");
            using (var writer = new FileStream(file, FileMode.Append, FileAccess.Write, FileShare.ReadWrite | FileShare.Delete))
            {
                var line = Encoding.ASCII.GetBytes(Record("G3_14"));
                writer.Write(line, 0, line.Length - 1);
                writer.Flush();
                Assert(feed.Poll() == null, "wait for a full event, including the line terminator");
                writer.WriteByte((byte)'\n');
                writer.Flush();
                Assert(feed.Poll() == Expected("watching", "G3_14"), "read a split event while the game owns its writer");
            }
            File.AppendAllText(file, Record("G3_14") + Prefix + "[INFO Client 12472] unrelated\n");
            Assert(feed.Poll() == null, "same area and unrelated appends do not retrigger navigation");
            File.AppendAllText(file, new string('X', 2048));
            Assert(feed.Poll() == null, "oversize partial line ignored");
            File.AppendAllText(file, Record("G4_1_1"));
            Assert(feed.Poll() == null, "suffix of an oversized line is not an event");
            File.AppendAllText(file, Record("MapUnknown").Replace("2539258090\r\n", "-1.\n"));
            Assert(feed.Poll() == Expected("watching", "MapUnknown"), "unknown map clears stale area, accepts LF and signed seed");
            File.WriteAllText(file, Record("G4_town"));
            Assert(feed.Poll() == Expected("watching", "G4_town"), "scan from start after truncation");
            var stamp = File.GetLastWriteTimeUtc(file);
            File.WriteAllText(file, Record("G5_town"));
            File.SetLastWriteTimeUtc(file, stamp);
            Assert(feed.Poll() == Expected("watching", "G5_town"), "detect same-length, same-timestamp rewrite");
            File.WriteAllText(file + ".new", Record("G6_town") + new string(' ', 1500) + "\n");
            File.Replace(file + ".new", file, null);
            Assert(feed.Poll() == Expected("watching", "G6_town"), "read a longer replacement whose event precedes the old cursor");
            stamp = File.GetLastWriteTimeUtc(file);
            File.WriteAllText(file + ".new", Record("G4_town") + new string(' ', 1500) + "\n");
            File.Replace(file + ".new", file, null);
            File.SetLastWriteTimeUtc(file, stamp);
            Assert(feed.Poll() == Expected("watching", "G4_town"), "identify rotated file with identical tail, length and timestamp");
            File.WriteAllText(file, Record("G6_town"), new UTF8Encoding(true));
            Assert(feed.Poll() == Expected("watching", "G6_town"), "recognize a first record after UTF-8 BOM");
            using (new FileStream(file, FileMode.Open, FileAccess.ReadWrite, FileShare.None))
                Assert(feed.Poll() == Expected("unavailable") && feed.Poll() == null, "report exclusive lock only once");
            Assert(feed.Poll() == Expected("watching", "G6_town"), "reconnect after a file lock");
            source = new ZoneFeed.Source(Path.Combine(root.FullName, "PathOfExile_x64.exe"), 456, since);
            Assert(feed.Poll() == Expected("watching"), "a new process cannot inherit the previous area");
            File.AppendAllText(file, Record("G1_4", 456));
            Assert(feed.Poll() == Expected("watching", "G1_4"), "detect new process without restarting tracker");
            source = null;
            Assert(feed.Poll() == Expected("waiting"), "game exit stops following");
            File.WriteAllText(file, Record("G2_8", 456));
            using (var oversized = new FileStream(file, FileMode.Open, FileAccess.Write)) oversized.SetLength(9 * 1024 * 1024);
            source = new ZoneFeed.Source(exe, 456, since);
            Assert(feed.Poll() == Expected("watching"), "initial scan skips events outside the last 8 MiB");
            File.AppendAllText(file, "\n" + Record("G2_9_1", 456));
            Assert(feed.Poll() == Expected("watching", "G2_9_1"), "append following an oversized fragment");
            File.Delete(file);
            Assert(feed.Poll() == Expected("missing"), "deleted log is no longer watched");
        }
    }
}
