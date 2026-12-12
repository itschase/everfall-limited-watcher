using System;
using System.Collections.Generic;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;
using System.Windows.Forms;

internal static class PersonalActivityDialog {
    internal const string DefaultDetails="{fire} {count} NEW {limited_word}", DefaultState="{store}";
    static readonly string[] Types={"Playing","Listening","Watching","Competing"};
    static readonly int[] TypeIds={0,2,3,5};
    static readonly string[] Tokens={"{quantity}","{count}","{fire}","{store}","{website}","{watcher}","{limited_word}",
        "{first_detected}","{first_detected_time}","{first_detected_utc}","{last_checked}","{last_checked_time}","{last_checked_utc}","{sold_out_word}","{sold_out_lower}","{release_verb}"};
    static readonly string[] TimerKeys={"none","first","last"};
    static readonly Regex Token=new Regex(@"\{([a-z_]+)\}",RegexOptions.CultureInvariant);
    static readonly JavaScriptSerializer Json=new JavaScriptSerializer{MaxJsonLength=8192,RecursionLimit=6};
    static readonly UTF8Encoding Utf8=new UTF8Encoding(false,true);
    internal sealed class Layout {
        public int type {get;set;}
        public string details {get;set;}
        public string timer {get;set;}
        public decimal? soldOutHours {get;set;}
        public Layout soldOut {get;set;}
        public string state {get;set;}
        public bool watcherButton {get;set;}
        public bool storeButton {get;set;}
        public string watcherLabel {get;set;}
        public string watcherUrl {get;set;}
        public string storeLabel {get;set;}
        public string storeUrl {get;set;}
    }
    static Layout Default(){return new Layout{type=3,details=DefaultDetails,state=DefaultState,timer="none",soldOutHours=5,watcherButton=true,storeButton=true,
        watcherLabel="EF Limited Watcher",watcherUrl="https://everfall-limited-watcher.itschase.workers.dev/",
        storeLabel="Everfall Store",storeUrl="https://store.everfallcommunity.com/category/limited-cars"};}
    static Layout DefaultSoldOut(Layout legacy=null) {
        var value=Default();
        if(legacy!=null){value.type=legacy.type;value.watcherButton=legacy.watcherButton;value.storeButton=legacy.storeButton;value.watcherLabel=legacy.watcherLabel;value.watcherUrl=legacy.watcherUrl;value.storeLabel=legacy.storeLabel;value.storeUrl=legacy.storeUrl;}
        value.details="{sold_out_word} Sold Out!";
        value.state="Get notified when the next {sold_out_lower} {release_verb}!";
        return value;
    }
    static string FormatTime(long? timestamp,string format) {
        if(!timestamp.HasValue||timestamp.Value<=0||timestamp.Value>253402300799999L)return "Unavailable";
        var date=DateTimeOffset.FromUnixTimeMilliseconds(timestamp.Value);
        if(format=="utc")return date.ToUniversalTime().ToString("MMM d, h:mm tt",CultureInfo.InvariantCulture)+" UTC";
        return date.ToLocalTime().ToString(format=="clock"?"h:mm tt":"MMM d, h:mm tt",CultureInfo.InvariantCulture);
    }
    static string Expand(string template,int count,long? first=null,long? last=null) {
        return Token.Replace(Regex.Replace(template??"",@"(\{(?:count|quantity)\}[ \t]+NEW[ \t]+)LIMITEDS?\b","$1{limited_word}"),m=>{
            switch(m.Groups[1].Value) {
                case "sold_out_word":return count==1?"Limited":"Limiteds";
                case "sold_out_lower":return count==1?"limited":"limiteds";
                case "release_verb":return count==1?"releases":"release";
                case "limited_word":return count==1?"LIMITED":"LIMITEDS";
                case "quantity":
                case "count":return count.ToString(CultureInfo.InvariantCulture);
                case "fire":return "\U0001F525";
                case "store":return "store.everfallcommunity.com";
                case "website":return "everfall-limited-watcher.itschase.workers.dev";
                case "watcher":return "EF Limited Watcher";
                case "first_detected":return FormatTime(first,"date");
                case "first_detected_time":return FormatTime(first,"clock");
                case "first_detected_utc":return FormatTime(first,"utc");
                case "last_checked":return FormatTime(last,"date");
                case "last_checked_time":return FormatTime(last,"clock");
                case "last_checked_utc":return FormatTime(last,"utc");
                default:return m.Value;
            }
        }).Trim();
    }
    static bool ValidText(string template) {
        if(template==null||template.Length>128||Regex.IsMatch(template,@"[\x00-\x1f\x7f]"))return false;
        return !Regex.IsMatch(Token.Replace(template,m=>Array.IndexOf(Tokens,m.Value)>=0?"":m.Value),@"[{}]") &&
               Expand(template,1000,1797263940000L,1797263940000L).Length<=128;
    }
    static bool ValidButton(string label,string url){
        Uri parsed;
        return !String.IsNullOrWhiteSpace(label)&&label.Length<=32&&!Regex.IsMatch(label,@"[\x00-\x1f\x7f]")&&
            url!=null&&url.Length<=512&&!Regex.IsMatch(url,@"[\s\\]")&&url.StartsWith("https://",StringComparison.OrdinalIgnoreCase)&&
            Uri.TryCreate(url,UriKind.Absolute,out parsed)&&parsed.Scheme=="https"&&parsed.Host.Contains(".")&&String.IsNullOrEmpty(parsed.UserInfo);
    }
    static bool Valid(Layout value){
        return value!=null&&Array.IndexOf(TypeIds,value.type)>=0&&
            ValidText(value.details)&&ValidText(value.state)&&!String.IsNullOrWhiteSpace(value.details)&&
            (!value.watcherButton||ValidButton(value.watcherLabel,value.watcherUrl))&&
            (!value.storeButton||ValidButton(value.storeLabel,value.storeUrl));
    }
    static Layout Read(string path) {
        try {
            if(!File.Exists(path)||new FileInfo(path).Length>8192)return Default();
            var value=Json.Deserialize<Layout>(File.ReadAllText(path,Utf8));
            return Valid(value)?value:Default();
        } catch {return Default();}
    }
    static void Save(string path,Layout value) {
        if(!Valid(value)||(value.soldOut!=null&&!Valid(value.soldOut)))throw new InvalidDataException();
        Directory.CreateDirectory(Path.GetDirectoryName(path));
        var scratch=path+"."+Guid.NewGuid().ToString("N")+".tmp";
        try {
            File.WriteAllText(scratch,Json.Serialize(value),Utf8);
            if(File.Exists(path))File.Replace(scratch,path,null);
            else File.Move(scratch,path);
        } finally {if(File.Exists(scratch))File.Delete(scratch);}
    }
    internal static void Show(IntPtr parent,string folder,int count,Action<Action<string>> apply,Action<Form> previewTest=null,long? first=null,long? last=null) {
        string path=Path.Combine(folder,"personal-drop-layout.json");
        var existing=Read(path);
        var bg=PresenceTheme.Background;var fg=PresenceTheme.Text;var muted=PresenceTheme.Muted;
        using(var form=new Form {Text="Personal Discord activity editor",ClientSize=new Size(756,628),
            StartPosition=FormStartPosition.CenterParent,FormBorderStyle=FormBorderStyle.FixedDialog,ShowInTaskbar=false,
            MaximizeBox=false,MinimizeBox=false,BackColor=bg,ForeColor=fg,Font=new Font("Segoe UI",10)}) {
            var title=new Label{Text="Personal Discord activity",Location=new Point(20,16),AutoSize=true,Font=new Font("Segoe UI Semibold",16)};
            var mode=new ComboBox{Name="ActivityMode",DropDownStyle=ComboBoxStyle.DropDownList,Location=new Point(552,26),Width=184,AccessibleName="Activity layout"};
            mode.Items.AddRange(new[]{"In stock","Sold out"});mode.SelectedIndex=0;
            var intro=new Label{Text="Preview a layout here, then apply it to your Discord profile. The bot is unchanged.",
                Location=new Point(20,50),Size=new Size(520,28),ForeColor=muted};
            var type=new ComboBox{Name="ActivityType",DropDownStyle=ComboBoxStyle.DropDownList,Location=new Point(20,103),Width=172,AccessibleName="Activity type"};
            type.Items.AddRange(Types);
            var preset=new ComboBox{Name="Preset",DropDownStyle=ComboBoxStyle.DropDownList,Location=new Point(206,103),Width=170,AccessibleName="Starting layout"};
            preset.Items.AddRange(new[] {"Current layout","Original","Store first","Compact"});preset.SelectedIndex=0;
            var details=new TextBox{Name="Details",Location=new Point(20,166),Width=356,Height=30,AutoSize=false,MaxLength=128,AccessibleName="Details template"};
            var state=new TextBox{Name="State",Location=new Point(20,229),Width=356,Height=30,AutoSize=false,MaxLength=128,AccessibleName="State template"};
            var variable=new ComboBox{Name="Variable",DropDownStyle=ComboBoxStyle.DropDownList,Location=new Point(20,289),Width=242,AccessibleName="Variable"};
            variable.Items.AddRange(Tokens);variable.SelectedIndex=0;
            var insert=new Button{Text="Insert",Location=new Point(274,286),Size=new Size(102,32)};
            var timer=new ComboBox{Name="ActivityTimer",DropDownStyle=ComboBoxStyle.DropDownList,Location=new Point(130,332),Width=246,AccessibleName="Elapsed timer source"};
            timer.Items.AddRange(new[]{"No elapsed timer","Since first detected","Since last checked"});
            var watcher=new CheckBox{Name="WatcherButton",Text="Enable button 1",Location=new Point(20,397),AutoSize=true};
            var store=new CheckBox{Name="StoreButton",Text="Enable button 2",Location=new Point(20,455),AutoSize=true};

            var label1=new TextBox{Name="Button1Label",Location=new Point(20,420),Width=194,Height=28,AutoSize=false,MaxLength=32,AccessibleName="Button 1 label"};
            var url1=new TextBox{Name="Button1Url",Location=new Point(228,420),Width=508,Height=28,AutoSize=false,MaxLength=512,AccessibleName="Button 1 HTTPS URL"};
            var label2=new TextBox{Name="Button2Label",Location=new Point(20,480),Width=194,Height=28,AutoSize=false,MaxLength=32,AccessibleName="Button 2 label"};
            var url2=new TextBox{Name="Button2Url",Location=new Point(228,480),Width=508,Height=28,AutoSize=false,MaxLength=512,AccessibleName="Button 2 HTTPS URL"};
            var hold=new NumericUpDown{Name="SoldOutHours",Location=new Point(470,529),Width=91,Minimum=0,Maximum=8760,DecimalPlaces=1,Increment=0.5m,Value=5,AccessibleName="Sold-out activity duration in hours"};
            var reset=new Button{Name="ResetLayout",Text="Reset to default",Location=new Point(20,525),Size=new Size(146,32)};
            var card=new Panel {Location=new Point(398,85),Size=new Size(338,274),BackColor=PresenceTheme.Surface};
            var sample=new NumericUpDown{Name="PreviewCount",Location=new Point(222,15),Width=96,Minimum=1,Maximum=1000,Value=count>0?Math.Min(count,1000):2,AccessibleName="Sample drop count"};
            var previewType=new Label{Location=new Point(16,68),Size=new Size(306,24),ForeColor=muted};
            var previewDetails=new Label{Name="PreviewDetails",Location=new Point(16,96),Size=new Size(306,56),Font=new Font("Segoe UI Emoji",12),UseCompatibleTextRendering=true};
            var previewState=new Label{Name="PreviewState",Location=new Point(16,152),Size=new Size(306,39),ForeColor=muted};
            var previewButtons=new Label{Location=new Point(16,206),Size=new Size(306,41)};
            var timePreview=new Label{Name="TimerPreview",Location=new Point(16,248),Size=new Size(306,22),ForeColor=muted};
            card.Controls.AddRange(new Control[]{LabelAt("Discord preview / sample count",16,18),sample,previewType,previewDetails,previewState,previewButtons,timePreview});

            var result=new Label{Name="ApplyResult",Location=new Point(20,580),Size=new Size(410,41),ForeColor=muted,AccessibleName="Activity editor result"};
            var save=new Button{Name="ApplyLayout",Text="Save and apply",Location=new Point(454,576),Size=new Size(154,34)};
            var close=new Button{Name="CloseEditor",Text="Close",Location=new Point(620,576),Size=new Size(116,34),DialogResult=DialogResult.Cancel};
            form.CancelButton=close;
            form.Controls.AddRange(new Control[]{title,LabelAt("Edit layout",552,7),mode,intro,LabelAt("Activity type",20,83),type,LabelAt("Starting layout",206,83),preset,
                LabelAt("Details",20,145),details,LabelAt("State",20,208),state,LabelAt("Template variable",20,268),variable,insert,LabelAt("Elapsed timer",20,335),timer,
                LabelAt("LINK BUTTONS",20,370),LabelAt("HTTPS destination",228,395),watcher,label1,url1,store,label2,url2,reset,hold,LabelAt("Sold-out hours (0 = off)",573,532),card,result,save,close});
            PresenceTheme.Apply(form);
            save.BackColor=Color.FromArgb(38,64,44);save.FlatAppearance.BorderColor=Color.FromArgb(75,116,78);
            TextBox target=details;
            details.Enter+=(s,e)=>target=details;
            state.Enter+=(s,e)=>target=state;
            insert.Click+=(s,e)=>{target.SelectedText=(string)variable.SelectedItem;target.Focus();};
            bool saving=false;
            Func<Layout> readDraft=()=>new Layout{type=TypeIds[Math.Max(0,type.SelectedIndex)],details=details.Text,state=state.Text,timer=TimerKeys[Math.Max(0,timer.SelectedIndex)],soldOutHours=hold.Value,
                watcherButton=watcher.Checked,storeButton=store.Checked,watcherLabel=label1.Text.Trim(),watcherUrl=url1.Text.Trim(),
                storeLabel=label2.Text.Trim(),storeUrl=url2.Text.Trim()};
            var drafts=new Layout[]{existing,Valid(existing.soldOut)?existing.soldOut:DefaultSoldOut(existing)};
            int activeMode=0;
            bool filling=false;
            Action repaint=()=>{
                var draft=readDraft();int n=(int)sample.Value;
                previewType.Text=Types[Math.Max(0,type.SelectedIndex)]+" EF Limited";
                long checkedSample=last??DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
                long firstSample=activeMode==1?checkedSample-27*60000:first??(checkedSample-27*60000);
                previewDetails.Text=Expand(draft.details,n,firstSample,checkedSample);
                previewState.Text=Expand(draft.state,n,firstSample,checkedSample);
                timePreview.Text=draft.timer=="none"?"":draft.timer=="first"?"Since "+FormatTime(firstSample,"date")+(activeMode==0&&first.HasValue?"":" (sample)"):
                    "Since "+FormatTime(checkedSample,"date")+(last.HasValue?"":" (sample)");
                previewButtons.Text=(draft.watcherButton?draft.watcherLabel:"")+
                    (draft.watcherButton&&draft.storeButton?"    |    ":"")+(draft.storeButton?draft.storeLabel:"");
                label1.Enabled=url1.Enabled=watcher.Checked;
                label2.Enabled=url2.Enabled=store.Checked;
                save.Enabled=Valid(draft)&&Valid(drafts[1-activeMode])&&!saving;
                if(!Valid(draft))result.Text="Check your variables, line lengths and button labels. Links must begin with https://.";
                else if(!Valid(drafts[1-activeMode]))result.Text="Check the other layout before saving.";
            };
            Action<Layout> fill=value=>{
                type.SelectedIndex=Array.IndexOf(TypeIds,value.type);
                timer.SelectedIndex=Math.Max(0,Array.IndexOf(TimerKeys,value.timer));

                details.Text=value.details;state.Text=value.state;
                label1.Text=value.watcherLabel;url1.Text=value.watcherUrl;
                label2.Text=value.storeLabel;url2.Text=value.storeUrl;
                watcher.Checked=value.watcherButton;store.Checked=value.storeButton;repaint();
            };
            hold.Value=Math.Max(0,Math.Min(8760,existing.soldOutHours??5));
            mode.SelectedIndexChanged+=(s,e)=>{
                if(mode.SelectedIndex<0||mode.SelectedIndex==activeMode)return;
                drafts[activeMode]=readDraft();
                activeMode=mode.SelectedIndex;
                filling=true;
                preset.SelectedIndex=0;
                preset.Enabled=activeMode==0&&!saving;
                timer.Items[1]=activeMode==1?"Since sold out":"Since first detected";
                fill(drafts[activeMode]);
                filling=false;
                result.Text=Valid(drafts[1-activeMode])?"Preview only. Save and apply when it looks right.":"Check the other layout before saving.";
            };
            Action draftChanged=()=>{if(filling)return;if(!saving)result.Text="Preview only. Save and apply when it looks right.";repaint();};
            type.SelectedIndexChanged+=(s,e)=>draftChanged();timer.SelectedIndexChanged+=(s,e)=>draftChanged();
            details.TextChanged+=(s,e)=>draftChanged();state.TextChanged+=(s,e)=>draftChanged();
            hold.ValueChanged+=(s,e)=>draftChanged();
            sample.ValueChanged+=(s,e)=>repaint();
            label1.TextChanged+=(s,e)=>draftChanged();url1.TextChanged+=(s,e)=>draftChanged();
            label2.TextChanged+=(s,e)=>draftChanged();url2.TextChanged+=(s,e)=>draftChanged();
            reset.Click+=(s,e)=>{fill(activeMode==1?DefaultSoldOut():Default());result.Text="Default preview restored. Save and apply to use it on Discord.";};
            watcher.CheckedChanged+=(s,e)=>draftChanged();store.CheckedChanged+=(s,e)=>draftChanged();
            preset.SelectedIndexChanged+=(s,e)=>{
                if(filling||activeMode!=0)return;
                var value=preset.SelectedIndex==0?existing:Default();
                if(preset.SelectedIndex==2){value.details="{watcher}";value.state="{fire} {count} in stock";}
                if(preset.SelectedIndex==3){value.details="{count} in stock";value.state="";value.watcherButton=false;}
                fill(value);
            };
            save.Click+=(s,e)=>{
                drafts[activeMode]=readDraft();
                if(!Valid(drafts[0])||!Valid(drafts[1])||saving)return;
                var draft=drafts[0];
                draft.soldOut=drafts[1];
                draft.soldOutHours=hold.Value;
                try{Save(path,draft); }
                catch{result.Text="Could not save this layout. Your previous layout is unchanged.";return;}
                saving=true;repaint();result.Text="Saved. Checking Discord...";
                apply(message=>{
                    if(form.IsDisposed)return;
                    saving=false;repaint();result.Text="Saved. "+message;
                });
            };
            fill(existing);
            if(previewTest!=null)form.Shown+=(s,e)=>form.BeginInvoke((Action)(()=>previewTest(form)));
            form.ShowDialog(new Owner(parent));
        }
    }
    static Label LabelAt(string value,int x,int y){return new Label{Text=value,Location=new Point(x,y),AutoSize=true};}
    private sealed class Owner:IWin32Window {
        public IntPtr Handle {get;private set;}
        internal Owner(IntPtr hwnd){Handle=hwnd;}
    }
}
