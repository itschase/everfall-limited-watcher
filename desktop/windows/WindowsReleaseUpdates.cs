using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;

internal static class WindowsReleaseUpdates {
    // EF Limited repository ID stays stable across GitHub renames.
    const string Repo="https://api.github.com/repositories/1460423476";
    const int MaxDownload=16*1024*1024, MaxMetadata=1024*1024;
    static readonly Dictionary<string,int> Entries = new Dictionary<string,int>(StringComparer.Ordinal) {
        {"EF Limited Presence.exe",8*1024*1024},
        {"Read me.txt",64*1024},
        {"Runtime/presence.mjs",256*1024},
        {"Runtime/watcher-activity.mjs",256*1024},
        {"Runtime/Watcher-brand.ico",1024*1024},
    };
    internal sealed class Candidate {
        internal Version Version;
        internal string Name, Digest;
        internal long Size, AssetId;
    }
    internal sealed class Result {
        internal string Message, StagedDirectory, PackagePath;
        internal Candidate Release;
        internal Result(string message,string stagedDirectory=null,string packagePath=null,Candidate release=null) {
            Message=message;StagedDirectory=stagedDirectory;PackagePath=packagePath;Release=release;
        }
    }
    static object Get(IDictionary<string,object> d,string k){object v;return d.TryGetValue(k,out v)?v:null;}
    static long Number(object value) {
        if(value is int)return (int)value;
        if(value is long)return (long)value;
        return -1;
    }
    internal static Version StableVersion(string tag) {
        if(tag==null||!Regex.IsMatch(tag,@"\Awindows-presence-v(0|[1-9][0-9]{0,5})\.(0|[1-9][0-9]{0,5})\.(0|[1-9][0-9]{0,5})\z"))return null;
        Version version;
        return Version.TryParse(tag.Substring("windows-presence-v".Length),out version)?version:null;
    }
    internal static Candidate FindCandidate(string json,Version current) {
        var list=new JavaScriptSerializer{MaxJsonLength=MaxMetadata,RecursionLimit=24}.DeserializeObject(json) as object[];
        if(list==null)throw new InvalidDataException();
        Version newest=null; IDictionary<string,object> latest=null;
        foreach(var item in list) {
            var release=item as IDictionary<string,object>;
            if(release==null||!Object.Equals(Get(release,"draft"),false)||!Object.Equals(Get(release,"prerelease"),false))continue;
            var version=StableVersion(Get(release,"tag_name") as string);
            if(version==null||version.CompareTo(current)<=0)continue;
            if(newest==null||version.CompareTo(newest)>0){newest=version;latest=release;}
            else if(version.Equals(newest))throw new InvalidDataException();
        }
        if(latest==null)return null;
        string name="EF-Limited-Presence-"+newest+"-windows-x64.zip";
        var assets=Get(latest,"assets") as object[];
        Candidate result=null;
        if(assets!=null)foreach(var item in assets) {
            var asset=item as IDictionary<string,object>;
            if(asset==null||!Object.Equals(Get(asset,"name"),name))continue;
            if(result!=null)throw new InvalidDataException();
            string digest=Get(asset,"digest") as string;
            long size=Number(Get(asset,"size")),id=Number(Get(asset,"id"));
            if(digest==null||!Regex.IsMatch(digest,@"\Asha256:[0-9a-f]{64}\z")||size<=0||size>MaxDownload||id<=0||
                !Object.Equals(Get(asset,"state"),"uploaded"))throw new InvalidDataException();
            result=new Candidate{Version=newest,Name=name,Digest=digest.Substring(7),Size=size,AssetId=id};
        }
        if(result==null)throw new InvalidDataException(); // Don't fall back if the newest release is unverified.
        return result;
    }
    static bool IsDownloadTarget(Uri uri) {
        return uri.IsAbsoluteUri&&uri.Scheme=="https"&&uri.IsDefaultPort&&String.IsNullOrEmpty(uri.UserInfo)&&
            String.IsNullOrEmpty(uri.Fragment)&&(uri.Host=="release-assets.githubusercontent.com"||uri.Host=="objects.githubusercontent.com");
    }
    static HttpResponseMessage Fetch(HttpClient client,Uri initial,string accept,bool download,CancellationToken token) {
        var url=initial;
        for(int i=0;i<3;i++) {
            using(var request=new HttpRequestMessage(HttpMethod.Get,url)) {
                request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue(accept));
                var response=client.SendAsync(request,HttpCompletionOption.ResponseHeadersRead,token).GetAwaiter().GetResult();
                if(response.StatusCode==HttpStatusCode.OK)return response;
                int status=(int)response.StatusCode;
                Uri destination=response.Headers.Location;response.Dispose();
                if(!download||status<300||status>=400||destination==null||
                    !destination.IsAbsoluteUri||!IsDownloadTarget(destination))throw new InvalidDataException();
                url=destination;
            }
        }
        throw new InvalidDataException();
    }
    static long CopyBounded(Stream input,Stream output,long limit,CancellationToken token) {
        var buffer=new byte[8192];
        long count=0;
        while(true) {
            token.ThrowIfCancellationRequested();
            int read=input.ReadAsync(buffer,0,buffer.Length,token).GetAwaiter().GetResult();
            if(read==0)return count;
            count+=read;
            if(count>limit)throw new InvalidDataException();
            output.Write(buffer,0,read);
        }
    }
    internal static string FileDigest(string path) {
        using(var file=File.OpenRead(path))return StreamDigest(file);
    }
    internal static string StreamDigest(Stream file) {
        using(var sha=SHA256.Create())return BitConverter.ToString(sha.ComputeHash(file)).Replace("-","").ToLowerInvariant();
    }
    internal static void Audit(string path,string scratch,Version version,CancellationToken token) {
        var seen=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        using(var input=File.OpenRead(path))
        using(var zip=new ZipArchive(input,ZipArchiveMode.Read,false)) {
            if(zip.Entries.Count!=Entries.Count)throw new InvalidDataException();
            foreach(var entry in zip.Entries) {
                int cap;
                int mode=(entry.ExternalAttributes >> 16) & 0xf000;
                if(!Entries.TryGetValue(entry.FullName,out cap)||!seen.Add(entry.FullName)||entry.Length<=0||entry.Length>cap||
                    (mode!=0 && mode!=0x8000)||(entry.ExternalAttributes & 0x410)!=0)
                    throw new InvalidDataException();
                using(var data=entry.Open()) {
                    if(entry.FullName=="EF Limited Presence.exe") {
                        using(var output = new FileStream(scratch,FileMode.CreateNew,FileAccess.Write,FileShare.None))
                            if(CopyBounded(data,output,cap,token)!=entry.Length)throw new InvalidDataException();
                        var exe=FileVersionInfo.GetVersionInfo(scratch);
                        if(exe.FileMajorPart!=version.Major||exe.FileMinorPart!=version.Minor||exe.FileBuildPart!=version.Build||
                           exe.FilePrivatePart!=0||exe.ProductName!="EF Limited Presence")throw new InvalidDataException();
                    } else if(CopyBounded(data,Stream.Null,cap,token)!=entry.Length)throw new InvalidDataException();
                }
            }
        }
    }
    internal static bool SelfTest(string root,string executable) {
        var current=new Version(1,1,0);
        string digest="sha256:"+new string('a',64);
        string asset="{\"name\":\"EF-Limited-Presence-1.2.0-windows-x64.zip\",\"state\":\"uploaded\",\"size\":139000,\"id\":123,\"digest\":\""+digest+"\"}";
        string release="{\"tag_name\":\"windows-presence-v1.2.0\",\"draft\":false,\"prerelease\":false,\"assets\":["+asset+"]}";
        string older="{\"tag_name\":\"windows-presence-v1.0.0\",\"draft\":false,\"prerelease\":false,\"assets\":[]}";
        string unrelated=release.Replace("windows-presence-v1.2.0","v10.0.0");
        string prerelease=release.Replace("windows-presence-v1.2.0","windows-presence-v12.0.0").Replace("\"prerelease\":false","\"prerelease\":true");
        var selected=FindCandidate("["+unrelated+","+prerelease+","+older+","+release+"]",current);
        if(selected==null||selected.Version.ToString()!="1.2.0"||selected.Digest!=digest.Substring(7)||
           FindCandidate("["+unrelated+","+older+"]",current)!=null)return false;
        if(IsDownloadTarget(new Uri("http://release-assets.githubusercontent.com/p"))||
           IsDownloadTarget(new Uri("https://release-assets.githubusercontent.com.forged.example/p"))||
           !IsDownloadTarget(new Uri("https://release-assets.githubusercontent.com/p")))return false;
        bool rejected=false;
        try{FindCandidate("["+release.Replace(digest,"sha1:00")+"]",current);}catch(InvalidDataException){rejected=true;}
        if(!rejected)return false;
        string stem=Path.Combine(root,"updater-self-test-"+Guid.NewGuid().ToString("N"));
        string archive=stem+".zip",scratch=stem+".verify",invalid=stem+".bad.zip";
        try {
            var v=FileVersionInfo.GetVersionInfo(executable);
            var expected=new Version(v.FileMajorPart,v.FileMinorPart,v.FileBuildPart);
            foreach(var path in new[]{archive,invalid}) {
                using(var f=File.Create(path))using(var zip=new ZipArchive(f,ZipArchiveMode.Create)) {
                    foreach(var kv in Entries) {
                        string name=path==invalid && kv.Key=="Read me.txt"?"../Data/bot-token.dpapi":kv.Key;
                        using(var dst=zip.CreateEntry(name).Open()) {
                            if(kv.Key=="EF Limited Presence.exe")using(var src=File.OpenRead(executable)){src.CopyTo(dst);}
                            else dst.WriteByte(42);
                        }
                    }
                }
            }
            Audit(archive,scratch,expected,CancellationToken.None);
            File.Delete(scratch);
            rejected=false;
            try{Audit(invalid,scratch,expected,CancellationToken.None);}catch(InvalidDataException){rejected=true;}
            return rejected;
        } finally {
            foreach(string path in new[]{archive,scratch,invalid})File.Delete(path);
        }
    }
    internal static string RequireNormalTree(string path) {
        string root=Path.GetFullPath(path);
        for(var dir=new DirectoryInfo(root);dir!=null;dir=dir.Parent) {
            if(!dir.Exists||(dir.Attributes&FileAttributes.ReparsePoint)!=0)throw new IOException();
        }
        return root;
    }
    internal static string NormalDirectory(string path) {
        var directory=Directory.CreateDirectory(path);
        if((directory.Attributes & FileAttributes.ReparsePoint)!=0)throw new IOException();
        return directory.FullName;
    }
    internal static Result CheckAndStage(string appRoot,Version current) {
        string downloadPath=null,scratch=null;
        try {
            // Legacy csc builds can default to SSL 3.0/TLS 1.0, which GitHub rejects.
            // Keep OS defaults when available, otherwise explicitly require TLS 1.2.
            if((int)ServicePointManager.SecurityProtocol!=0)
                ServicePointManager.SecurityProtocol=SecurityProtocolType.Tls12;
            using(var deadline=new CancellationTokenSource(45000))
            using(var handler=new HttpClientHandler{AllowAutoRedirect=false,UseCookies=false})
            using(var client=new HttpClient(handler)) {
                var token=deadline.Token;
                client.DefaultRequestHeaders.UserAgent.ParseAdd("EF-Limited-Presence-Windows/1");
                Candidate release;
                using(var response=Fetch(client,new Uri(Repo+"/releases?per_page=30"),"application/vnd.github+json",false,token))
                using(var input=response.Content.ReadAsStreamAsync().GetAwaiter().GetResult())
                using(var body=new MemoryStream()) {
                    CopyBounded(input,body,MaxMetadata,token);
                    release=FindCandidate(new UTF8Encoding(false,true).GetString(body.ToArray()),current);
                }
                if(release==null)return new Result("No newer Windows presence release was found.");
                string root=RequireNormalTree(appRoot);
                var updates=NormalDirectory(Path.Combine(root,"Updates"));
                var ready=Path.Combine(updates,"Ready-"+release.Version);
                if(Directory.Exists(ready))NormalDirectory(ready);
                var zipPath=Path.Combine(ready,release.Name);
                var suffix=Guid.NewGuid().ToString("N");
                scratch=Path.Combine(updates,suffix+".verify");
                if(File.Exists(zipPath)) {
                    if((File.GetAttributes(zipPath)&FileAttributes.ReparsePoint)!=0||new FileInfo(zipPath).Length!=release.Size||FileDigest(zipPath)!=release.Digest)
                        throw new InvalidDataException();
                    Audit(zipPath,scratch,release.Version,token);
                    return new Result("Verified Windows update "+release.Version+" is staged.",ready,zipPath,release);
                }
                downloadPath=Path.Combine(updates,suffix+".download");
                using(var response=Fetch(client,new Uri(Repo+"/releases/assets/"+release.AssetId.ToString(CultureInfo.InvariantCulture)),
                    "application/octet-stream",true,token))
                using(var input=response.Content.ReadAsStreamAsync().GetAwaiter().GetResult())
                using(var output=new FileStream(downloadPath,FileMode.CreateNew,FileAccess.Write,FileShare.None)) {
                    if(CopyBounded(input,output,release.Size,token)!=release.Size)throw new InvalidDataException();
                }
                if(FileDigest(downloadPath)!=release.Digest)throw new InvalidDataException();
                Audit(downloadPath,scratch,release.Version,token);
                token.ThrowIfCancellationRequested();
                NormalDirectory(ready);
                File.Move(downloadPath,zipPath); // Same-volume atomic staging, no installed files replaced.
                return new Result("Verified Windows update "+release.Version+" is staged.",ready,zipPath,release);
            }
        } catch {
            return new Result("Could not verify or stage an official Windows release. No installed files were changed.");
        } finally {
            foreach(string path in new[]{downloadPath,scratch}) {
                if(path!=null)try{File.Delete(path);}catch(IOException){}catch(UnauthorizedAccessException){}
            }
        }
    }
}
