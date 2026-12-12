using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using System.Web.Script.Serialization;

[assembly: AssemblyTitle("EF Limited Presence")]
[assembly: AssemblyProduct("EF Limited Presence")]
[assembly: AssemblyDescription("Everfall Limited Watcher Discord presence")]
[assembly: AssemblyVersion("1.3.12.0")]
[assembly: AssemblyFileVersion("1.3.12.0")]

internal static class TrayApp {
    const string Instance="Local\\EF-Limited-Presence-1571958001928245378", Class="EFWatcherTrayDesktopV1", Site="https://everfall-limited-watcher.itschase.workers.dev/";
    const uint Tray=0x8051, Event=0x8052, Close=0x10, Destroy=2, Paint=15, Command=0x111, Draw=0x2B, Size=5;
    const int OpenWeb=301, HistoryView=302, Hide=303, Open=304, Quit=305, Setup=306, Restart=307, CheckUpdate=308, OpenUpdate=309, ApplyUpdate=310, PersonalPresence=311, CheckPersonal=312, MainUpdate=313, MainPersonalCheck=314, MainPersonalToggle=315, EditPersonal=316, ChromeMinimize=317, ChromeClose=318;
    const int ChromeHeight=41;
    const int Chrome=0x151311, Accent=0x9DDE9E, Bg=0x0B0909, Card=0x1B1818, Edge=0x2A2727, Ink=0xFAFAFA, Muted=0xAAA1A1, Green=0xACEF86, Amber=0x47E0FD;
    static IntPtr hwnd, icon, smallIcon, small, body, title, strong, settings, faceBg, personalToggleButton, personalCheckButton, updateButton, chromeMinimizeButton, chromeCloseButton;
    static int scale=96;
    static uint taskbar;
    static volatile bool exiting;
    static bool testing, active, read, startHidden, needsSetup=true;
    static string websiteState="", lastSentActivity="";
    static PresenceHistory history;
    static string connection="Connecting to Discord", activity="Waiting for the website", detail="", checkedAt="—", website="—", sent="—";
    static readonly string Root=WindowsUpdateInstall.ActiveRuntime(AppDomain.CurrentDomain.BaseDirectory);
    static readonly string Data=Path.GetFullPath(Path.Combine(Root,"..","Data"));
    static readonly string PairFile=Path.Combine(Data,"presence-pairing.dpapi");
    static bool personalPresenceEnabled;
    static readonly string LegacyFile=Path.Combine(Data,"bot-token.dpapi");
    static readonly Handler Callback=Dispatch;
    static readonly System.Collections.Concurrent.ConcurrentQueue<Action> Pending=new System.Collections.Concurrent.ConcurrentQueue<Action>();
    static RelayProcess relay;
    static RuntimeRecovery recovery=new RuntimeRecovery();
    static Timer restartTimer, updateTimer, launchUpdateTimer, refreshAppTimer, personalCheckTimeout;
    static Action<string> personalCheckResult;
    static string personalCheckId, personalActivityState="Waiting for the first confirmed check.", updateState="";
    static int personalLastCount;
    static long? personalFirstDetected,personalLastChecked;
    static Action<Action<string,bool>> testUpdateCheck;
    static Action<Action<string>> testPersonalCheck;
    static bool launchCheckStarted, launchUpdatePending, manualUpdatePending, scheduledRestart, trayMenuOpen;
    static readonly TimeSpan AppRefreshInterval=TimeSpan.FromHours(3);
    static readonly TimeSpan AppRefreshRetry=TimeSpan.FromMinutes(1);
    static bool checkingUpdates;
    static int startupUpdateRetries;
    static long retryUpdateAt;
    static volatile bool applyingUpdate;
    static Version stagedVersion;
    static string stagedUpdate, updateLaunchNonce;
    static int restartGeneration;
    static readonly JavaScriptSerializer Json=new JavaScriptSerializer { MaxJsonLength=2048,RecursionLimit=8 };
    [STAThread] public static int Main(string[] args) {
        if(args.Length!=0&&args[0]=="--apply-worker")return WindowsUpdateInstall.RunHelper(args);
        if(args.Length!=0&&args[0]=="--self-test-update-ready")return WindowsUpdateInstall.SelfTestReadyHelper(args);
        if(args.Length==3&&(args[0]=="--tray"||args[0]=="--show")&&args[1]=="--update-ready")updateLaunchNonce=args[2];
        testing=args.Length>0&&args[0]=="--self-test"; startHidden=args.Length>0&&args[0]=="--tray";
        scheduledRestart=args.Length==2&&startHidden&&args[1]=="--scheduled-restart";
        if(testing) {
            try { return Run(); } catch(Exception e) { File.WriteAllText(Path.Combine(Root,"native-error.txt"),e.ToString()); return 1; }
        }
        using(var mutex=new Mutex(false,Instance)) {
            bool owned=false;
            try {
                try{owned=mutex.WaitOne(scheduledRestart?30000:0);}catch(AbandonedMutexException){owned=true;}
                if(!owned) { if(startHidden)return 0;
                    var existing=FindWindow(Class,null);
                    if(existing!=IntPtr.Zero)PostMessage(existing,Tray,new IntPtr(Open),IntPtr.Zero);
                    else MessageBox(IntPtr.Zero,"Close the old EF Limited command window first, then open this app again.","EF Limited Presence",0x40);
                    return 0;
                }
                return Run();
            } finally { if(owned)mutex.ReleaseMutex(); }
        }
    }
    static int Run() {
        SetProcessDPIAware();
        try { scale=(int)GetDpiForSystem(); } catch {scale=96;}
        if(scale<96||scale>480)scale=96;
        var instance=GetModuleHandle(null);
        icon=LoadImage(IntPtr.Zero,Path.Combine(Root,"Watcher-brand.ico"),1,32,32,0x10);
        if(icon==IntPtr.Zero)icon=LoadIcon(IntPtr.Zero,new IntPtr(32512));
        smallIcon=LoadImage(IntPtr.Zero,Path.Combine(Root,"Watcher-brand.ico"),1,GetSystemMetrics(49),GetSystemMetrics(50),0x10);
        if(smallIcon==IntPtr.Zero)smallIcon=icon;
        faceBg=CreateSolidBrush(Bg);
        small=Font(13,400);body=Font(15,400);title=Font(31,650);strong=Font(20,650);
        taskbar=RegisterWindowMessage("TaskbarCreated");
        var wc=new WindowClass{size=(uint)Marshal.SizeOf(typeof(WindowClass)),procedure=Callback, instance=instance,icon=icon,
            cursor=LoadCursor(IntPtr.Zero,new IntPtr(32512)),background=faceBg,name=Class,smallIcon=smallIcon};
        if(RegisterClassEx(ref wc)==0)return 2;
        const uint style=0x00CA0000;
        int w=S(536), h=S(624+ChromeHeight);
        hwnd=CreateWindowEx(0,Class,"EF Limited Presence",style,Math.Max(0,(GetSystemMetrics(0)-w)/2),Math.Max(0,(GetSystemMetrics(1)-h)/2),
            w,h,IntPtr.Zero,IntPtr.Zero,instance,IntPtr.Zero);
        if(hwnd==IntPtr.Zero)return 3;
        // Explicit window icons for the title bar, Alt+Tab and active taskbar button.
        SendMessage(hwnd,0x80,IntPtr.Zero,smallIcon);
        SendMessage(hwnd,0x80,new IntPtr(1),icon);
        int dark=1; try{DwmSetWindowAttribute(hwnd,20,ref dark,4);}catch{}
        if(!testing) Notify(0);
        if(!testing)personalPresenceEnabled=ReadPersonalPresence(Data);
        history=new PresenceHistory(Path.Combine(Data,testing?"self-test-history.txt":"presence-history.txt"));
        settings=Button("Settings",Setup,396,36,116);
        Button("Activity editor",EditPersonal,362,283,136);
        personalToggleButton=Button(PersonalToggleLabel(),MainPersonalToggle,38,326,206);
        personalCheckButton=Button("Check now",MainPersonalCheck,362,326,136);
        updateButton=Button("Check for updates",MainUpdate,338,433,160);
        Button("View history",HistoryView,24,572,124);
        Button("Hide to tray",Hide,380,572,132);
        chromeMinimizeButton=Button("Minimize",ChromeMinimize,446,5,38,true);
        chromeCloseButton=Button("Close window",ChromeClose,489,5,39,true);
        RefreshMainControls();
        if(testing)return SelfTest();
        SetThreadExecutionState(0x80000001);
        if(!startHidden)Show();
        needsSetup=PairingDialog.NeedsSetup(PairFile,LegacyFile);
        if(!BeginStartupUpdate(!needsSetup))StartRelay();
        if(!startHidden && !File.Exists(PairFile) && !File.Exists(LegacyFile)) Post(OpenSetup);
        if(updateLaunchNonce!=null){WindowsUpdateInstall.SignalLaunched(updateLaunchNonce);updateLaunchNonce=null;}
        updateTimer=new Timer(_=>Post(()=>CheckForUpdates(false)),null,TimeSpan.FromDays(1),TimeSpan.FromDays(1));
        launchUpdateTimer=new Timer(_=>Post(CheckLaunchUpdate),null,TimeSpan.FromSeconds(1),TimeSpan.FromSeconds(2));
        refreshAppTimer=new Timer(_=>Post(RestartAppWhenIdle),null,AppRefreshInterval,Timeout.InfiniteTimeSpan);
        Message m; int code;
        while((code=GetMessage(out m,IntPtr.Zero,0,0))>0) {
            if(!IsDialogMessage(hwnd,ref m)) { TranslateMessage(ref m); DispatchMessage(ref m); }
        }
        if(updateTimer!=null)updateTimer.Dispose();
        if(launchUpdateTimer!=null)launchUpdateTimer.Dispose();
        if(refreshAppTimer!=null)refreshAppTimer.Dispose();
        if(personalCheckTimeout!=null)personalCheckTimeout.Dispose();
        if(history!=null)history.Flush(400);
        CancelRestart();
        if(relay!=null)relay.Dispose();
        SetThreadExecutionState(0x80000000);
        Notify(2);
        foreach(var gdi in new[]{small,body,title,strong,faceBg})if(gdi!=IntPtr.Zero)DeleteObject(gdi);
        return code<0?4:0;
    }
    static int S(int x) {return x*scale/96;}
    static IntPtr Font(int px,int weight){return CreateFont(-S(px),0,0,0,weight,0,0,0,1,0,0,5,0,"Segoe UI");}
    static IntPtr Button(string label,int id,int x,int y,int w,bool titleBar=false) {
        return CreateWindowEx(0,"BUTTON",label,0x5001000B,S(x),S(y+(titleBar?0:ChromeHeight)),S(w),S(30),hwnd,new IntPtr(id),GetModuleHandle(null),IntPtr.Zero);
    }
    static void SetConnection(string text,bool good){connection=text;active=good;if(!testing)Notify(1);Redraw();}
    static string PersonalToggleLabel(){return personalPresenceEnabled?"Personal activity: On":"Personal activity: Off";}
    static void RefreshMainControls(){
        if(personalToggleButton!=IntPtr.Zero){
            SetWindowText(personalToggleButton,PersonalToggleLabel());
            EnableWindow(personalToggleButton,!applyingUpdate&&personalCheckResult==null);
            EnableWindow(personalCheckButton,personalPresenceEnabled&&!applyingUpdate&&personalCheckResult==null);
            EnableWindow(updateButton,!applyingUpdate&&!checkingUpdates);
        }
        Redraw();
    }
    static void Redraw(){InvalidateRect(hwnd,IntPtr.Zero,false);}
    static void Show() { ShowWindow(hwnd,9);ShowWindow(hwnd,5);SetForegroundWindow(hwnd); }
    static void Minimize() { ShowWindow(hwnd,0); }
    static void AskQuit() {
        if(MessageBox(hwnd,"Stop relaying Discord presence? Store checks and release alerts will keep running.","Quit EF Limited Presence",0x124)==6) {
            exiting=true; DestroyWindow(hwnd);
        }
    }
    static bool Notify(uint mode){
        var n=new NotifyData {size=(uint)Marshal.SizeOf(typeof(NotifyData)), hwnd=hwnd,id=1,flags=7,callback=Tray,icon=icon,tip="EF Limited Presence: "+connection};
        return Shell_NotifyIcon(mode,ref n);
    }
    static void Menu() {
        IntPtr menu=CreatePopupMenu();
        AppendMenu(menu,0,(UIntPtr)Open,"Open EF Limited Presence");AppendMenu(menu,0,(UIntPtr)OpenWeb,"Open Watcher website");
        AppendMenu(menu,0,(UIntPtr)Setup,"Settings");
        AppendMenu(menu,CanRestart()?0u:1u,(UIntPtr)Restart,"Restart relay");
        AppendMenu(menu,personalPresenceEnabled?0x8u:0u,(UIntPtr)PersonalPresence,"Personal Discord drop activity");
        AppendMenu(menu,personalPresenceEnabled&&personalCheckResult==null?0u:1u,(UIntPtr)CheckPersonal,"Check personal drop activity now");
        AppendMenu(menu,checkingUpdates?1u:0u,(UIntPtr)CheckUpdate,"Check for Windows updates");
        if(stagedUpdate!=null) {
            AppendMenu(menu,applyingUpdate?1u:0u,(UIntPtr)ApplyUpdate,"Apply verified update");
            AppendMenu(menu,0,(UIntPtr)OpenUpdate,"Open verified update folder");
        }
        AppendMenu(menu,0x800,UIntPtr.Zero,null);AppendMenu(menu,0,(UIntPtr)Quit,"Quit EF Limited Presence");
        Point p;GetCursorPos(out p);SetForegroundWindow(hwnd);
        trayMenuOpen=true;
        try {
            int picked=TrackPopupMenu(menu,0x102,(int)p.x,(int)p.y,0,hwnd,IntPtr.Zero);
            if(picked>0)Act(picked);
        } finally { trayMenuOpen=false;DestroyMenu(menu); }
        PostMessage(hwnd,0,IntPtr.Zero,IntPtr.Zero);
    }
    static void Act(int id) {
        switch(id){
            case Open:Show();break;
            case ChromeMinimize:case ChromeClose:case Hide:Minimize();break;
            case HistoryView:ShowHistory();break;
            case Setup:OpenSettings();break;
            case Restart:if(CanRestart())StartRelay();break;
            case CheckUpdate:CheckForUpdates(true);break;
            case MainUpdate:CheckForUpdates(false,(message,apply)=>{updateState=apply?"Installing verified update and reopening...":message;RefreshMainControls();});break;
            case EditPersonal:OpenPersonalEditor();break;
            case MainPersonalToggle:TogglePersonalPresence(hwnd);break;
            case MainPersonalCheck:RequestPersonalCheck(message=>{personalActivityState=message;RefreshMainControls();});break;
            case PersonalPresence:TogglePersonalPresence(hwnd);break;
            case CheckPersonal:
                Show();RequestPersonalCheck(result=>{personalActivityState=result;RefreshMainControls();});
                break;
            case ApplyUpdate:BeginApplyUpdate();break;
            case OpenUpdate:
                if(stagedUpdate!=null)try{Process.Start(new ProcessStartInfo(stagedUpdate){UseShellExecute=true});}catch{}
                break;
            case Quit:AskQuit();break;
            case OpenWeb:
                try{Process.Start(new ProcessStartInfo(Site){UseShellExecute=true});}
                catch{Redraw();}break;
        }
    }
    static IntPtr Dispatch(IntPtr h,uint message,IntPtr w,IntPtr l) {
        if(taskbar!=0&&message==taskbar&&!testing){Notify(0);return IntPtr.Zero;}
        switch(message){
            case 0x83:return IntPtr.Zero; // Draw the complete non-client frame ourselves.
            case 0x84:
                long xy=l.ToInt64();
                var location=new Point{x=unchecked((short)(xy&0xffff)),y=unchecked((short)((xy>>16)&0xffff))};
                if(ScreenToClient(h,ref location)&&location.y>=0&&location.y<S(ChromeHeight)&&location.x>=0&&location.x<S(405))return new IntPtr(2);
                return new IntPtr(1);
            case Paint:
                PaintStruct ps;IntPtr dc=BeginPaint(h,out ps);
                Render(dc,h);EndPaint(h,ref ps);return IntPtr.Zero;
            case Draw:
                var item=(DrawItem)Marshal.PtrToStructure(l,typeof(DrawItem));
                if(item.control!=4)return IntPtr.Zero;
                bool windowControl=item.id==ChromeMinimize||item.id==ChromeClose;
                var r=item.rect;
                int surface=windowControl?Chrome:item.id==MainPersonalCheck?0x273229:Card;
                Fill(item.dc,r,(item.state&1)!=0?Edge:surface);
                if(!windowControl)usingBrush(Edge,b=>FrameRect(item.dc,ref r,b));
                var textBuffer=new System.Text.StringBuilder(128);
                GetWindowText(item.controlWindow,textBuffer,textBuffer.Capacity);
                string label=item.id==ChromeMinimize?"\u2212":item.id==ChromeClose?"\u00d7":textBuffer.ToString();
                Text(item.dc,label,r,body,(item.state&4)!=0?Muted:Ink,0x25|0x8000);
                if((item.state&0x10)!=0){r.left+=3;r.top+=3;r.right-=3;r.bottom-=3;DrawFocusRect(item.dc,ref r);}
                return new IntPtr(1);
            case Command:Act(w.ToInt32()&0xffff);return IntPtr.Zero;
            case Close: if(!exiting)Minimize();else DestroyWindow(h);return IntPtr.Zero;
            case Size: if(w.ToInt64()==1){Minimize();return IntPtr.Zero;} break;
            case Destroy:
                exiting=true;CancelRestart();if(relay!=null)relay.Dispose();PostQuitMessage(0);return IntPtr.Zero;
            case Event:
                Action a;while(Pending.TryDequeue(out a)){if(!exiting)a();}return IntPtr.Zero;
            case Tray:
                if((w.ToInt64()==Open&&l==IntPtr.Zero)||l.ToInt64()==0x202||l.ToInt64()==0x203)Show();
                else if(l.ToInt64()==0x205||l.ToInt64()==0x7b)Menu();
                return IntPtr.Zero;
        }
        return DefWindowProc(h,message,w,l);
    }
    static void Render(IntPtr dc,IntPtr h) {
        Rect all;GetClientRect(h,out all);Fill(dc,all,Bg);
        Fill(dc,Absolute(0,0,536,ChromeHeight),Chrome);
        DrawIconEx(dc,S(14),S(12),smallIcon,S(17),S(17),0,IntPtr.Zero,3);
        Text(dc,"EF Limited  /  Presence",Absolute(40,10,350,24),body,Ink);
        Fill(dc,Absolute(0,ChromeHeight-1,536,1),Edge);
        usingBrush(Edge,b=>FrameRect(dc,ref all,b));
        Text(dc,testing?"OFFLINE PREVIEW":"DESKTOP OVERVIEW",R(24,16,320,22),small,Muted);
        Text(dc,"Discord presence",R(24,39,358,39),title,Ink);
        Fill(dc,R(24,99,6,6),active?Accent:Amber);
        Text(dc,connection,R(40,92,420,23),body,active?Green:Amber);
        var r=R(24,121,488,97);Fill(dc,r,Card);usingBrush(Edge,b=>FrameRect(dc,ref r,b));
        Fill(dc,R(24,121,3,97),active?Accent:Edge);
        Text(dc,"Current activity",R(38,130,455,19),small,Muted);
        Text(dc,activity,R(38,151,455,29),strong,Ink);
        Text(dc,detail,R(38,184,455,22),body,Muted);
        MiniMetric(dc,"Website read",website,24);MiniMetric(dc,"Store check",checkedAt,190);MiniMetric(dc,"Bot activity sent",sent,356);
        var personalCard=R(24,275,488,127);Fill(dc,personalCard,Card);usingBrush(Edge,b=>FrameRect(dc,ref personalCard,b));
        Text(dc,"Personal Discord activity",R(38,285,316,26),strong,Ink);
        string personalStatus=!personalPresenceEnabled?"Off. Your Discord custom status is unchanged.":
            (personalCheckResult!=null?"Checking stock and Discord...":personalActivityState);
        Text(dc,personalStatus,R(38,365,452,34),small,Muted,0x2810);
        var updateCard=R(24,418,488,75);Fill(dc,updateCard,Card);usingBrush(Edge,b=>FrameRect(dc,ref updateCard,b));
        Text(dc,"Windows updates",R(38,425,284,27),strong,Ink);
        Text(dc,String.IsNullOrEmpty(updateState)?"Automatic checks at launch.":updateState,R(38,453,288,37),small,Muted,0x2810);
        Text(dc,"Recent history",R(24,503,488,23),small,Muted);
        var recent=history==null?new PresenceHistory.Entry[0]:history.Recent();
        if(recent.Length==0)Text(dc,"No connection or activity changes yet.",R(24,526,488,20),body,Muted);
        for(int i=0;i<Math.Min(recent.Length,2);i++) {
            var item=recent[i];
            Text(dc,Clock(item.Time),R(24,526+i*20,174,20),small,Muted);
            Text(dc,item.Label,R(204,526+i*20,300,20),body,Ink);
        }

    }
    static Rect R(int x,int y,int w,int h){return Absolute(x,y+ChromeHeight,w,h);}
    static Rect Absolute(int x,int y,int w,int h){return new Rect{left=S(x),top=S(y),right=S(x+w),bottom=S(y+h)};}
    static void MiniMetric(IntPtr dc,string label,string value,int x) {
        Text(dc,label,R(x,226,156,18),small,Muted);Text(dc,value,R(x,245,156,18),small,Ink);
    }
    static void usingBrush(int color,Action<IntPtr> action){var p=CreateSolidBrush(color);try{action(p);}finally{DeleteObject(p);}}
    static void Fill(IntPtr dc,Rect r,int color){usingBrush(color,b=>FillRect(dc,ref r,b));}
    static void Text(IntPtr dc,string text,Rect r,IntPtr font,int color,uint flags=0x8824) {
        var old=SelectObject(dc,font);SetBkMode(dc,1);SetTextColor(dc,color);DrawText(dc,text,-1,ref r,flags);SelectObject(dc,old);
    }
    static void Post(Action a){Pending.Enqueue(a);PostMessage(hwnd,Event,IntPtr.Zero,IntPtr.Zero);}
    static volatile bool pairingDialog;
    static void OpenPersonalEditor() {
        if(pairingDialog||testing||exiting||applyingUpdate)return;
        pairingDialog=true;
        try {PersonalActivityDialog.Show(hwnd,Data,personalLastCount,RequestPersonalCheck,null,personalFirstDetected,personalLastChecked);}
        finally {pairingDialog=false;}
    }
    static void OpenSetup() {
        if(pairingDialog||testing||exiting||applyingUpdate)return;
        pairingDialog=true;
        try {
            if(PairingDialog.Open(hwnd, Path.Combine(Root,"presence.mjs"), PairFile, LegacyFile)) {Log("settings-changed");StartRelay();Show();}
        } finally {pairingDialog=false;}
    }
    static void OpenSettings() {
        if(pairingDialog||testing||exiting||applyingUpdate)return;
        if(needsSetup&&!File.Exists(PairFile)){OpenSetup();return;}
        pairingDialog=true;
        try {
            if(PairingDialog.ShowSettings(hwnd,Path.Combine(Root,"presence.mjs"),PairFile,LegacyFile,null,done=>CheckForUpdates(false,done))) {
                bool unpaired=PairingDialog.IsUnpaired(PairFile);
                Log(unpaired?"pairing-reset":"settings-changed");
                StartRelay();Show();
            }
        } finally {pairingDialog=false;}
    }
    static void ShowHistory() {
        if(testing||exiting||history==null)return;
        pairingDialog=true;
        try{PairingDialog.ShowHistory(hwnd,history.Recent());}
        finally{pairingDialog=false;}
    }
    static void Log(string kind) {
        if(history!=null)history.Record(kind,DateTimeOffset.UtcNow.ToUnixTimeMilliseconds());
    }
    static void WebsiteStatus(string next,string historyKind) {
        if(websiteState!=next){websiteState=next;Log(historyKind);}
    }
    static bool BeginStartupUpdate(bool fullyPaired) {
        Version version;
        if(!WindowsUpdateInstall.TryClaimStartupUpdate(AppDomain.CurrentDomain.BaseDirectory,WindowsUpdateInstall.AppVersion(),
            fullyPaired,relay!=null,updateLaunchNonce!=null,out version))return false;
        applyingUpdate=true;
        RefreshMainControls();
        bool showAfterUpdate=!startHidden;
        needsSetup=false;
        SetWindowText(settings,"Settings");
        SetConnection("Checking a staged update",false);
        System.Threading.Tasks.Task.Run(()=>{
            bool started=WindowsUpdateInstall.TryPrepareHelper(AppDomain.CurrentDomain.BaseDirectory,version,
                ()=>!exiting&&!pairingDialog&&relay==null,
                ()=>Post(()=>{exiting=true;DestroyWindow(hwnd);}),showAfterUpdate);
            if(!started&&!exiting)Post(()=>{applyingUpdate=false;RefreshMainControls();StartRelay();});
        });
        return true;
    }
    static bool CanStartForegroundMaintenance() {
        return !testing&&!exiting&&!applyingUpdate&&!checkingUpdates&&!pairingDialog&&!trayMenuOpen&&IsWindowEnabled(hwnd);
    }
    static void CheckLaunchUpdate() {
        if(!CanStartForegroundMaintenance())return;
        if(launchUpdatePending) {
            launchUpdatePending=false;
            bool manual=manualUpdatePending;
            manualUpdatePending=false;
            Version claimed;
            if(manual||(updateLaunchNonce==null&&WindowsUpdateInstall.TryClaimStartupUpdate(AppDomain.CurrentDomain.BaseDirectory,
                WindowsUpdateInstall.AppVersion(),true,false,false,out claimed)&&claimed==stagedVersion))
                BeginApplyUpdate(false,manual);
        } else if(!launchCheckStarted || (retryUpdateAt>0 && MonotonicMs()>=retryUpdateAt)) {
            launchCheckStarted=true;
            retryUpdateAt=0;
            CheckForUpdates(false,null,true);
        }
    }
    static void RestartAppWhenIdle() {
        if(exiting||testing)return;
        if(!CanStartForegroundMaintenance()||launchUpdatePending) {
            refreshAppTimer.Change(AppRefreshRetry,Timeout.InfiniteTimeSpan);
            return;
        }
        try {
            var path=Assembly.GetExecutingAssembly().Location;
            using(var next=Process.Start(new ProcessStartInfo(path,"--tray --scheduled-restart") {
                UseShellExecute=false,CreateNoWindow=true,WorkingDirectory=Path.GetDirectoryName(path)
            })) {
                if(next==null)throw new InvalidOperationException();
            }
            exiting=true;DestroyWindow(hwnd);
        } catch { if(!exiting)refreshAppTimer.Change(AppRefreshRetry,Timeout.InfiniteTimeSpan); }
    }
    static void BeginApplyUpdate(bool confirm=true,bool reportFailure=false) {
        if(testing||exiting||applyingUpdate||checkingUpdates||pairingDialog||stagedVersion==null)return;
        if(confirm&&MessageBox(hwnd,"Verify and install the staged Windows update? Presence may briefly reconnect; store checks and release alerts continue.",
            "Apply verified update",0x124)!=6)return;
        applyingUpdate=true;
        RefreshMainControls();
        Version version=stagedVersion;
        bool showAfterUpdate=IsWindowVisible(hwnd);
        System.Threading.Tasks.Task.Run(()=>{
            bool success=WindowsUpdateInstall.TryPrepareHelper(AppDomain.CurrentDomain.BaseDirectory,version,
                ()=>!exiting&&!pairingDialog,
                ()=>Post(()=>{exiting=true;DestroyWindow(hwnd);}),showAfterUpdate);
            if(!success&&!exiting)Post(()=>{
                applyingUpdate=false;
                updateState="Could not apply the update. Your installed app is unchanged.";
                RefreshMainControls();
                if(confirm||(reportFailure&&!IsWindowVisible(hwnd)))MessageBox(hwnd,updateState,"EF Limited Presence updates",0x40);
            });
        });
    }
    static void CheckForUpdates(bool interactive,Action<string,bool> done=null,bool startup=false) {
        if(testing){if(testUpdateCheck!=null&&done!=null)testUpdateCheck(done);return;}
        if(exiting||(!interactive&&done==null&&pairingDialog))return;
        if(applyingUpdate) {
            if(done!=null)done("A verified update is being prepared. Please wait.",false);
            return;
        }
        if(checkingUpdates) {
            if(done!=null)done("An update check is already in progress.",false);
            return;
        }
        checkingUpdates=true;
        updateState="Checking for updates...";
        RefreshMainControls();
        System.Threading.Tasks.Task.Run(()=>{
            var v=Assembly.GetExecutingAssembly().GetName().Version;
            var result=WindowsReleaseUpdates.CheckAndStage(AppDomain.CurrentDomain.BaseDirectory,new Version(v.Major,v.Minor,v.Build));
            if(exiting)return;
            Post(()=>{
                checkingUpdates=false;
                stagedUpdate=result.StagedDirectory;
                stagedVersion=result.Release==null?null:result.Release.Version;
                bool ready=stagedVersion!=null&&stagedUpdate!=null&&(updateLaunchNonce==null||interactive||done!=null);
                if(ready) {
                    launchUpdatePending=true;
                    manualUpdatePending=interactive||done!=null;
                }
                if(startup && result.Retryable && startupUpdateRetries<2) {
                    retryUpdateAt=MonotonicMs()+(startupUpdateRetries++==0?15000:60000);
                    updateState="GitHub is temporarily unavailable. Retrying automatically.";
                } else {
                    if(!result.Retryable)retryUpdateAt=0;
                    updateState=ready?"Installing verified update and reopening...":result.Message;
                }
                RefreshMainControls();
                if(done!=null)done(ready?"Verified update ready. The app will install it and reopen automatically.":result.Message,ready);
                else if(interactive&&!ready)MessageBox(hwnd,result.Message,"EF Limited Presence updates",0x40);
                if(ready)Post(CheckLaunchUpdate);
            });
        });
    }
    static bool CanRestart() {
        return !needsSetup||(!File.Exists(PairFile)&&File.Exists(LegacyFile));
    }
    static void CancelRestart() {
        restartGeneration++;
        if(restartTimer!=null){restartTimer.Dispose();restartTimer=null;}
    }
    static long MonotonicMs(){return (long)(Stopwatch.GetTimestamp()*1000.0/Stopwatch.Frequency);}
    static void RevealIssue(bool shouldShow) {
        if(shouldShow&&!testing&&!exiting&&!pairingDialog&&!IsWindowVisible(hwnd))
            ShowWindow(hwnd,4); // Reveal without taking focus or opening setup/settings.
    }
    static void RelayFailed(int code) {
        if(testing||exiting)return;
        bool terminal=code==2||code==3,show;
        int? delay=recovery.ChildStopped(terminal,MonotonicMs(),out show);
        CancelRestart();
        Log("stopped");
        if(code==3)SetConnection("Website pairing needs attention",false);
        else if(code==2)SetConnection("Discord connection needs attention",false);
        else SetConnection(delay.HasValue?"Relay stopped; restarting":"Relay stopped; restart from tray",false);
        RevealIssue(show);
        if(delay.HasValue) {
            int generation=restartGeneration;
            restartTimer=new Timer(_=>Post(()=>{
                if(!exiting&&generation==restartGeneration)StartRelay(false);
            }),null,delay.Value,Timeout.Infinite);
        }
    }
    static bool ReadPersonalPresence(string folder) {
        try {
            string preference=Path.Combine(folder,"personal-drop-activity.preference");
            if(File.Exists(preference))return File.ReadAllText(preference)=="on";
            bool enabled=File.Exists(Path.Combine(folder,"personal-drop-activity.enabled"))||
                (!File.Exists(Path.Combine(folder,"presence-pairing.dpapi"))&&!File.Exists(Path.Combine(folder,"bot-token.dpapi"))&&
                 !File.Exists(Path.Combine(folder,"presence-history.txt")));
            Directory.CreateDirectory(folder);
            File.WriteAllText(preference,enabled?"on":"off");
            return enabled;
        } catch {return false;}
    }
    static void TogglePersonalPresence(IntPtr owner) {
        if(testing||exiting||applyingUpdate)return;
        try {
            bool next=!personalPresenceEnabled;
            if(next){
                pairingDialog=true;
                try { if(!PresenceTheme.Confirm(owner,"Personal Discord activity","Show verified drops on the Discord account signed in on this PC. Your custom status and other activities stay unchanged.","Enable"))return; }
                finally { pairingDialog=false; }
            }
            File.WriteAllText(Path.Combine(Data,"personal-drop-activity.preference"),next?"on":"off");
            personalPresenceEnabled=next;
            personalActivityState=next?"Checking verified stock and Discord...":"Off. Your Discord custom status is unchanged.";
            RefreshMainControls();
            try { if(relay==null)StartRelay();else relay.SetPersonalActivity(next); }
            catch(InvalidOperationException){StartRelay();}
            catch(IOException){StartRelay();}
        } catch { MessageBox(owner,"The setting could not be saved.","EF Limited Presence",0x30); }
    }
    static void FinishPersonalCheck(string message) {
        if(personalCheckTimeout!=null){personalCheckTimeout.Dispose();personalCheckTimeout=null;}
        var callback=personalCheckResult;
        personalCheckResult=null;personalCheckId=null;
        RefreshMainControls();
        if(callback!=null)callback(message);
    }
    static void RequestPersonalCheck(Action<string> done) {
        if(testing){if(testPersonalCheck!=null)testPersonalCheck(done);return;}
        if(!personalPresenceEnabled){done("Turn on personal activity first.");return;}
        if(personalCheckResult!=null){done("A personal activity check is already running.");return;}
        if(relay==null||applyingUpdate||exiting){done("The relay is not ready. Open Discord Desktop and try again.");return;}
        var id=Guid.NewGuid().ToString("N");
        personalCheckId=id;personalCheckResult=done;
        RefreshMainControls();
        try {
            relay.RequestPersonalCheck(id);
            personalCheckTimeout=new Timer(_=>Post(()=>{
                if(personalCheckId==id)FinishPersonalCheck("No result yet. Keep Discord Desktop open and try again.");
            }),null,23000,Timeout.Infinite);
        } catch {FinishPersonalCheck("The relay could not start the check. Try Restart relay.");}
    }
    static void StartRelay(bool operatorRequested=true) {
        if(testing||exiting||applyingUpdate)return;
        CancelRestart();
        if(operatorRequested)recovery=new RuntimeRecovery();
        if(personalCheckResult!=null)FinishPersonalCheck("The relay restarted. Try again.");
        personalActivityState="Waiting for the first confirmed check.";
        RefreshMainControls();
        if(relay!=null){relay.Dispose();relay=null;}
        bool paired=File.Exists(PairFile);
        needsSetup=PairingDialog.NeedsSetup(PairFile,LegacyFile);
        SetWindowText(settings, needsSetup?"Finish setup":"Settings");
        InvalidateRect(settings,IntPtr.Zero,false);
        websiteState="";lastSentActivity="";read=false;
        activity="Waiting for the website";detail="";checkedAt=website=sent="-";
        string key=paired?PairFile:LegacyFile;
        if(paired) {
            try {
                if(PairingDialog.IsUnpaired(PairFile)) {
                    SetConnection("Setup needed",false);
                    Redraw();return;
                }
            } catch {
                SetConnection("Saved setup unreadable",false);
                Redraw();return;
            }
        }
        if(!File.Exists(key)){
            SetConnection("Setup needed",false);Redraw();return;
        }

        SetConnection("Connecting to Discord",false);read=false;
        var current=new RelayProcess();relay=current;
        try {
            current.Start(Path.Combine(Root,"presence.mjs"),key,paired,personalPresenceEnabled,
              line=>{if(line.Length<2048&&line.StartsWith("{"))Post(()=>{if(relay==current)Apply(line);});},
              code=>Post(()=>{if(relay==current){relay=null;current.Dispose();RelayFailed(code);}}));
        }catch{
            current.Dispose();relay=null;RelayFailed(1);
        }
    }
    static string Clock(object value){
        try{long ms=Convert.ToInt64(value);return ms>0?DateTimeOffset.FromUnixTimeMilliseconds(ms).ToLocalTime().ToString("MMM d, h:mm:ss tt"):"—";}
        catch{return "—";}
    }
    static object Get(Dictionary<string,object> d,string k){object v;return d.TryGetValue(k,out v)?v:null;}
    static void Apply(string line) {
        Dictionary<string,object> d;try{d=Json.Deserialize<Dictionary<string,object>>(line);}catch{return;}
        if(d==null)return;
        switch(Get(d,"kind") as string){
            case "connecting":SetConnection("Connecting to Discord",false);break;
            case "connected":SetConnection("Discord connected",true);recovery.DiscordConnected(MonotonicMs());Log("connected");break;
            case "retrying":SetConnection("Reconnecting to Discord",false);Log("reconnect");RevealIssue(recovery.DiscordRetrying());break;
            case "paired":break;
            case "pairing-rejected":
                WebsiteStatus("rejected","pairing-lost");website="Website pairing needs attention";RevealIssue(recovery.WebsiteFailed(true));break;
            case "website":
                recovery.WebsiteRead();WebsiteStatus("connected","website-ok");read=true;website=Clock(Get(d,"at"));checkedAt=Clock(Get(d,"lastCheck"));
                        break;
            case "website-error":WebsiteStatus("unavailable","website-error");website="Unavailable; retrying";RevealIssue(recovery.WebsiteFailed(false));break;
            case "personal-drop":
                if(!personalPresenceEnabled)break;
                var personalState=Get(d,"state") as string;
                int count;
                if(!Int32.TryParse(Convert.ToString(Get(d,"count")),out count)||count<0||count>1000)break;
                if(personalState=="active"||personalState=="clear"||personalState=="sold-out"||personalState=="discord-unavailable"){
                    personalLastCount=count;
                    long first,last;
                    personalFirstDetected=Int64.TryParse(Convert.ToString(Get(d,"firstDetectedAt")),out first)?(long?)first:null;
                    personalLastChecked=Int64.TryParse(Convert.ToString(Get(d,"checkedAt")),out last)?(long?)last:null;
                }
                string message=personalState=="active"&&count>0?"Discord accepted the activity: "+count+(count==1?" NEW LIMITED.":" NEW LIMITEDS.") :
                    personalState=="sold-out"?"Discord accepted the sold-out activity.":
                    personalState=="clear"?"No active drops. No personal activity is showing.":
                    personalState=="unverified"?"The store did not confirm stock. Keeping the last confirmed result for now.":
                    personalState=="discord-unavailable"?"Discord did not accept the activity. Check that Discord Desktop is open and activity sharing is on.":null;
                if(message!=null){
                    personalActivityState=message;
                    RefreshMainControls();
                    if(personalCheckId!=null&&personalCheckId==(Get(d,"request") as string))FinishPersonalCheck(message);
                }
                break;
            case "sent":
                var a=Get(d,"activity") as Dictionary<string,object>;
                activity=a!=null?(Get(a,"name") as string??"Activity unavailable"):(read?"No activity published":"Waiting for the website");
                detail=a!=null?(Get(a,"state") as string??""):"";
                if(read) {
                    sent=Clock(Get(d,"at"));
                    string fingerprint=(Get(d,"status") as string??"")+"\n"+activity+"\n"+detail;
                    if(fingerprint!=lastSentActivity){lastSentActivity=fingerprint;Log("activity");}
                }
                break;
        }
        Redraw();
    }
    static void SaveDialogPreview(System.Windows.Forms.Form form,string name) {
        using(var bmp=new System.Drawing.Bitmap(form.ClientSize.Width,form.ClientSize.Height)){
            form.DrawToBitmap(bmp,new System.Drawing.Rectangle(System.Drawing.Point.Empty,bmp.Size));
            bmp.Save(Path.Combine(Root,name),System.Drawing.Imaging.ImageFormat.Png);
        }
    }
    static void SavePreview(IntPtr window,string name) {
        Rect bounds;
        if(!GetWindowRect(window,out bounds))return;
        using(var bmp=new System.Drawing.Bitmap(bounds.right-bounds.left,bounds.bottom-bounds.top))
        using(var g=System.Drawing.Graphics.FromImage(bmp)) {
            IntPtr dc=g.GetHdc(); bool rendered;
            try{rendered=PrintWindow(window,dc,2);}finally{g.ReleaseHdc(dc);}
            if(rendered)bmp.Save(Path.Combine(Root,name),System.Drawing.Imaging.ImageFormat.Png);
        }
    }
    static bool TestRuntimeRecovery() {
        var r=new RuntimeRecovery();
        if(r.WebsiteFailed(false)||!r.WebsiteFailed(false)||r.WebsiteFailed(true))return false;
        r.WebsiteRead();
        if(!r.WebsiteFailed(true))return false;
        r.WebsiteRead();
        if(r.DiscordRetrying()||r.DiscordRetrying()||!r.DiscordRetrying()||r.DiscordRetrying())return false;
        r.DiscordConnected(0);
        bool show;
        if(r.ChildStopped(false,1000,out show)!=5000||show)return false;
        if(r.ChildStopped(false,10000,out show)!=15000||!show)return false;
        if(r.ChildStopped(false,30000,out show)!=45000||show)return false;
        if(r.ChildStopped(false,80000,out show).HasValue||show)return false;
        r.DiscordConnected(80010);
        if(r.ChildStopped(false,80100,out show).HasValue)return false; // Flapping won't reset the cap.
        r.DiscordConnected(90000);
        if(r.ChildStopped(false,151000,out show)!=5000||show)return false;
        var fatal=new RuntimeRecovery();
        return !fatal.ChildStopped(true,0,out show).HasValue&&show&&
            !fatal.ChildStopped(true,1,out show).HasValue&&!show;
    }
    static int SelfTest() {
        if(!TestRuntimeRecovery())return 25;
        if(!RelayProcess.TestUtf8Output(Root))return 40;
        var fixture=Path.Combine(Root,"preference-"+Guid.NewGuid().ToString("N"));
        string fresh=Path.Combine(fixture,"fresh"), old=Path.Combine(fixture,"old"), oldOn=Path.Combine(fixture,"old-on");
        if(!ReadPersonalPresence(fresh))return 33;
        File.WriteAllText(Path.Combine(fresh,"presence-pairing.dpapi"),"fixture");
        if(!ReadPersonalPresence(fresh))return 34;
        File.WriteAllText(Path.Combine(fresh,"personal-drop-activity.preference"),"off");
        if(ReadPersonalPresence(fresh))return 35;
        Directory.CreateDirectory(old);
        File.WriteAllText(Path.Combine(old,"presence-pairing.dpapi"),"fixture");
        if(ReadPersonalPresence(old))return 36;
        Directory.CreateDirectory(oldOn);
        File.WriteAllText(Path.Combine(oldOn,"presence-pairing.dpapi"),"fixture");
        File.WriteAllText(Path.Combine(oldOn,"personal-drop-activity.enabled"),"enabled");
        if(!ReadPersonalPresence(oldOn))return 37;
        if(!WindowsReleaseUpdates.SelfTest(Root,Assembly.GetExecutingAssembly().Location))return 26;
        if(!WindowsUpdateInstall.TestTransaction(Root))return 28;
        if(!WindowsUpdateInstall.TestStartupGate(Root))return 29;
        if(!WindowsUpdateInstall.TestProcessHandshake(Root))return 30;
        string generated=PairingDialog.GenerateKey();
        if(generated.Length!=64 || generated==PairingDialog.GenerateKey())return 17;
        string testPath=Path.Combine(Root, "self-test-pairing.dpapi");
        string testToken="offline-test-token-only-00000000000000";
        try {
            PairingDialog.Save(testPath,testToken,generated);
            bool decoded=false;
            RelayProcess.UseSecret(testPath,b=>decoded=System.Text.Encoding.ASCII.GetString(b)==testToken+"\n"+generated+"\n",true);
            if(!decoded || File.ReadAllText(testPath).Contains(generated))return 18;
            if(PairingDialog.IsUnpaired(testPath))return 19;
            PairingDialog.Open(hwnd,"offline-fixture",testPath+".new-install",testPath+".unused",false,
                form=>{SaveDialogPreview(form,"self-test-setup.png");form.Close();});
            bool verifiedUpdateState=false,noDuplicateToggle=false;
            PairingDialog.ShowSettings(hwnd,"offline-fixture",testPath,testPath+".unused",form=>{
                var btn=(System.Windows.Forms.Button)form.Controls.Find("CheckUpdates",true)[0];btn.PerformClick();
                verifiedUpdateState=form.Controls.Find("UpdateStatus",true)[0].Text=="Offline preview: verified update is staged.";
                noDuplicateToggle=form.Controls.Find("PersonalActivityEnabled",true).Length==0;
                SaveDialogPreview(form,"self-test-settings.png");form.Close();
            },done=>done("Offline preview: verified update is staged.",false));
            if(PresenceTheme.Confirm(hwnd,"Personal Discord activity","Show verified drops on this Discord account.","Enable",form=>{SaveDialogPreview(form,"self-test-confirmation.png");form.Close();}))return 55;
            if(!verifiedUpdateState)return 27;
            if(!noDuplicateToggle)return 32;
            bool clickedUpdate=false;
            PairingDialog.ShowSettings(hwnd,Path.Combine(Root,"presence.mjs"),testPath,LegacyFile,form=>{
                ((System.Windows.Forms.Button)form.Controls.Find("CheckUpdates",true)[0]).PerformClick();
                clickedUpdate=form.DialogResult==System.Windows.Forms.DialogResult.OK;
                if(!clickedUpdate)form.Close();
            },done=>done("Fixture verified.",true));
            if(!clickedUpdate)return 38;
            PairingDialog.Save(testPath,testToken,PairingDialog.Unpaired);
            if(!PairingDialog.IsUnpaired(testPath))return 20;
            bool blocked=false;
            try {RelayProcess.UseSecret(testPath,b=>{},true);} catch(InvalidDataException) {blocked=true;}
            if(!blocked)return 21;
            decoded=false;
            RelayProcess.UseSecret(testPath,b=>decoded=System.Text.Encoding.ASCII.GetString(b).StartsWith(testToken+"\n"),true,true);
            if(!decoded)return 22;
        }finally{if(File.Exists(testPath))File.Delete(testPath);}
        Show();
        Apply("{\"kind\":\"website\",\"at\":1796623000123,\"lastCheck\":1796622894000}");
        Apply("{\"kind\":\"connected\"}");
        Apply("{\"kind\":\"sent\",\"at\":1796623000234,\"activity\":{\"name\":\"Last check Dec 7, 12:34:15 AM EST\",\"state\":\"Watching Everfall Store\"}}");
        if(!active||!activity.StartsWith("Last check")||sent=="—")return 10;
        needsSetup=false;
        SetWindowText(settings,"Settings");
        personalPresenceEnabled=true;
        RefreshMainControls();
        testUpdateCheck=done=>done("You’re on the latest version.",false);
        testPersonalCheck=done=>done("Discord accepted the activity: 2 NEW LIMITEDS.");
        SendMessage(updateButton,0x00F5,IntPtr.Zero,IntPtr.Zero);
        SendMessage(personalCheckButton,0x00F5,IntPtr.Zero,IntPtr.Zero);
        if(!updateState.StartsWith("You")||!personalActivityState.StartsWith("Discord accepted"))return 39;
        Apply("{\"kind\":\"sent\",\"at\":1796623000234,\"activity\":{\"name\":\""+ "\U0001F525 2 NEW LIMITEDS" +"\",\"state\":\"store.everfallcommunity.com\"}}");
        if(activity!="\U0001F525 2 NEW LIMITEDS")return 42;
        SavePreview(hwnd,"self-test-main.png");
        bool editorOk=false;
        PersonalActivityDialog.Show(hwnd,fixture,2,done=>done("Fixture confirmed."),form=>{
            var details=(System.Windows.Forms.TextBox)form.Controls.Find("Details",true)[0];
            SaveDialogPreview(form,"self-test-activity-default.png");
            details.Text="{quantity} from {store}";
            var actual=form.Controls.Find("PreviewDetails",true)[0].Text;
            SaveDialogPreview(form,"self-test-activity-editor.png");
            var save=(System.Windows.Forms.Button)form.Controls.Find("ApplyLayout",true)[0];
            var url=(System.Windows.Forms.TextBox)form.Controls.Find("Button1Url",true)[0];
            url.Text="http://example.com";
            bool rejected=!save.Enabled;
            url.Text="https://example.com/";
            save.PerformClick();
            var timer=(System.Windows.Forms.ComboBox)form.Controls.Find("ActivityTimer",true)[0];
            timer.SelectedIndex=1;
            var hold=(System.Windows.Forms.NumericUpDown)form.Controls.Find("SoldOutHours",true)[0];
            hold.Value=7.5m;
            bool hasTimer=form.Controls.Find("TimerPreview",true)[0].Text.Contains("(sample)");
            save.PerformClick();
            editorOk=hasTimer&&rejected&&actual=="2 from store.everfallcommunity.com"&&
                File.ReadAllText(Path.Combine(fixture,"personal-drop-layout.json")).Contains("\"soldOutHours\":7.5")&&
                form.Controls.Find("ApplyResult",true)[0].Text.Contains("Fixture confirmed.");
            ((System.Windows.Forms.Button)form.Controls.Find("ResetLayout",true)[0]).PerformClick();
            var count=(System.Windows.Forms.NumericUpDown)form.Controls.Find("PreviewCount",true)[0];
            var label=form.Controls.Find("PreviewDetails",true)[0];
            count.Value=1;
            bool singular=label.Text.EndsWith("1 NEW LIMITED",StringComparison.Ordinal);
            count.Value=2;
            editorOk=editorOk&&details.Text==PersonalActivityDialog.DefaultDetails&&singular&&
                label.Text.EndsWith("2 NEW LIMITEDS",StringComparison.Ordinal);
            var layoutMode=(System.Windows.Forms.ComboBox)form.Controls.Find("ActivityMode",true)[0];
            layoutMode.SelectedIndex=1;
            bool soldPreview=label.Text=="Limiteds Sold Out!";
            details.Text="Back soon: {count}";
            var button1=(System.Windows.Forms.TextBox)form.Controls.Find("Button1Label",true)[0];
            button1.Text="Get Alerts";
            save.PerformClick();
            var saved=File.ReadAllText(Path.Combine(fixture,"personal-drop-layout.json"));
            layoutMode.SelectedIndex=0;
            editorOk=editorOk&&soldPreview&&saved.Contains("\"soldOut\"")&&saved.Contains("Get Alerts")&&saved.Contains("Back soon: {count}")&&button1.Text=="EF Limited Watcher"&&details.Text==PersonalActivityDialog.DefaultDetails;
            form.Close();
        });
        if(!editorOk)return 41;
        bool historyChrome=false;
        PairingDialog.ShowHistory(hwnd,history.Recent(),form=>{
            var close=(System.Windows.Forms.Button)form.Controls.Find("EFCloseWindow",true)[0];
            historyChrome=form.FormBorderStyle==System.Windows.Forms.FormBorderStyle.None&&close.AccessibleName=="Close window";
            SaveDialogPreview(form,"self-test-history-window.png");
            close.PerformClick();
            if(form.Visible)form.Close();
        });
        if(!historyChrome)return 45;
        int visibleEvents=history.Recent().Length;
        Apply("{\"kind\":\"website\",\"at\":1796623000223,\"lastCheck\":1796622894000}");
        if(history.Recent().Length!=visibleEvents)return 23;
        for(int i=0;i<120;i++)history.Record(i%2==0?"reconnect":"connected",1796623000400L+i);
        history.Record("do-not-store-private-text",1796623000555L);
        if(!history.Flush(5000))return 31;
        var persisted=new PresenceHistory(Path.Combine(Data,"self-test-history.txt")).Recent();
        if(persisted.Length!=PresenceHistory.Limit||persisted[0].Kind!="connected" ||
           File.ReadAllText(Path.Combine(Data,"self-test-history.txt")).Contains("do-not-store-private-text"))return 24;
        if(!IsWindowVisible(hwnd))return 11;
        if(SendMessage(hwnd,0x7f,IntPtr.Zero,IntPtr.Zero)!=smallIcon ||
           SendMessage(hwnd,0x7f,new IntPtr(1),IntPtr.Zero)!=icon) return 16;
        Rect windowBounds;
        if(!GetWindowRect(hwnd,out windowBounds))return 43;
        int dragPoint=((windowBounds.top+S(16))<<16)|((windowBounds.left+S(80))&0xffff);
        if(SendMessage(hwnd,0x84,IntPtr.Zero,new IntPtr(dragPoint)).ToInt64()!=2)return 44;
        SendMessage(chromeMinimizeButton,0x00F5,IntPtr.Zero,IntPtr.Zero);if(IsWindowVisible(hwnd))return 12;
        SendMessage(hwnd,Tray,new IntPtr(Open),IntPtr.Zero);if(!IsWindowVisible(hwnd))return 13;
        SendMessage(chromeCloseButton,0x00F5,IntPtr.Zero,IntPtr.Zero);if(IsWindowVisible(hwnd)||!IsWindow(hwnd))return 14;
        DestroyWindow(hwnd);if(IsWindow(hwnd))return 15;
        File.WriteAllText(Path.Combine(Root,"self-test-result.txt"),"Tray lifecycle and display checks passed.");
        return 0;
    }

