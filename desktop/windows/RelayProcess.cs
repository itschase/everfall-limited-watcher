using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;

internal sealed class RelayProcess : IDisposable
{
    internal Process Child { get; private set; }
    private IntPtr job;
    [StructLayout(LayoutKind.Sequential)] private struct BasicLimits {
        public long TotalPerProcess, TotalPerJob; public uint Flags;
        public UIntPtr MinWorkingSet, MaxWorkingSet; public uint ActiveProcesses;
        public UIntPtr Affinity; public uint PriorityClass, SchedulingClass;
    }
    [StructLayout(LayoutKind.Sequential)] private struct Limits {
        public BasicLimits Basic; public ulong ReadOps, WriteOps, OtherOps, ReadBytes, WriteBytes, OtherBytes;
        public UIntPtr ProcessMemory, JobMemory, PeakProcessMemory, PeakJobMemory;
    }
    [DllImport("kernel32", SetLastError=true)] private static extern IntPtr CreateJobObject(IntPtr attrs, string name);
    [DllImport("kernel32", SetLastError=true)] private static extern bool SetInformationJobObject(IntPtr h, int c, ref Limits p, uint cb);
    [DllImport("kernel32", SetLastError=true)] private static extern bool AssignProcessToJobObject(IntPtr h, IntPtr p);
    [DllImport("kernel32")] private static extern bool CloseHandle(IntPtr h);

