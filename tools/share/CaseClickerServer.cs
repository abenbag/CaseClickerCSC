using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Threading;

internal static class CaseClickerServer
{
    private const int Port = 5188;
    private static readonly string Root = Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "site"));

    private static int Main(string[] args)
    {
        if (!Directory.Exists(Root)) { Console.WriteLine("Extract the entire ZIP first. The site folder is missing."); return 1; }
        var listener = new TcpListener(IPAddress.Loopback, Port);
        try { listener.Start(); }
        catch (SocketException) { Console.WriteLine("Port 5188 is in use. Close the other game window and try again."); return 1; }
        var url = "http://127.0.0.1:" + Port + "/";
        Console.WriteLine("Case Clicker: Reborn");
        Console.WriteLine(url);
        Console.WriteLine("Keep this window open while playing. Close it to stop.");
        if (Array.IndexOf(args, "--no-browser") < 0) OpenBrowser(url);
        try
        {
            while (true)
            {
                var client = listener.AcceptTcpClient();
                ThreadPool.QueueUserWorkItem(delegate { Serve(client); });
            }
        }
        finally { listener.Stop(); }
    }

    private static void OpenBrowser(string url)
    {
        var candidates = new[] {
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Google", "Chrome", "Application", "chrome.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "Microsoft", "Edge", "Application", "msedge.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Microsoft", "Edge", "Application", "msedge.exe")
        };
        foreach (var browser in candidates)
        {
            if (!File.Exists(browser)) continue;
            try
            {
                var baseDir = AppDomain.CurrentDomain.BaseDirectory;
                var profile = Path.Combine(baseDir, ".player-profile");
                var cache = Path.Combine(baseDir, ".player-cache");
                var temp = Path.Combine(baseDir, ".player-temp");
                Directory.CreateDirectory(temp);
                var info = new ProcessStartInfo(browser, "--no-first-run --user-data-dir=\"" + profile + "\" --disk-cache-dir=\"" + cache + "\" " + url);
                info.UseShellExecute = false;
                info.EnvironmentVariables["TEMP"] = temp;
                info.EnvironmentVariables["TMP"] = temp;
                Process.Start(info);
                return;
            }
            catch (Exception e) { Console.WriteLine("Browser launch failed: " + e.Message); }
        }
        Console.WriteLine("Open the address above in your browser.");
    }

    private static string Mime(string path)
    {
        switch (Path.GetExtension(path).ToLowerInvariant())
        {
            case ".html": return "text/html; charset=utf-8";
            case ".js": return "application/javascript; charset=utf-8";
            case ".css": return "text/css; charset=utf-8";
            case ".json": return "application/json; charset=utf-8";
            case ".webp": return "image/webp";
            case ".png": return "image/png";
            case ".svg": return "image/svg+xml";
            case ".ico": return "image/x-icon";
            default: return "application/octet-stream";
        }
    }

    private static void Reply(NetworkStream stream, int status, string type, long size)
    {
        var reason = status == 200 ? "OK" : status == 404 ? "Not Found" : "Bad Request";
        var header = "HTTP/1.1 " + status + " " + reason + "\r\nContent-Type: " + type +
            "\r\nContent-Length: " + size + "\r\nConnection: close\r\nCache-Control: no-cache\r\nX-Content-Type-Options: nosniff\r\n\r\n";
        var bytes = Encoding.ASCII.GetBytes(header);
        stream.Write(bytes, 0, bytes.Length);
    }

    private static void Serve(TcpClient client)
    {
        using (client)
        {
            try
            {
                client.ReceiveTimeout = 3000;
                client.SendTimeout = 10000;
                using (var stream = client.GetStream())
                {
                    var header = new StringBuilder();
                    while (header.Length < 8192)
                    {
                        int b = stream.ReadByte();
                        if (b < 0) return;
                        header.Append((char)b);
                        if (header.Length >= 4 && header.ToString(header.Length - 4, 4) == "\r\n\r\n") break;
                    }
                    var lines = header.ToString().Split(new[] { "\r\n" }, StringSplitOptions.None);
                    var parts = lines[0].Split(' ');
                    bool hostOk = false;
                    foreach (var line in lines)
                        if (line.Equals("Host: 127.0.0.1:" + Port, StringComparison.OrdinalIgnoreCase)) hostOk = true;
                    if (parts.Length != 3 || !hostOk || (parts[0] != "GET" && parts[0] != "HEAD"))
                    { Reply(stream, 400, "text/plain", 0); return; }
                    var uri = Uri.UnescapeDataString(parts[1].Split('?')[0]);
                    if (!uri.StartsWith("/") || uri.Contains("\\")) { Reply(stream, 400, "text/plain", 0); return; }
                    var relative = uri.TrimStart('/').Replace('/', Path.DirectorySeparatorChar);
                    if (relative.Length == 0) relative = "index.html";
                    var file = Path.GetFullPath(Path.Combine(Root, relative));
                    if (!file.StartsWith(Root + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase) || !File.Exists(file))
                    { Reply(stream, 404, "text/plain", 0); return; }
                    using (var input = File.OpenRead(file))
                    {
                        Reply(stream, 200, Mime(file), input.Length);
                        if (parts[0] == "GET") input.CopyTo(stream);
                    }
                }
            }
            catch (IOException) { }
            catch (SocketException) { }
            catch (ArgumentException) { }
            catch (UnauthorizedAccessException) { }
        }
    }
}
