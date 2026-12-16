using System;
using System.ComponentModel;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.Win32.SafeHandles;
using Newtonsoft.Json;

namespace PoeMatic
{
    // Read only complete area records from the active game session. The WebView
    // can enable or stop this feed but cannot supply a process or a path.
    internal sealed class ZoneFeed
    {
        private const int MaxTail = 8 * 1024 * 1024;
        private const int MaxLine = 512;
        private static readonly Regex Client = new Regex(
            @"\APathOfExile2?(?:_x64)?(?:Steam|EGS)?\z", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        private static readonly Regex Generated = new Regex(
            @"\A([0-9]{4}/[0-9]{2}/[0-9]{2} [0-9]{2}:[0-9]{2}:[0-9]{2}) [0-9]+ [a-fA-F0-9]+ " +
            @"\[DEBUG Client ([0-9]+)\] Generating level [0-9]{1,3} area ""([A-Za-z0-9_]{1,96})"" with seed -?[0-9]+\.?\r?\z");

        internal sealed class Source
        {
            internal readonly string PathName, Pid, Since;

            internal Source(string executablePath, int pid, DateTime localStartTime = default)
            {
                if (pid <= 0 || !Regex.IsMatch(executablePath, @"\A[A-Za-z]:\\") ||
                    !Path.GetExtension(executablePath).Equals(".exe", StringComparison.OrdinalIgnoreCase) ||
                    !Client.IsMatch(Path.GetFileNameWithoutExtension(executablePath))) throw new InvalidDataException();
                var root = new DirectoryInfo(Path.GetDirectoryName(executablePath));
                // PoE 1 uses the same executable names. Require a PoE 2 install folder.
                if (!root.Name.Replace(" ", "").Equals("PathOfExile2", StringComparison.OrdinalIgnoreCase) ||
                    new DriveInfo(root.Root.FullName).DriveType != DriveType.Fixed) throw new InvalidDataException();
                PathName = Path.Combine(root.FullName, "logs", "Client.txt");
                Pid = pid.ToString(CultureInfo.InvariantCulture);
                Since = localStartTime.ToString("yyyy/MM/dd HH:mm:ss", CultureInfo.InvariantCulture);
            }
        }

        private readonly Func<Source> locate;
        private readonly Stopwatch discovery = new Stopwatch();
        private Source running, current;
        private long position, length;
        private FileStamp stamp;
        private ulong checkpoint;
        private readonly byte[] probe = new byte[MaxLine];
        private string lastState, lastArea;

        internal ZoneFeed() { locate = Locate; }
        internal ZoneFeed(Func<Source> locate) { this.locate = locate; }

        // Query the executable name with PROCESS_QUERY_LIMITED_INFORMATION only.
        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern SafeProcessHandle OpenProcess(int access, bool inherit, int pid);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        private static extern bool QueryFullProcessImageName(SafeProcessHandle process, int flags,
            StringBuilder path, ref int size);

        // BY_HANDLE_FILE_INFORMATION, including the on-volume file ID. A rotated
        // log can have the same timestamps and the same trailing bytes.
        [StructLayout(LayoutKind.Sequential)]
        private struct FileStamp
        {
            internal uint Attributes;
            internal System.Runtime.InteropServices.ComTypes.FILETIME Creation, Access, Write;
            internal uint Volume, SizeHigh, SizeLow, Links, IndexHigh, IndexLow;
            internal bool SameFile(FileStamp other) => Volume == other.Volume &&
                IndexHigh == other.IndexHigh && IndexLow == other.IndexLow;
            internal bool SameTime(FileStamp other) => Write.dwHighDateTime == other.Write.dwHighDateTime &&
                Write.dwLowDateTime == other.Write.dwLowDateTime;
        }
        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool GetFileInformationByHandle(SafeFileHandle file, out FileStamp info);

        private Source Locate()
        {
            if (discovery.IsRunning && discovery.ElapsedMilliseconds < 3000) return running;
            Source match = null;
            var processes = Process.GetProcesses();
            try
            {
                foreach (var process in processes)
                {
                    if (!Client.IsMatch(process.ProcessName)) continue;
                    using (var handle = OpenProcess(0x1000, false, process.Id))
                    {
                        var size = 1024;
                        var path = new StringBuilder(size);
                        if (handle.IsInvalid || !QueryFullProcessImageName(handle, 0, path, ref size))
                            throw new Win32Exception(Marshal.GetLastWin32Error());
                        Source source;
                        try { source = new Source(path.ToString(), process.Id, process.StartTime); }
                        catch (InvalidDataException) { continue; }
                        if (match != null) throw new InvalidDataException(); // ambiguous session
                        match = source;
                    }
                }
            }
            finally { foreach (var process in processes) process.Dispose(); }
            running = match;
            discovery.Restart();
            return running;
        }

        internal string Poll()
        {
            try
            {
                var source = locate();
                if (source == null) return Publish("waiting");
                var path = source.PathName;
                var logs = Path.GetDirectoryName(path);
                var attrs = File.GetAttributes(Path.GetDirectoryName(logs)) | File.GetAttributes(logs) |
                    File.GetAttributes(path);
                if ((attrs & (FileAttributes.ReparsePoint | FileAttributes.Offline)) != 0)
                    return Publish("unavailable");
                using (var file = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
                {
                    if (!GetFileInformationByHandle(file.SafeFileHandle, out FileStamp info))
                        throw new Win32Exception(Marshal.GetLastWin32Error());
                    var size = file.Length;
                    bool reset = current == null || source.Pid != current.Pid || source.Since != current.Since ||
                        path != current.PathName || !stamp.SameFile(info) || size < length || size - position > MaxTail ||
                        (size == length && !stamp.SameTime(info)) || Fingerprint(file, length) != checkpoint;
                    if (!reset && size == length) return null;
                    long start = reset ? Math.Max(0, size - MaxTail) : position;
                    var zone = Latest(file, start, size, source, out long next);
                    checkpoint = Fingerprint(file, size);
                    current = source;
                    stamp = info;
                    length = size;
                    position = next;
                    return Publish("watching", zone ?? (reset ? "" : lastArea));
                }
            }
            catch (Exception ex) when (ex is FileNotFoundException || ex is DirectoryNotFoundException)
            {
                return Publish("missing");
            }
            catch (Exception ex) when (ex is IOException || ex is InvalidDataException || ex is Win32Exception ||
                ex is InvalidOperationException || ex is UnauthorizedAccessException || ex is ArgumentException ||
                ex is System.Security.SecurityException || ex is NotSupportedException)
            {
                return Publish("unavailable");
            }
        }

        private string Publish(string state, string area = "")
        {
            if (state != "watching") current = null;
            if (lastState == state && lastArea == area) return null;
            lastState = state;
            lastArea = area;
            return JsonConvert.SerializeObject(new { zoneFeed = state, area });
        }

        // Reopening each tick lets the game rotate its file. Check the previous
        // end even after the replacement has grown beyond our old cursor.
        private ulong Fingerprint(FileStream file, long end)
        {
            int count = (int)Math.Min(end, probe.Length);
            file.Position = end - count;
            if (file.Read(probe, 0, count) != count) throw new EndOfStreamException();
            ulong hash = 14695981039346656037UL;
            for (int i = 0; i < count; i++) hash = unchecked((hash ^ probe[i]) * 1099511628211UL);
            Array.Clear(probe, 0, count);
            return hash;
        }

        private static string Latest(FileStream file, long start, long size, Source source, out long next)
        {
            file.Position = Math.Max(0, start - 1);
            bool partial = start > 0 && file.ReadByte() != '\n';
            var bytes = new byte[(int)(size - start)];
            for (int offset = 0; offset < bytes.Length;)
            {
                int read = file.Read(bytes, offset, bytes.Length - offset);
                if (read == 0) throw new EndOfStreamException();
                offset += read;
            }
            const byte lf = (byte)'\n';
            int end = Array.LastIndexOf(bytes, lf);
            // Reread a short unfinished line on the next append. An oversized
            // fragment is skipped until its actual LF, never parsed as a suffix.
            next = bytes.Length - (end + 1) > MaxLine ? size : start + end + 1;
            while (end > 0)
            {
                int previous = Array.LastIndexOf(bytes, lf, end - 1);
                if (previous < 0 && partial) break;
                int begin = previous + 1;
                if (start == 0 && begin == 0 && end >= 3 && bytes[0] == 0xef && bytes[1] == 0xbb && bytes[2] == 0xbf)
                    begin = 3;
                int count = end - begin;
                if (count > 64 && count <= MaxLine)
                {
                    string line = Encoding.ASCII.GetString(bytes, begin, count);
                    var match = Generated.Match(line);
                    if (match.Success && match.Groups[2].Value == source.Pid &&
                        string.CompareOrdinal(match.Groups[1].Value, source.Since) >= 0)
                        return match.Groups[3].Value;
                }
                end = previous;
            }
            return null;
        }
    }
}