    internal static void UseSecret(string credentialPath, Action<byte[]> use, bool paired = false, bool allowUnpaired = false) {
        string hex = File.ReadAllText(credentialPath).Trim();
        if (hex.Length < 40 || hex.Length > 4096 || hex.Length % 2 != 0) throw new InvalidDataException();
        var encoded = new byte[hex.Length / 2];
        byte[] plain = null, line = null;
        try {
            for (int i = 0; i < encoded.Length; ++i) encoded[i] = Convert.ToByte(hex.Substring(i*2, 2), 16);
            plain = ProtectedData.Unprotect(encoded, null, DataProtectionScope.CurrentUser);
            if (plain.Length < 60 || plain.Length > 540 || plain.Length % 2 != 0) throw new InvalidDataException();
            line = new byte[plain.Length/2 + 1];
            for (int i=0; i<line.Length-1; ++i) {
                byte ch = plain[i*2];
                if (plain[i*2+1] != 0 || !((paired && ch == 10) || (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') ||
                    (ch >= '0' && ch <= '9') || ch == '_' || ch == '-' || ch == '.')) throw new InvalidDataException();
                line[i] = ch;
            }
            line[line.Length-1] = 10;
            var fields = System.Text.Encoding.ASCII.GetString(line).TrimEnd('\n').Split('\n');
            if (fields.Length != (paired ? 2 : 1) ||
                !System.Text.RegularExpressions.Regex.IsMatch(fields[0], @"\A[A-Za-z0-9._-]{30,200}\z") ||
                (paired && !(allowUnpaired && fields[1] == PairingDialog.Unpaired) &&
                 !System.Text.RegularExpressions.Regex.IsMatch(fields[1], @"\A[0-9a-f]{64}\z"))) throw new InvalidDataException();
            use(line);
        } finally {
            Array.Clear(encoded,0,encoded.Length);
            if (plain != null) Array.Clear(plain,0,plain.Length);
            if (line != null) Array.Clear(line,0,line.Length);
        }
    }

    internal static string FindNode() {
        foreach (string dir in new[] { Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86) }) {
            string path = Path.Combine(dir,"nodejs","node.exe");
            if (File.Exists(path)) return path;
        }
        throw new FileNotFoundException("Node.js is not installed in Program Files.");
    }
    static ProcessStartInfo CreateStartInfo(string arguments,string workingDirectory) {
        return new ProcessStartInfo {
            FileName=FindNode(),Arguments=arguments,WorkingDirectory=workingDirectory,
            UseShellExecute=false,CreateNoWindow=true,RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true,
            StandardOutputEncoding=Encoding.UTF8,StandardErrorEncoding=Encoding.UTF8,
        };
    }
    internal static bool TestUtf8Output(string workingDirectory) {
        var info=CreateStartInfo("-e \"process.stdout.write(String.fromCodePoint(0x1F525)+' 2 NEW LIMITEDS')\"",workingDirectory);
        info.EnvironmentVariables.Remove("NODE_OPTIONS");
        using(var p=Process.Start(info)) {
            if(p==null)return false;
            if(!p.WaitForExit(5000)){p.Kill();return false;}
            return p.ExitCode==0&&p.StandardOutput.ReadToEnd()=="\U0001F525 2 NEW LIMITEDS";
        }
    }
    internal void Start(string script, string credentialPath, bool paired, bool personalPresence, Action<string> onLine, Action<int> exited) {
        job = CreateJobObject(IntPtr.Zero,null);
        var limits = new Limits();
        limits.Basic.Flags = 0x2000; // KILL_ON_JOB_CLOSE
        if (job == IntPtr.Zero || !SetInformationJobObject(job,9,ref limits,(uint)Marshal.SizeOf(typeof(Limits)))) {
            Dispose(); throw new InvalidOperationException("Windows could not supervise the relay.");
        }
        try {
            Child = new Process();
            Child.StartInfo = CreateStartInfo("\""+script+"\""+" --tray-stream",Path.GetDirectoryName(script));
            Child.StartInfo.EnvironmentVariables.Remove("NODE_OPTIONS");
            Child.StartInfo.EnvironmentVariables.Remove("NODE_TLS_REJECT_UNAUTHORIZED");
            Child.StartInfo.EnvironmentVariables.Remove("NODE_EXTRA_CA_CERTS");
            Child.StartInfo.EnvironmentVariables["EF_PRESENCE_TRAY"]="1";
            Child.StartInfo.EnvironmentVariables["EF_PRESENCE_PERSONAL"]=personalPresence?"1":"0";
            Child.StartInfo.EnvironmentVariables["EF_PRESENCE_STATE_DIR"]=Path.GetFullPath(Path.Combine(Path.GetDirectoryName(script),"..","Data"));
            Child.OutputDataReceived += delegate(object sender, DataReceivedEventArgs args) { if(args.Data != null) onLine(args.Data); };
            Child.ErrorDataReceived += delegate(object sender, DataReceivedEventArgs args) { };
            Child.EnableRaisingEvents = true;
            Child.Exited += delegate(object sender, EventArgs args) {
                try { exited(((Process)sender).ExitCode); } catch(InvalidOperationException) {}
            };
            Child.Start();
            if (!AssignProcessToJobObject(job,Child.Handle)) throw new InvalidOperationException("Windows could not attach the relay to its parent.");
            Child.BeginOutputReadLine(); Child.BeginErrorReadLine();
            UseSecret(credentialPath, b=> {
                var pipe=Child.StandardInput.BaseStream;
                pipe.Write(b,0,b.Length);
                var end=System.Text.Encoding.ASCII.GetBytes("END_CREDENTIALS\n");
                pipe.Write(end,0,end.Length);
                pipe.Flush();
            }, paired);
        } catch { Dispose(); throw; }
    }
    internal void RequestPersonalCheck(string id) {
        if(Child==null||Child.HasExited||!System.Text.RegularExpressions.Regex.IsMatch(id,@"\A[0-9a-f]{32}\z"))
            throw new InvalidOperationException();
        WriteControl("CHECK_PERSONAL "+id);
    }
    internal void SetPersonalActivity(bool enabled) { WriteControl(enabled?"PERSONAL_ACTIVITY on":"PERSONAL_ACTIVITY off"); }
    void WriteControl(string command) {
        if(Child==null||Child.HasExited)throw new InvalidOperationException();
        var bytes=System.Text.Encoding.ASCII.GetBytes(command+"\n");
        var pipe=Child.StandardInput.BaseStream;
        pipe.Write(bytes,0,bytes.Length);pipe.Flush();
    }
    public void Dispose() {
        if (job != IntPtr.Zero) { CloseHandle(job); job=IntPtr.Zero; }
        if (Child != null) {
            try { if(!Child.HasExited) { Child.Kill(); Child.WaitForExit(2000); } } catch {}
            Child.Dispose(); Child=null;
        }
    }
}