    delegate IntPtr Handler(IntPtr h,uint m,IntPtr w,IntPtr l);
    [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)] struct WindowClass {
        public uint size,style;public Handler procedure; public int classExtra,windowExtra;
        public IntPtr instance,icon,cursor,background;public string menu,name;public IntPtr smallIcon;
    }
    [StructLayout(LayoutKind.Sequential)] struct Rect {public int left,top,right,bottom;}
    [StructLayout(LayoutKind.Sequential)] struct Point {public int x,y;}
    [StructLayout(LayoutKind.Sequential)] struct Message {public IntPtr handle;public uint msg;public IntPtr wp,lp;public uint time;public Point point;public uint privateData;}
    [StructLayout(LayoutKind.Sequential)] struct PaintStruct{
        public IntPtr dc;public int erase;public Rect paint;public int restore,update;
        [MarshalAs(UnmanagedType.ByValArray,SizeConst=32)]public byte[] reserved;
    }
    [StructLayout(LayoutKind.Sequential)] struct DrawItem{
        public uint control,id,itemId,action,state;public IntPtr controlWindow,dc;public Rect rect;public IntPtr data;
    }
    [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)] struct NotifyData {
        public uint size;public IntPtr hwnd;public uint id,flags,callback;public IntPtr icon;
        [MarshalAs(UnmanagedType.ByValTStr,SizeConst=128)]public string tip;
        public uint state,mask;
        [MarshalAs(UnmanagedType.ByValTStr,SizeConst=256)]public string info;
        public uint version;
        [MarshalAs(UnmanagedType.ByValTStr,SizeConst=64)]public string title;
        public uint infoFlags;public Guid guid;public IntPtr balloon;
    }
    [DllImport("kernel32",CharSet=CharSet.Unicode)]static extern IntPtr GetModuleHandle(string n);
    [DllImport("user32")]static extern bool SetProcessDPIAware();
    [DllImport("user32")]static extern uint GetDpiForSystem();
    [DllImport("dwmapi")]static extern int DwmSetWindowAttribute(IntPtr h,int a,ref int v,int n);
    [DllImport("user32",CharSet=CharSet.Unicode)]static extern ushort RegisterClassEx(ref WindowClass c);
    [DllImport("user32",CharSet=CharSet.Unicode)]static extern uint RegisterWindowMessage(string n);
    [DllImport("user32",CharSet=CharSet.Unicode)]static extern IntPtr CreateWindowEx(uint ex,string c,string t,uint s,int x,int y,int w,int h,IntPtr p,IntPtr m,IntPtr i,IntPtr l);
    [DllImport("user32")]static extern bool PrintWindow(IntPtr window,IntPtr dc,uint flags);
    [DllImport("user32")]static extern bool GetWindowRect(IntPtr hwnd,out Rect bounds);
    [DllImport("user32",CharSet=CharSet.Unicode)]static extern int GetWindowText(IntPtr h,System.Text.StringBuilder text,int max);
    [DllImport("user32",CharSet=CharSet.Unicode)]static extern bool SetWindowText(IntPtr h,string text);
    [DllImport("user32",CharSet=CharSet.Unicode)]static extern IntPtr FindWindow(string c,string t);
    [DllImport("user32",CharSet=CharSet.Unicode)]static extern IntPtr DefWindowProc(IntPtr h,uint m,IntPtr w,IntPtr l);
    [DllImport("user32")]static extern bool ScreenToClient(IntPtr hwnd,ref Point point);
    [DllImport("user32")]static extern bool DrawIconEx(IntPtr dc,int x,int y,IntPtr icon,int width,int height,uint step,IntPtr brush,uint flags);
    [DllImport("user32")]static extern int GetSystemMetrics(int n);
    [DllImport("user32")]static extern IntPtr LoadIcon(IntPtr p,IntPtr n);
    [DllImport("user32")]static extern IntPtr LoadCursor(IntPtr p,IntPtr n);
    [DllImport("user32",CharSet=CharSet.Unicode)]static extern IntPtr LoadImage(IntPtr h,string n,uint t,int x,int y,uint f);
    [DllImport("user32",CharSet=CharSet.Unicode)]static extern int GetMessage(out Message m,IntPtr h,uint f,uint l);
    [DllImport("user32")]static extern bool TranslateMessage(ref Message m);
    [DllImport("user32",CharSet=CharSet.Unicode)]static extern IntPtr DispatchMessage(ref Message m);
    [DllImport("user32",CharSet=CharSet.Unicode)]static extern bool IsDialogMessage(IntPtr h,ref Message m);
    [DllImport("user32")]static extern bool PostMessage(IntPtr h,uint m,IntPtr w,IntPtr l);
    [DllImport("user32")]static extern IntPtr SendMessage(IntPtr h,uint m,IntPtr w,IntPtr l);
    [DllImport("user32")]static extern void PostQuitMessage(int c);
    [DllImport("user32")]static extern bool DestroyWindow(IntPtr h);
    [DllImport("user32")]static extern bool IsWindow(IntPtr h);
    [DllImport("user32")]static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32")]static extern bool IsWindowEnabled(IntPtr h);
    [DllImport("user32")]static extern bool ShowWindow(IntPtr h,int c);
    [DllImport("user32")]static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32")]static extern bool EnableWindow(IntPtr h,bool e);
    [DllImport("user32",CharSet=CharSet.Unicode)]static extern int MessageBox(IntPtr h,string m,string t,uint f);
    [DllImport("user32")]static extern bool InvalidateRect(IntPtr h,IntPtr r,bool e);
    [DllImport("user32")]static extern IntPtr BeginPaint(IntPtr h,out PaintStruct p);
    [DllImport("user32")]static extern bool EndPaint(IntPtr h,ref PaintStruct p);
    [DllImport("user32")]static extern bool GetClientRect(IntPtr h,out Rect r);
    [DllImport("user32")]static extern int FillRect(IntPtr d,ref Rect r,IntPtr b);
    [DllImport("user32")]static extern int FrameRect(IntPtr d,ref Rect r,IntPtr b);
    [DllImport("user32")]static extern bool DrawFocusRect(IntPtr d,ref Rect r);
    [DllImport("user32",CharSet=CharSet.Unicode)]static extern int DrawText(IntPtr d,string t,int n,ref Rect r,uint f);
    [DllImport("gdi32")]static extern IntPtr CreateSolidBrush(int c);
    [DllImport("gdi32")]static extern IntPtr SelectObject(IntPtr dc,IntPtr p);
    [DllImport("gdi32")]static extern bool DeleteObject(IntPtr p);
    [DllImport("gdi32")]static extern int SetBkMode(IntPtr dc,int m);
    [DllImport("gdi32")]static extern uint SetTextColor(IntPtr dc,int c);
    [DllImport("gdi32",CharSet=CharSet.Unicode)]static extern IntPtr CreateFont(int h,int w,int e,int o,int k,uint i,uint u,uint s,uint c,uint a,uint b,uint q,uint p,string face);
    [DllImport("shell32",CharSet=CharSet.Unicode)]static extern bool Shell_NotifyIcon(uint m,ref NotifyData n);
    [DllImport("user32")]static extern IntPtr CreatePopupMenu();
    [DllImport("user32",CharSet=CharSet.Unicode)]static extern bool AppendMenu(IntPtr h,uint flags,UIntPtr id,string t);
    [DllImport("user32")]static extern int TrackPopupMenu(IntPtr h,uint f,int x,int y,int reserved,IntPtr hwnd,IntPtr r);
    [DllImport("kernel32")]static extern uint SetThreadExecutionState(uint flags);
    [DllImport("user32")]static extern bool DestroyMenu(IntPtr h);
    [DllImport("user32")]static extern bool GetCursorPos(out Point p);
}
