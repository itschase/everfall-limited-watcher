using System;
using System.IO;
using System.Globalization;
using System.Threading;
using System.Collections.Generic;

internal sealed class PresenceHistory {
    internal const int Limit = 60;
    static readonly Dictionary<string,string> Labels=new Dictionary<string,string> {
        {"connected","Connected to Discord"},
        {"reconnect","Discord reconnecting"},
        {"stopped","Discord relay stopped"},
        {"website-ok","Website connected"},
        {"website-error","Website unavailable"},
        {"activity","Discord activity updated"},
        {"pairing-lost","Website pairing rejected"},
        {"settings-changed","Website pairing changed"},
        {"pairing-reset","Local website pairing reset"},
    };
    readonly string path;
    readonly List<Entry> entries=new List<Entry>();
    readonly object gate=new object();
    readonly ManualResetEvent idle=new ManualResetEvent(true);
    bool writing;
    string[] queued;
    internal sealed class Entry {
        internal readonly long Time;
        internal readonly string Kind;
        internal string Label {get{return Labels[Kind];}}
        internal Entry(long time,string kind){Time=time;Kind=kind;}
    }
    internal PresenceHistory(string file) {
        path=file;
        try {
            if(!File.Exists(path)||new FileInfo(path).Length>32768)return;
            foreach(string line in File.ReadLines(path)) {
                var fields=line.Split('|');long time;
                if(fields.Length!=2||!Int64.TryParse(fields[0],NumberStyles.None,CultureInfo.InvariantCulture,out time)||
                  time<=0||time>253402300799999||!Labels.ContainsKey(fields[1]))continue;
                Append(time,fields[1]);
            }
        } catch(IOException){} catch(UnauthorizedAccessException){}
    }
    bool Append(long time,string kind) {
        if(!Labels.ContainsKey(kind)||(entries.Count>0&&entries[entries.Count-1].Kind==kind))return false;
        entries.Add(new Entry(time,kind));
        if(entries.Count>Limit)entries.RemoveAt(0);
        return true;
    }
    internal void Record(string kind,long at) {
        lock(gate) {
            if(!Append(at,kind))return;
            var serial=new List<string>();
            foreach(var entry in entries)serial.Add(entry.Time.ToString(CultureInfo.InvariantCulture)+"|"+entry.Kind);
            queued=serial.ToArray();
            if(writing)return;
            writing=true;idle.Reset();
            ThreadPool.QueueUserWorkItem(_=>WriteQueued());
        }
    }
    void WriteQueued() {
        for(;;) {
            string[] next;
            lock(gate) {
                next=queued;queued=null;
                if(next==null){writing=false;idle.Set();return;}
            }
            try {
                Directory.CreateDirectory(Path.GetDirectoryName(path));
                string temp=path+".tmp";
                File.WriteAllLines(temp,next);
                if(File.Exists(path))File.Replace(temp,path,null);
                else File.Move(temp,path);
            } catch(IOException){} catch(UnauthorizedAccessException){}
        }
    }
    internal bool Flush(int timeoutMilliseconds) {return idle.WaitOne(timeoutMilliseconds);}
    internal Entry[] Recent() {
        Entry[] result;
        lock(gate)result=entries.ToArray();
        Array.Reverse(result);
        return result;
    }
}
