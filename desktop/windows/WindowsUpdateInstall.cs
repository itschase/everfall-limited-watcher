using System;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Text.RegularExpressions;
using System.Threading;

internal static class WindowsUpdateInstall {
    static readonly string[] RuntimeFiles={"presence.mjs","watcher-activity.mjs","Watcher-brand.ico"};
    const string ExeName="EF Limited Presence.exe";
    const string Instance="Local\\EF-Limited-Presence-1571958001928245378";
    internal enum Outcome { Applied, Restored, RecoveryRequired }
    internal static Version AppVersion() {
        var v=Assembly.GetExecutingAssembly().GetName().Version;
        return new Version(v.Major,v.Minor,v.Build);
    }
    internal static string ActiveRuntime(string root) {
        string versioned=Path.Combine(root,"Runtime-"+AppVersion());
        return Directory.Exists(versioned)?versioned:Path.Combine(root,"Runtime");
    }
    static bool SafeExistingFile(string path) {
        return File.Exists(path)&&(File.GetAttributes(path)&FileAttributes.ReparsePoint)==0;
    }
    static bool SafeExistingDirectory(string path) {
        return Directory.Exists(path)&&(File.GetAttributes(path)&FileAttributes.ReparsePoint)==0;
    }
    static string Arg(string path) {return "\""+path.TrimEnd('\\')+"\"";}
    static string Name(string stage,string nonce) {return "Local\\EFWindowsUpdate-"+stage+"-"+nonce;}
    internal static bool ValidNonce(string n) {
        return n!=null&&Regex.IsMatch(n,@"\A[0-9a-f]{32}\z");
    }
    internal static void SignalLaunched(string nonce) {
        if(!ValidNonce(nonce))return;
        try {
            if(!SafeExistingDirectory(ActiveRuntime(AppDomain.CurrentDomain.BaseDirectory)))return;
            foreach(string file in RuntimeFiles)if(!SafeExistingFile(Path.Combine(ActiveRuntime(AppDomain.CurrentDomain.BaseDirectory),file)))return;
            using(var ready=EventWaitHandle.OpenExisting(Name("launched",nonce)))ready.Set();
        } catch(WaitHandleCannotBeOpenedException) {}
    }
    internal static bool TryClaimStartupUpdate(string root,Version installed,bool fullyPaired,bool receiverStarted,bool updateRelaunch,out Version claimed) {
        claimed=null;
        if(!fullyPaired||receiverStarted||updateRelaunch)return false;
        try {
            root=WindowsReleaseUpdates.RequireNormalTree(root);
            string updates=Path.Combine(root,"Updates");
            if(!SafeExistingDirectory(updates))return false;
            Version selected=null;
            foreach(string ready in Directory.EnumerateDirectories(updates,"Ready-*",SearchOption.TopDirectoryOnly)) {
                if(!SafeExistingDirectory(ready))continue;
                string name=Path.GetFileName(ready);
                var version=WindowsReleaseUpdates.StableVersion("windows-presence-v"+name.Substring(6));
                if(version==null||version.CompareTo(installed)<=0)continue;
                string zip=Path.Combine(ready,"EF-Limited-Presence-"+version+"-windows-x64.zip");
                if(!SafeExistingFile(zip))continue;
                var size=new FileInfo(zip).Length;
                if(size<=0||size>16*1024*1024)continue;
                if(selected==null||version.CompareTo(selected)>0)selected=version;
            }
            if(selected==null)return false;
            // Bound automatic retries without permanently blocking a version after one failed apply.
            // The marker is never trusted for the digest; the helper verifies GitHub again.
            string attempt=Path.Combine(updates,"auto-attempt-"+selected+".marker");
            if(File.Exists(attempt)) {
                if(!SafeExistingFile(attempt)||DateTime.UtcNow-File.GetLastWriteTimeUtc(attempt)<TimeSpan.FromMinutes(10))return false;
                File.Delete(attempt);
            }
            using(var file=new FileStream(attempt,FileMode.CreateNew,FileAccess.Write,FileShare.None)) {
                file.WriteByte(1);
                file.Flush(true);
            }
            claimed=selected;
            return true;
        } catch(IOException){return false;} catch(UnauthorizedAccessException){return false;}
    }
    internal static bool TryPrepareHelper(string appRoot,Version version,Func<bool> canCommit,Action beginQuit,bool showAfterUpdate=false) {
        string temp=null;
        try {
            string root=WindowsReleaseUpdates.RequireNormalTree(appRoot);
            string updates=WindowsReleaseUpdates.NormalDirectory(Path.Combine(root,"Updates"));
            string nonce=Guid.NewGuid().ToString("N");
            temp=Path.Combine(updates,"apply-"+nonce+".exe");
            File.Copy(Path.Combine(root,ExeName),temp,false);
            using(var prepared=new EventWaitHandle(false,EventResetMode.ManualReset,Name("prepared",nonce)))
            using(var commit=new EventWaitHandle(false,EventResetMode.ManualReset,Name("commit",nonce)))
            using(var helper=Process.Start(new ProcessStartInfo(temp,"--apply-worker "+Arg(root)+" "+
                Process.GetCurrentProcess().Id.ToString(CultureInfo.InvariantCulture)+" "+nonce+" "+version+(showAfterUpdate?" show":""))
                {UseShellExecute=false,CreateNoWindow=true,WorkingDirectory=updates})) {
                if(helper==null)return false;
                using(var failed=new ManualResetEvent(false)) {
                    helper.EnableRaisingEvents=true;
                    EventHandler notice=(s,e)=>{try{failed.Set();}catch(ObjectDisposedException){}};
                    helper.Exited+=notice;
                    try {
                        if(helper.HasExited||WaitHandle.WaitAny(new WaitHandle[]{prepared,failed},TimeSpan.FromSeconds(55))!=0||
                            helper.HasExited||!canCommit())return false;
                    } finally{helper.Exited-=notice;}
                }
                commit.Set();
                beginQuit();
                return true;
            }
        } catch {
            return false;
        }
        // Helper file may still be in use. It contains only the signed package's app binary;
        // keep it under Updates until the operator removes old update files.
    }
    internal static int RunHelper(string[] args) {
        if((args.Length!=5&&args.Length!=6)||(args.Length==6&&args[5]!="show")||!ValidNonce(args[3]))return 2;
        bool showAfterUpdate=args.Length==6;
        Version expected; int pid;
        if(!Version.TryParse(args[4],out expected)||expected.Revision>=0||expected.CompareTo(AppVersion())<=0||
            !Int32.TryParse(args[2],NumberStyles.None,CultureInfo.InvariantCulture,out pid)||pid<=0)return 2;
        try {
            string root=WindowsReleaseUpdates.RequireNormalTree(args[1]);
            string target=Path.Combine(root,ExeName),nonce=args[3];
            string helper=Path.Combine(root,"Updates","apply-"+nonce+".exe");
            if(!String.Equals(Assembly.GetExecutingAssembly().Location,helper,StringComparison.OrdinalIgnoreCase))return 2;
            using(var parent=Process.GetProcessById(pid))
            using(var prepared=EventWaitHandle.OpenExisting(Name("prepared",nonce)))
            using(var commit=EventWaitHandle.OpenExisting(Name("commit",nonce))) {
                if(!String.Equals(parent.MainModule.FileName,target,StringComparison.OrdinalIgnoreCase)||!SafeExistingFile(target))return 2;
                string oldDigest=WindowsReleaseUpdates.FileDigest(target);
                var fresh=WindowsReleaseUpdates.CheckAndStage(root,AppVersion());
                if(fresh.Release==null||!fresh.Release.Version.Equals(expected))return 3;
                string transaction=Path.Combine(root,"Updates","Transaction-"+nonce);
                if(Directory.Exists(transaction))return 3;
                WindowsReleaseUpdates.NormalDirectory(transaction);
                string workingRuntime=Path.Combine(transaction,"Runtime");
                Directory.CreateDirectory(workingRuntime);
                string workingExe=Path.Combine(transaction,"New.exe");
                string runtime=Path.Combine(root,"Runtime-"+expected);
                if(Directory.Exists(runtime)||File.Exists(runtime))return 3;
                // The helper researched a fresh trusted digest before the old app receives permission to stop.
                if(!SafeExistingFile(fresh.PackagePath))return 3;
                ExtractPrepared(fresh.PackagePath,fresh.Release.Digest,workingExe,workingRuntime);
                prepared.Set();
                if(!commit.WaitOne(TimeSpan.FromSeconds(20))||!parent.WaitForExit(20000))return 3;
                Outcome outcome;
                using(var mutex=new Mutex(false,Instance)) {
                    bool owned=false;
                    try {
                        try{owned=mutex.WaitOne(4000);}catch(AbandonedMutexException){owned=true;}
                        if(!owned)return 3; // Another instance holds the app lock; do not touch its files.
                        if(!SafeExistingFile(target)||WindowsReleaseUpdates.FileDigest(target)!=oldDigest)outcome=Outcome.RecoveryRequired;
                        else if(!SafeExistingDirectory(workingRuntime)||Directory.Exists(runtime))outcome=Outcome.Restored;
                        else outcome=InstallAtomic(target,runtime,workingExe,workingRuntime,transaction,
                            () => {
                                // The new instance needs to take the normal tray mutex itself.
                                mutex.ReleaseMutex();owned=false;
                                bool launched=false;
                                try {launched=LaunchAndWait(target,nonce,null,showAfterUpdate);return launched;}
                                finally {
                                    if(!launched) {
                                        try{owned=mutex.WaitOne(2000);}catch(AbandonedMutexException){owned=true;}
                                    }
                                }
                            },()=>owned);
                    } finally {if(owned)mutex.ReleaseMutex();}
                }
                RecordOutcome(root,outcome);
                if(outcome==Outcome.Restored)TryLaunchPrevious(target,showAfterUpdate);
                if(outcome==Outcome.RecoveryRequired)AlertRecovery();
                return outcome==Outcome.Applied?0:4;
            }
        } catch {
            return 3; // Running app not modified if failure happened before commit.
        }
    }
    static bool LaunchAndWait(string target,string nonce,bool? fixture=null,bool showAfterUpdate=false) {
        using(var ready=new EventWaitHandle(false,EventResetMode.ManualReset,Name("launched",nonce)))
        using(var next=Process.Start(new ProcessStartInfo(target,fixture.HasValue?"--self-test-update-ready "+nonce+" "+(fixture.Value?"true":"false"):(showAfterUpdate?"--show":"--tray")+" --update-ready "+nonce)
            {UseShellExecute=false,CreateNoWindow=true,WorkingDirectory=Path.GetDirectoryName(target)})) {
            if(next==null)return false;
            if(ready.WaitOne(TimeSpan.FromSeconds(fixture.HasValue?1:12))&&!next.HasExited)return true;
            if(!next.HasExited){try{next.Kill();next.WaitForExit(5000);}catch(InvalidOperationException){}}
            return false;
        }
    }
    static void TryLaunchPrevious(string target,bool showAfterUpdate) {
        try {Process.Start(new ProcessStartInfo(target,showAfterUpdate?"":"--tray"){UseShellExecute=false,CreateNoWindow=true,WorkingDirectory=Path.GetDirectoryName(target)});}
        catch{}
    }
    static void RecordOutcome(string root,Outcome outcome) {
        try{File.WriteAllText(Path.Combine(root,"Updates","last-apply-result.txt"),outcome.ToString());}catch(IOException){}catch(UnauthorizedAccessException){}
    }
    static void AlertRecovery() {
        System.Windows.Forms.MessageBox.Show("The update was not able to restore the previous executable automatically. Keep the Updates folder; it contains the last verified backup.","EF Limited Presence update");
    }
    internal static Outcome InstallAtomic(string installedExe,string destinationRuntime,string newExe,string sourceRuntime,string transaction,Func<bool> launch,Func<bool> canRestore=null) {
        string backup=Path.Combine(transaction,"Backup.exe");
        string rejected=Path.Combine(transaction,"Rejected.exe");
        if(File.Exists(backup)||File.Exists(rejected)||Directory.Exists(destinationRuntime))return Outcome.Restored;
        string oldHash=WindowsReleaseUpdates.FileDigest(installedExe);
        bool runtimePublished=false,swapped=false;
        try {
            Directory.Move(sourceRuntime,destinationRuntime);
            runtimePublished=true;
            File.Replace(newExe,installedExe,backup);
            swapped=true;
            if(launch())return Outcome.Applied;
        } catch {}
        try {
            if(swapped||!SafeExistingFile(installedExe)||WindowsReleaseUpdates.FileDigest(installedExe)!=oldHash) {
                if((canRestore!=null&&!canRestore())||!SafeExistingFile(backup)||WindowsReleaseUpdates.FileDigest(backup)!=oldHash)
                    throw new IOException();
                string restoration=Path.Combine(transaction,"Restore.exe");
                File.Copy(backup,restoration,false);
                if(SafeExistingFile(installedExe))File.Replace(restoration,installedExe,rejected);
                else File.Move(restoration,installedExe);
            }
            if(WindowsReleaseUpdates.FileDigest(installedExe)!=oldHash)throw new IOException();
        } catch {
            // Preserve the independently verified previous executable for manual recovery.
            return Outcome.RecoveryRequired;
        }
        if(runtimePublished)try{Directory.Move(destinationRuntime,sourceRuntime);}catch(IOException){}
        return Outcome.Restored;
    }
    internal static bool TestStartupGate(string isolatedRoot) {
        string fixture=Path.Combine(isolatedRoot,"update-gate-"+Guid.NewGuid().ToString("N"));
        string updates=Path.Combine(fixture,"Updates");
        Directory.CreateDirectory(updates);
        foreach(string version in new[]{"1.0.0","1.2.0","1.3.0","1.4.0-beta"}) {
            string ready=Path.Combine(updates,"Ready-"+version);
            Directory.CreateDirectory(ready);
            File.WriteAllText(Path.Combine(ready,"EF-Limited-Presence-"+version+"-windows-x64.zip"),"offline pending fixture");
        }
        var current=new Version(1,2,0);
        Version claimed;
        if(TryClaimStartupUpdate(fixture,current,false,false,false,out claimed)||
           TryClaimStartupUpdate(fixture,current,true,true,false,out claimed)||
           TryClaimStartupUpdate(fixture,current,true,false,true,out claimed)||
           TryClaimStartupUpdate(fixture,new Version(1,3,0),true,false,false,out claimed))return false;
        if(!TryClaimStartupUpdate(fixture,current,true,false,false,out claimed)||claimed.ToString()!="1.3.0")return false;
        if(TryClaimStartupUpdate(fixture,current,true,false,false,out claimed))return false;
        File.SetLastWriteTimeUtc(Path.Combine(updates,"auto-attempt-1.3.0.marker"),DateTime.UtcNow.AddMinutes(-11));
        if(!TryClaimStartupUpdate(fixture,current,true,false,false,out claimed)||claimed.ToString()!="1.3.0")return false;
        string next=Path.Combine(updates,"Ready-1.4.0");
        Directory.CreateDirectory(next);
        File.WriteAllText(Path.Combine(next,"EF-Limited-Presence-1.4.0-windows-x64.zip"),"different offline pending fixture");
        return TryClaimStartupUpdate(fixture,current,true,false,false,out claimed)&&claimed.ToString()=="1.4.0";
    }
    internal static int SelfTestReadyHelper(string[] args) {
        if(args.Length!=3||!ValidNonce(args[1])||Path.GetFileName(Assembly.GetExecutingAssembly().Location)!="UpdateFixture.exe")return 2;
        if(args[2]=="false")return 1;
        using(var started=EventWaitHandle.OpenExisting(Name("launched",args[1])))started.Set();
        Thread.Sleep(2500);
        return 0;
    }
    internal static bool TestProcessHandshake(string isolatedRoot) {
        string fixture=Path.Combine(isolatedRoot,"update-probe-"+Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(fixture);
        string app=Path.Combine(fixture,"UpdateFixture.exe");
        File.Copy(Assembly.GetExecutingAssembly().Location,app);
        return LaunchAndWait(app,Guid.NewGuid().ToString("N"),true)&&
               !LaunchAndWait(app,Guid.NewGuid().ToString("N"),false);
    }
    internal static bool TestTransaction(string isolatedRoot) {
        foreach(bool launchSuccess in new[]{true,false}) {
            string fixture=Path.Combine(isolatedRoot,"update-txn-"+Guid.NewGuid().ToString("N"));
            string data=Path.Combine(fixture,"Data");
            string oldRuntime=Path.Combine(fixture,"Runtime");
            string newRuntime=Path.Combine(fixture,"Runtime-1.3.0");
            string transaction=Path.Combine(fixture,"Updates","Transaction");
            string payload=Path.Combine(transaction,"Runtime");
            Directory.CreateDirectory(data);Directory.CreateDirectory(oldRuntime);Directory.CreateDirectory(payload);
            string marker=Path.Combine(data,"operator-sentinel.txt");
            File.WriteAllText(marker,"unchanged");
            string originalRuntime=Path.Combine(oldRuntime,"presence.mjs");
            File.WriteAllText(originalRuntime,"old runtime");
            string installed=Path.Combine(fixture,ExeName);
            string candidate=Path.Combine(transaction,"New.exe");
            File.WriteAllText(installed,"old executable");File.WriteAllText(candidate,"new executable");
            File.WriteAllText(Path.Combine(payload,"presence.mjs"),"new runtime");
            bool observed=false;
            var result=InstallAtomic(installed,newRuntime,candidate,payload,transaction,()=>{
                observed=File.ReadAllText(installed)=="new executable"&&
                    File.ReadAllText(Path.Combine(newRuntime,"presence.mjs"))=="new runtime";
                return launchSuccess;
            });
            if(!observed||File.ReadAllText(marker)!="unchanged"||File.ReadAllText(originalRuntime)!="old runtime"||
               File.ReadAllText(Path.Combine(transaction,"Backup.exe"))!="old executable")return false;
            if(launchSuccess) {
                if(result!=Outcome.Applied||File.ReadAllText(installed)!="new executable"||!Directory.Exists(newRuntime))return false;
            } else {
                if(result!=Outcome.Restored||File.ReadAllText(installed)!="old executable"||Directory.Exists(newRuntime))return false;
            }
        }
        return true;
    }
    static void ExtractPrepared(string archive,string digest,string newExe,string runtime) {
        using(var input=File.OpenRead(archive)) {
            if(WindowsReleaseUpdates.StreamDigest(input)!=digest)throw new InvalidDataException();
            input.Position=0;
            using(var zip=new ZipArchive(input,ZipArchiveMode.Read,false)) {
                foreach(var name in RuntimeFiles)Extract(zip.GetEntry("Runtime/"+name),Path.Combine(runtime,name),1024*1024);
                Extract(zip.GetEntry(ExeName),newExe,8*1024*1024);
            }
        }
    }
    static void Extract(ZipArchiveEntry entry,string target,int cap) {
        if(entry==null||entry.Length<=0||entry.Length>cap)throw new InvalidDataException();
        using(var source=entry.Open())
        using(var dest=new FileStream(target,FileMode.CreateNew,FileAccess.Write,FileShare.None)) {
            var buffer=new byte[8192];int count=0;
            while(true) {
                int read=source.Read(buffer,0,buffer.Length);
                if(read==0)break;
                count+=read;if(count>cap)throw new InvalidDataException();
                dest.Write(buffer,0,read);
            }
            if(count!=entry.Length)throw new InvalidDataException();
        }
    }
}
