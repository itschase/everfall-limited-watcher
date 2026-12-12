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
    internal const string DefaultDetails="{fire} {count} NEW LIMITED", DefaultState="{store}";
    static readonly string[] Types={"Playing","Listening","Watching","Competing"};
    static readonly int[] TypeIds={0,2,3,5};
    static readonly string[] Tokens={"{quantity}","{count}","{fire}","{store}","{website}","{watcher}"};
    static readonly Regex Token=new Regex(@"\{([a-z]+)\}",RegexOptions.CultureInvariant);
    static readonly JavaScriptSerializer Json=new JavaScriptSerializer{MaxJsonLength=8192,RecursionLimit=4};
    static readonly UTF8Encoding Utf8=new UTF8Encoding(false,true);
    internal sealed class Layout {
        public int type {get;set;}
        public string details {get;set;}
        public string state {get;set;}
        public bool watcherButton {get;set;}
        public bool storeButton {get;set;}
        public string watcherLabel {get;set;}
        public string watcherUrl {get;set;}
        public string storeLabel {get;set;}
        public string storeUrl {get;set;}
    }
    static Layout Default(){return new Layout{type=3,details=DefaultDetails,state=DefaultState,watcherButton=true,storeButton=true,
        watcherLabel="EF Limited Watcher",watcherUrl="https://everfall-limited-watcher.itschase.workers.dev/",
        storeLabel="Everfall Store",storeUrl="https://store.everfallcommunity.com/category/limited-cars"};}
    static string Expand(string template,int count) {
        return Token.Replace(template??"",m=>{
            switch(m.Groups[1].Value) {
                case "quantity":
                case "count":return count.ToString(CultureInfo.InvariantCulture);
                case "fire":return "\U0001F525";
                case "store":return "store.everfallcommunity.com";
                case "website":return "everfall-limited-watcher.itschase.workers.dev";
                case "watcher":return "EF Limited Watcher";
                default:return m.Value;
            }
        }).Trim();
    }
    static bool ValidText(string template) {
        if(template==null||template.Length>128||Regex.IsMatch(template,@"[\x00-\x1f\x7f]"))return false;
        return !Regex.IsMatch(new Regex(@"\{(?:quantity|count|fire|store|website|watcher)\}").Replace(template,""),@"[{}]") &&
               Expand(template,1000).Length<=128;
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
        if(!Valid(value))throw new InvalidDataException();
        Directory.CreateDirectory(Path.GetDirectoryName(path));
        var scratch=path+"."+Guid.NewGuid().ToString("N")+".tmp";
        try {
            File.WriteAllText(scratch,Json.Serialize(value),Utf8);
            if(File.Exists(path))File.Replace(scratch,path,null);
            else File.Move(scratch,path);
        } finally {if(File.Exists(scratch))File.Delete(scratch);}
    }
    internal static void Show(IntPtr parent,string folder,int count,Action<Action<string>> apply,Action<Form> previewTest=null) {
        string path=Path.Combine(folder,"personal-drop-layout.json");
        var existing=Read(path);
        var bg=Color.FromArgb(21,21,24);var fg=Color.FromArgb(243,243,245);var muted=Color.FromArgb(191,191,201);
        using(var form=new Form {Text="Personal Discord activity editor",ClientSize=new Size(740,548),
            StartPosition=FormStartPosition.CenterParent,FormBorderStyle=FormBorderStyle.FixedDialog,ShowInTaskbar=false,
            MaximizeBox=false,MinimizeBox=false,BackColor=bg,ForeColor=fg,Font=new Font("Segoe UI",10)}) {
            var title=new Label{Text="Personal Discord activity",Location=new Point(20,16),AutoSize=true,Font=new Font("Segoe UI Semibold",16)};
            var intro=new Label{Text="Preview a layout here, then apply it to your Discord profile. The bot is unchanged.",
                Location=new Point(20,50),Size=new Size(700,25),ForeColor=muted};
            var type=new ComboBox{Name="ActivityType",DropDownStyle=ComboBoxStyle.DropDownList,Location=new Point(20,102),Width=160,AccessibleName="Activity type"};
            type.Items.AddRange(Types);
            var preset=new ComboBox{Name="Preset",DropDownStyle=ComboBoxStyle.DropDownList,Location=new Point(192,102),Width=160,AccessibleName="Starting layout"};
            preset.Items.AddRange(new[] {"Current layout","Original","Store first","Compact"});preset.SelectedIndex=0;
            var details=new TextBox{Name="Details",Location=new Point(20,161),Width=332,MaxLength=128,AccessibleName="Details template"};
            var state=new TextBox{Name="State",Location=new Point(20,221),Width=332,MaxLength=128,AccessibleName="State template"};
            var variable=new ComboBox{Name="Variable",DropDownStyle=ComboBoxStyle.DropDownList,Location=new Point(20,260),Width=220,AccessibleName="Variable"};
            variable.Items.AddRange(Tokens);variable.SelectedIndex=0;
            var insert=new Button{Text="Insert",Location=new Point(252,259),Size=new Size(100,27)};
            var watcher=new CheckBox{Name="WatcherButton",Text="Show button 1",Location=new Point(20,303),AutoSize=true};
            var store=new CheckBox{Name="StoreButton",Text="Show button 2",Location=new Point(20,382),AutoSize=true};

            var label1=new TextBox{Name="Button1Label",Location=new Point(20,330),Width=188,MaxLength=32,AccessibleName="Button 1 label"};
            var url1=new TextBox{Name="Button1Url",Location=new Point(220,330),Width=499,MaxLength=512,AccessibleName="Button 1 HTTPS URL"};
            var label2=new TextBox{Name="Button2Label",Location=new Point(20,410),Width=188,MaxLength=32,AccessibleName="Button 2 label"};
            var url2=new TextBox{Name="Button2Url",Location=new Point(220,410),Width=499,MaxLength=512,AccessibleName="Button 2 HTTPS URL"};
            var reset=new Button{Name="ResetLayout",Text="Reset to default",Location=new Point(20,460),Size=new Size(146,30)};
            var card=new Panel {Location=new Point(380,85),Size=new Size(339,232),BackColor=Color.FromArgb(35,35,41)};
            var sample=new NumericUpDown{Name="PreviewCount",Location=new Point(120,15),Width=80,Minimum=1,Maximum=1000,Value=count>0?Math.Min(count,1000):2,AccessibleName="Sample drop count"};
            var previewType=new Label{Location=new Point(14,65),Size=new Size(308,24),ForeColor=muted};
            var previewDetails=new Label{Name="PreviewDetails",Location=new Point(14,95),Size=new Size(308,55),Font=new Font("Segoe UI Semibold",12)};
            var previewState=new Label{Name="PreviewState",Location=new Point(14,154),Size=new Size(308,47),ForeColor=muted};
            var previewButtons=new Label{Location=new Point(14,203),Size=new Size(308,25)};
            card.Controls.AddRange(new Control[]{LabelAt("Preview count",14,18),sample,previewType,previewDetails,previewState,previewButtons});

            var result=new Label{Name="ApplyResult",Location=new Point(20,501),Size=new Size(405,38),ForeColor=muted,AccessibleName="Activity editor result"};
            var save=new Button{Name="ApplyLayout",Text="Save and apply",Location=new Point(439,496),Size=new Size(156,32)};
            var close=new Button{Name="CloseEditor",Text="Close",Location=new Point(607,496),Size=new Size(112,32),DialogResult=DialogResult.Cancel};
            form.CancelButton=close;
            form.Controls.AddRange(new Control[]{title,intro,LabelAt("Activity type",20,82),type,LabelAt("Starting layout",192,82),preset,
                LabelAt("Details",20,141),details,LabelAt("State",20,201),state,variable,insert,watcher,label1,url1,store,label2,url2,reset,card,result,save,close});
            foreach(var field in new Control[]{type,preset,details,state,variable,label1,url1,label2,url2,sample}) {
                field.BackColor=Color.FromArgb(31,31,37);field.ForeColor=fg;
            }
            TextBox target=details;
            details.Enter+=(s,e)=>target=details;
            state.Enter+=(s,e)=>target=state;
            insert.Click+=(s,e)=>{target.SelectedText=(string)variable.SelectedItem;target.Focus();};
            bool saving=false;
            Func<Layout> readDraft=()=>new Layout{type=TypeIds[Math.Max(0,type.SelectedIndex)],details=details.Text,state=state.Text,
                watcherButton=watcher.Checked,storeButton=store.Checked,watcherLabel=label1.Text.Trim(),watcherUrl=url1.Text.Trim(),
                storeLabel=label2.Text.Trim(),storeUrl=url2.Text.Trim()};
            Action repaint=()=>{
                var draft=readDraft();int n=(int)sample.Value;
                previewType.Text=Types[Math.Max(0,type.SelectedIndex)]+" EF Limited";
                previewDetails.Text=Expand(draft.details,n);
                previewState.Text=Expand(draft.state,n);
                previewButtons.Text=(draft.watcherButton?draft.watcherLabel:"")+
                    (draft.watcherButton&&draft.storeButton?"    |    ":"")+(draft.storeButton?draft.storeLabel:"");
                label1.Enabled=url1.Enabled=watcher.Checked;
                label2.Enabled=url2.Enabled=store.Checked;
                save.Enabled=Valid(draft)&&!saving;
                if(!Valid(draft))result.Text="Check your variables, line lengths and button labels. Links must begin with https://.";
            };
            Action<Layout> fill=value=>{
                type.SelectedIndex=Array.IndexOf(TypeIds,value.type);
                details.Text=value.details;state.Text=value.state;
                label1.Text=value.watcherLabel;url1.Text=value.watcherUrl;
                label2.Text=value.storeLabel;url2.Text=value.storeUrl;
                watcher.Checked=value.watcherButton;store.Checked=value.storeButton;repaint();
            };
            Action draftChanged=()=>{if(!saving)result.Text="Preview only. Save and apply when it looks right.";repaint();};
            type.SelectedIndexChanged+=(s,e)=>draftChanged();
            details.TextChanged+=(s,e)=>draftChanged();state.TextChanged+=(s,e)=>draftChanged();
            sample.ValueChanged+=(s,e)=>repaint();
            label1.TextChanged+=(s,e)=>draftChanged();url1.TextChanged+=(s,e)=>draftChanged();
            label2.TextChanged+=(s,e)=>draftChanged();url2.TextChanged+=(s,e)=>draftChanged();
            reset.Click+=(s,e)=>{fill(Default());result.Text="Default preview restored. Save and apply to use it on Discord.";};
            watcher.CheckedChanged+=(s,e)=>draftChanged();store.CheckedChanged+=(s,e)=>draftChanged();
            preset.SelectedIndexChanged+=(s,e)=>{
                var value=preset.SelectedIndex==0?existing:Default();
                if(preset.SelectedIndex==2){value.details="{watcher}";value.state="{fire} {count} in stock";}
                if(preset.SelectedIndex==3){value.details="{count} in stock";value.state="";value.watcherButton=false;}
                fill(value);
            };
            save.Click+=(s,e)=>{
                var draft=readDraft();if(!Valid(draft)||saving)return;
                try{Save(path,draft);}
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
