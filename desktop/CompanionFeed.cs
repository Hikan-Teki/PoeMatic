using System;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Xml;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace PoeMatic
{
    // Sample just the files named by the shortcut. Polling also covers saves that
    // replace the original file and folders that temporarily disappear.
    internal sealed class CompanionFeed
    {
        internal const string Unavailable = "{\"companion\":\"unavailable\"}";
        private readonly string xml, plan;
        private string candidate, delivered, digest;
        private int quietTicks, failures;
        internal int Delay => failures >= 4 ? 2000 : 500;

        internal static CompanionFeed Open(string documents, string[] args)
        {
            if (args == null || args.Length == 0 || args[0] != "--companion") return null;
            if (args.Length < 2 || args.Length > 3 || string.IsNullOrWhiteSpace(documents) ||
                !Path.IsPathRooted(documents) || documents.StartsWith(@"\\", StringComparison.Ordinal))
                throw new InvalidDataException();
            return new CompanionFeed(documents, args);
        }

        private CompanionFeed(string documents, string[] args)
        {
            string Local(string folder, string name, string extension)
            {
                if (string.IsNullOrEmpty(name) || name.Length > 220 ||
                    name.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0 ||
                    !name.EndsWith(extension, StringComparison.OrdinalIgnoreCase) ||
                    Regex.IsMatch(name, @"^(CON|PRN|AUX|NUL|LPT[\d¹²³]|COM[\d¹²³]|CONIN\$|CONOUT\$) *\.",
                        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant))
                    throw new InvalidDataException();
                return Path.Combine(documents, folder, name);
            }
            xml = Local(@"Path of Building (PoE2)\Builds", args[1], ".xml");
            if (args.Length == 3)
                plan = Local(@"My Games\Path of Exile 2\BuildPlanner", args[2], ".build");
        }

        private static string Stamp(string path)
        {
            if (path == null) return "";
            var file = new FileInfo(path);
            if (!file.Exists || (file.Attributes & (FileAttributes.ReparsePoint | FileAttributes.Offline)) != 0)
                throw new InvalidDataException();
            return file.Length + ":" + file.LastWriteTimeUtc.Ticks;
        }

        private string Revision() => Stamp(xml) + "|" + Stamp(plan);

        private static string Read(string path, int limit)
        {
            // Exclude in-place writers while reading. Atomic rename remains possible.
            using (var file = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read | FileShare.Delete))
            {
                if (file.Length < 1 || file.Length > limit) throw new InvalidDataException();
                using (var reader = new StreamReader(file, new UTF8Encoding(false, true), true))
                    return reader.ReadToEnd();
            }
        }

        private static void Validate(string pobXml, string planner)
        {
            var settings = new XmlReaderSettings { DtdProcessing = DtdProcessing.Prohibit, XmlResolver = null };
            using (var input = XmlReader.Create(new StringReader(pobXml), settings))
            {
                if (input.MoveToContent() != XmlNodeType.Element || input.Name != "PathOfBuilding2")
                    throw new InvalidDataException();
                var build = false;
                while (input.Read())
                {
                    if (build || input.Depth != 1 || input.NodeType != XmlNodeType.Element || input.Name != "Build")
                        continue;
                    var asc = input.GetAttribute("ascendClassName");
                    if (!int.TryParse(input.GetAttribute("level"), out var level) || level < 1 || level > 100 ||
                        ((string.IsNullOrEmpty(asc) || asc == "None") && string.IsNullOrEmpty(input.GetAttribute("className"))))
                        throw new InvalidDataException();
                    build = true;
                }
                if (!build) throw new InvalidDataException();
            }
            if (planner == null) return;
            var data = JObject.Parse(planner);
            if (data["name"]?.Type != JTokenType.String ||
                !(data["passives"]?.HasValues == true || data["skills"]?.HasValues == true || data["inventory_slots"]?.HasValues == true))
                throw new InvalidDataException();
        }

        internal string Poll()
        {
            try
            {
                var stamp = Revision();
                if (candidate != stamp)
                {
                    candidate = stamp;
                    return null; // wait for two stable samples
                }
                // Recheck the bytes occasionally for timestamp-preserving saves.
                if (delivered == stamp && failures == 0 && ++quietTicks < 60) return null;
                quietTicks = 0;
                var pobXml = Read(xml, 4194304);
                var planner = plan == null ? null : Read(plan, 524288);
                if (Revision() != stamp) { candidate = null; return null; }
                string hash;
                using (var sha = SHA256.Create())
                    hash = Convert.ToBase64String(sha.ComputeHash(Encoding.UTF8.GetBytes(pobXml + "\0" + planner)));
                var publish = digest != hash || failures >= 4;
                if (publish) Validate(pobXml, planner);
                digest = hash;
                delivered = stamp;
                failures = 0;
                return publish ? JsonConvert.SerializeObject(new { companion = "saved", pobXml, planner }) : null;
            }
            catch (Exception ex) when (ex is IOException || ex is InvalidDataException || ex is UnauthorizedAccessException ||
                ex is System.Security.SecurityException || ex is ArgumentException || ex is XmlException || ex is JsonException)
            {
                // A writer may be replacing either input. Keep the last valid pair
                // and report a sustained interruption only once, without local paths.
                return ++failures == 4 ? Unavailable : null;
            }
        }
    }
}
