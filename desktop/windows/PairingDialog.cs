using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Windows.Forms;

internal static class PairingDialog {
    internal const string Unpaired="UNPAIRED";
    internal static bool IsUnpaired(string path) {
        bool result=false;
        RelayProcess.UseSecret(path,b=>result=ReadFields(b)[1]==Unpaired,true,true);
        return result;
    }
    private static string[] ReadFields(byte[] bytes) {
        return Encoding.ASCII.GetString(bytes).TrimEnd('\n').Split('\n');
    }
    private static string ReadBotToken(string pairedFile, string legacyFile) {
        bool paired=File.Exists(pairedFile);
        string result=null;
        RelayProcess.UseSecret(paired?pairedFile:legacyFile,b=>result=ReadFields(b)[0],paired,true);
        return result;
    }
    private sealed class Owner : IWin32Window {
        public IntPtr Handle { get; private set; }
        public Owner(IntPtr handle) { Handle=handle; }
    }
    internal static string GenerateKey() {
        var bytes=new byte[32];
        try {
            using(var rng=RandomNumberGenerator.Create()) rng.GetBytes(bytes);
            return BitConverter.ToString(bytes).Replace("-","").ToLowerInvariant();
        } finally { Array.Clear(bytes,0,bytes.Length); }
    }
    internal static void Save(string path, string token, string key) {
        string parent=Path.GetDirectoryName(path);
        Directory.CreateDirectory(parent);
        string temp=path+"."+Guid.NewGuid().ToString("N")+".tmp";
        byte[] raw=Encoding.Unicode.GetBytes(token+"\n"+key);
        byte[] encrypted=null;
        try {
            encrypted=ProtectedData.Protect(raw,null,DataProtectionScope.CurrentUser);
            File.WriteAllText(temp,BitConverter.ToString(encrypted).Replace("-",""),Encoding.ASCII);
            if(File.Exists(path)) File.Replace(temp,path,null);
            else File.Move(temp,path);
        } finally {
            if(File.Exists(temp)) File.Delete(temp);
            if(encrypted!=null) Array.Clear(encrypted,0,encrypted.Length);
            Array.Clear(raw,0,raw.Length);
        }
    }
    private static int Validate(string script, string token, string key) {
        var input=Encoding.ASCII.GetBytes(token+"\n"+key+"\n");
        try {
            var start=new ProcessStartInfo {
                FileName=RelayProcess.FindNode(), Arguments="\""+script+"\" --check-pairing", WorkingDirectory=Path.GetDirectoryName(script),
                UseShellExecute=false, CreateNoWindow=true, RedirectStandardInput=true, RedirectStandardError=true, RedirectStandardOutput=true
            };
            foreach(string name in new[]{"NODE_OPTIONS","NODE_TLS_REJECT_UNAUTHORIZED","NODE_EXTRA_CA_CERTS"}) start.EnvironmentVariables.Remove(name);
            using(var child=new Process {StartInfo=start}) {
                child.OutputDataReceived+=(s,e)=>{};child.ErrorDataReceived+=(s,e)=>{};
                child.Start();child.BeginOutputReadLine();child.BeginErrorReadLine();
                child.StandardInput.BaseStream.Write(input,0,input.Length);child.StandardInput.Close();
                if(!child.WaitForExit(25000)) {try{child.Kill();child.WaitForExit(1000);}catch{}return 4;}
                return child.ExitCode;
            }
        } catch {return 4;}
        finally {Array.Clear(input,0,input.Length);}
    }
    internal static void ShowHistory(IntPtr parent, PresenceHistory.Entry[] entries,Action<Form> offlinePreview=null) {
        using(var dialog = new Form { Text="EF Limited Presence history", ClientSize=new Size(510,345),
            StartPosition=FormStartPosition.CenterParent,ShowInTaskbar=false,BackColor=Color.FromArgb(18,18,20),
            ForeColor=Color.FromArgb(241,241,244),Font=new Font("Segoe UI",10) })
        using(var list = new DataGridView { Dock=DockStyle.Fill,ReadOnly=true,AllowUserToAddRows=false,AllowUserToDeleteRows=false,
            AllowUserToResizeRows=false,RowHeadersVisible=false,MultiSelect=false,EnableHeadersVisualStyles=false,
            SelectionMode=DataGridViewSelectionMode.FullRowSelect,BorderStyle=BorderStyle.None,
            BackgroundColor=PresenceTheme.Background,GridColor=PresenceTheme.Border,AccessibleName="Recent activity and connection changes" }) {
            list.DefaultCellStyle.BackColor=PresenceTheme.Background;
            list.DefaultCellStyle.ForeColor=PresenceTheme.Text;
            list.DefaultCellStyle.SelectionBackColor=Color.FromArgb(35,50,43);
            list.DefaultCellStyle.SelectionForeColor=PresenceTheme.Text;
            list.ColumnHeadersDefaultCellStyle.BackColor=PresenceTheme.Surface;
            list.ColumnHeadersDefaultCellStyle.ForeColor=PresenceTheme.Muted;
            list.RowTemplate.Height=29;
            var time=new DataGridViewTextBoxColumn{HeaderText="Time",Width=174,SortMode=DataGridViewColumnSortMode.NotSortable};
            var change=new DataGridViewTextBoxColumn{HeaderText="Change",AutoSizeMode=DataGridViewAutoSizeColumnMode.Fill,SortMode=DataGridViewColumnSortMode.NotSortable};
            list.Columns.AddRange(time,change);
            foreach(var entry in entries)
                list.Rows.Add(DateTimeOffset.FromUnixTimeMilliseconds(entry.Time).ToLocalTime().ToString("MMM d, h:mm:ss tt"),entry.Label);
            if(entries.Length==0)list.Rows.Add("-", "No connection or activity changes yet.");
            dialog.Controls.Add(list);
            PresenceTheme.Apply(dialog);
            if(offlinePreview!=null)dialog.Shown+=(s,e)=>dialog.BeginInvoke((Action)(()=>offlinePreview(dialog)));
            dialog.ShowDialog(new Owner(parent));
        }
    }


    internal static string CurrentStatus(string pairedFile, string legacyFile) {
        if(!File.Exists(pairedFile)) return File.Exists(legacyFile) ? "Legacy connection — not paired" : "Setup incomplete";
        try {return IsUnpaired(pairedFile) ? "Setup incomplete" : "Paired on this PC";}
        catch {return "Saved setup unreadable";}
    }
    internal static bool NeedsSetup(string pairedFile,string legacyFile) {
        return CurrentStatus(pairedFile,legacyFile)!="Paired on this PC";
    }
    internal static bool ShowSettings(IntPtr parent,string script,string pairedFile,string legacyFile,Action<Form> offlinePreview=null,Action<Action<string,bool>> checkUpdates=null,
        Func<bool> personalEnabled=null,Action<IntPtr> togglePersonal=null,Action<Action<string>> checkPersonal=null,Func<string> readPersonalStatus=null) {
        string status=CurrentStatus(pairedFile,legacyFile);
        bool paired=status=="Paired on this PC";
        bool busy=false, rotate=false, resetDone=false;
        var bg=PresenceTheme.Background;var ink=PresenceTheme.Text;var muted=PresenceTheme.Muted;
        using(var form=new Form{Text="EF Limited Presence settings",ClientSize=new Size(525,personalEnabled==null?286:380),FormBorderStyle=FormBorderStyle.FixedDialog,
            MinimizeBox=false,MaximizeBox=false,StartPosition=FormStartPosition.CenterParent,ShowInTaskbar=false,BackColor=bg,ForeColor=ink,Font=new Font("Segoe UI",10)})
        using(var layout=new TableLayoutPanel{Dock=DockStyle.Fill,Padding=new Padding(16),ColumnCount=1,RowCount=personalEnabled==null?6:8}) {
            form.Controls.Add(layout);layout.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,100));
            layout.RowStyles.Add(new RowStyle(SizeType.Absolute,32));layout.RowStyles.Add(new RowStyle(SizeType.Absolute,50));
            layout.RowStyles.Add(new RowStyle(SizeType.Absolute,38));layout.RowStyles.Add(new RowStyle(SizeType.Absolute,44));
            layout.RowStyles.Add(new RowStyle(SizeType.Absolute,38));
            if(personalEnabled!=null) {
                layout.RowStyles.Add(new RowStyle(SizeType.Absolute,44));
                layout.RowStyles.Add(new RowStyle(SizeType.Absolute,38));
            }
            layout.RowStyles.Add(new RowStyle(SizeType.Percent,100));
            layout.Controls.Add(new Label{Text=status+"  |  Version "+WindowsUpdateInstall.AppVersion(),AutoSize=true,Font=new Font("Segoe UI Semibold",13)},0,0);
            layout.Controls.Add(new Label{Text="Credentials are stored encrypted on this PC. Changes here affect only Discord profile activity, not release alerts.",Dock=DockStyle.Fill,ForeColor=muted},0,1);
            var actions=new FlowLayoutPanel{Dock=DockStyle.Fill,WrapContents=false};
            var check=new Button{Text="Check connection",Width=134,Height=29,Enabled=paired};
            var change=new Button{Text=paired?"Rotate gateway key":"Continue setup",Width=142,Height=29};
            var reset=new Button{Text="Reset pairing",Width=117,Height=29,Enabled=paired};
            var close=new Button{Text="Close",Width=70,Height=29,DialogResult=DialogResult.Cancel};
            actions.Controls.AddRange(new Control[]{check,change,reset,close});layout.Controls.Add(actions,0,2);
            form.CancelButton=close;
            var feedback=new Label{Text=paired?"A connection check does not change your saved setup.":"Pair a separate gateway key to finish setup.",Dock=DockStyle.Fill,AccessibleName="Connection check result",ForeColor=muted};
            layout.Controls.Add(feedback,0,3);
            var updateButton=new Button{Name="CheckUpdates",Text="Check for updates",Width=145,Height=29,Enabled=checkUpdates!=null};
            var updateStatus=new Label{Name="UpdateStatus",Text="Official EF Limited Presence Windows releases only.",Dock=DockStyle.Fill,AccessibleName="Windows update status",ForeColor=muted};
            layout.Controls.Add(updateButton,0,4);
            layout.Controls.Add(updateStatus,0,5);
            if(personalEnabled!=null) {
                var personalActions=new FlowLayoutPanel{Dock=DockStyle.Fill,WrapContents=false};
                var enablePersonal=new CheckBox{Name="PersonalActivityEnabled",Text="Personal Discord drop activity",AutoCheck=false,Checked=personalEnabled(),Width=260,Height=28};
                var personalButton=new Button{Name="CheckPersonalActivity",Text="Check now",Width=104,Height=29,Enabled=personalEnabled()&&checkPersonal!=null};
                var personalStatus=new Label{Name="PersonalActivityStatus",Text=personalEnabled()?(readPersonalStatus==null?"Ready to check.":readPersonalStatus()):"Off. Turn this on to show the activity on your Discord profile.",Dock=DockStyle.Fill,AccessibleName="Personal Discord activity check result",ForeColor=muted};
                personalActions.Controls.AddRange(new Control[]{enablePersonal,personalButton});
                layout.Controls.Add(personalActions,0,6);
                layout.Controls.Add(personalStatus,0,7);
                enablePersonal.Click+=(s,e)=>{
                    if(togglePersonal==null)return;
                    togglePersonal(form.Handle);
                    if(form.IsDisposed)return;
                    enablePersonal.Checked=personalEnabled();
                    personalButton.Enabled=personalEnabled()&&checkPersonal!=null;
                    personalStatus.Text=personalEnabled()?"Enabled. The app checks automatically, or use Check now.":"Off. Your custom status is unchanged.";
                };
                personalButton.Click+=(s,e)=>{
                    if(checkPersonal==null)return;
                    personalButton.Enabled=false;
                    enablePersonal.Enabled=false;
                    personalStatus.Text="Checking stock and Discord...";
                    checkPersonal(result=>{
                        if(form.IsDisposed)return;
                        personalStatus.Text=result;
                        personalButton.Enabled=personalEnabled();
                        enablePersonal.Enabled=true;
                    });
                };
            }
            updateButton.Click+=(s,e)=>{
                if(checkUpdates==null)return;
                updateButton.Enabled=false;updateStatus.Text="Checking GitHub Releases...";
                checkUpdates((message,apply)=>{
                    if(form.IsDisposed)return;
                    updateStatus.Text=message;updateButton.Enabled=true;
                    if(apply) {
                        if(!busy&&form.Enabled)form.DialogResult=DialogResult.OK;
                        else updateStatus.Text="Verified update ready. It installs automatically when you close Settings.";
                    }
                });
            };
            form.FormClosing+=(s,e)=>{if(busy)e.Cancel=true;};
            change.Click+=(s,e)=>{rotate=true;form.Close();};
            reset.Click+=(s,e)=>{
                var confirm=MessageBox.Show(form,
                    "Remove the gateway key from this PC and stop profile activity until setup is complete again? The Discord token stays encrypted, and Cloudflare is not changed.",
                    "Reset website pairing",MessageBoxButtons.OKCancel,MessageBoxIcon.Warning,MessageBoxDefaultButton.Button2);
                if(confirm!=DialogResult.OK)return;
                try {Save(pairedFile,ReadBotToken(pairedFile,legacyFile),Unpaired);resetDone=true;form.Close();}
                catch {feedback.Text="Could not reset this pairing. The saved setup was not changed.";}
            };
            check.Click+=async(s,e)=>{
                if(busy)return;
                busy=true;check.Enabled=change.Enabled=reset.Enabled=close.Enabled=false;
                feedback.Text="Checking the Watcher website and Discord...";
                try {
                    string[] fields=null;
                    RelayProcess.UseSecret(pairedFile,b=>fields=ReadFields(b),true);
                    int result=await Task.Run(()=>Validate(script,fields[0],fields[1]));
                    feedback.Text=result==0?"Website and Discord both verified. Nothing changed.":
                        result==3?"Website key rejected. Check the deployed Secret and Windows clock.":
                        result==2?"Discord did not accept the saved bot token.":"Could not reach one or both services.";
                } catch {feedback.Text="Saved pairing could not be checked. Open Rotate gateway key to repair it.";}
                finally {busy=false;check.Enabled=change.Enabled=reset.Enabled=close.Enabled=true;}
            };
            PresenceTheme.Apply(form);
            if(offlinePreview!=null) form.Shown+=(s,e)=>form.BeginInvoke((Action)(()=>offlinePreview(form)));
            form.ShowDialog(new Owner(parent));
        }
        return resetDone || (rotate && Open(parent,script,pairedFile,legacyFile,paired));
    }
    internal static bool Open(IntPtr parent, string script, string pairedFile, string legacyFile, bool rotating=false,Action<Form> offlinePreview=null) {
        var bg=PresenceTheme.Background;var ink=PresenceTheme.Text;var muted=PresenceTheme.Muted;
        bool hasLocalBot=File.Exists(pairedFile)||File.Exists(legacyFile);
        using(var form=new Form {
            Text=rotating?"Rotate EF Limited gateway key":"Set up EF Limited Presence", ClientSize=new Size(540,350), FormBorderStyle=FormBorderStyle.FixedDialog,
            MinimizeBox=false, MaximizeBox=false, StartPosition=FormStartPosition.CenterParent, ShowInTaskbar=false,
            BackColor=bg, ForeColor=ink, Font=new Font("Segoe UI",10)
        }) using(var root=new TableLayoutPanel {Dock=DockStyle.Fill, Padding=new Padding(16), ColumnCount=1, RowCount=8}) {
            form.Controls.Add(root);root.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,100));
            foreach(int h in new[]{23,27,29,66,27,39,40})root.RowStyles.Add(new RowStyle(SizeType.Absolute,h));
            root.RowStyles.Add(new RowStyle(SizeType.Percent,100));
            root.Controls.Add(new Label{Text="1. EF Limited Discord bot token",AutoSize=true},0,0);
            var bot=new TextBox{Dock=DockStyle.Fill,UseSystemPasswordChar=true,MaxLength=200,BackColor=Color.FromArgb(32,32,35),ForeColor=ink,AccessibleName="Discord bot token"};
            root.Controls.Add(bot,0,1);
            root.Controls.Add(new Label{Text=hasLocalBot?"Leave blank to keep your existing bot token.":"This token only goes to Discord, never to the Watcher website.",AutoSize=true,ForeColor=muted},0,2);
            root.Controls.Add(new Label{Text="2. Gateway token\nOpen Cloudflare / Workers & Pages / everfall-limited-watcher / Settings.\nAdd GATEWAY_TOKEN as a Secret, not a plain variable.",AutoSize=true,UseMnemonic=false},0,3);
            var key=new TextBox{Dock=DockStyle.Fill,UseSystemPasswordChar=true,MaxLength=64,BackColor=Color.FromArgb(32,32,35),ForeColor=ink,AccessibleName="Gateway token"};
            root.Controls.Add(key,0,4);
            var controls=new FlowLayoutPanel{Dock=DockStyle.Fill,WrapContents=false};
            var generate=new Button{Text="Generate Gateway token",Width=174,Height=29};
            var reveal=new CheckBox{Text="Show key",Width=100,Height=28};
            var copy=new Button{Text="Copy key",Width=95,Height=29};
            controls.Controls.AddRange(new Control[]{generate,reveal,copy});root.Controls.Add(controls,0,5);
            var feedback=new Label{Text="Apply the Cloudflare Secret before validating. Unsaved changes do not change this PC.",Dock=DockStyle.Fill,ForeColor=muted,AccessibleName="Pairing status"};
            root.Controls.Add(feedback,0,6);
            var actions=new FlowLayoutPanel{Dock=DockStyle.Fill,FlowDirection=FlowDirection.RightToLeft,WrapContents=false};
            var cancel=new Button{Text="Cancel",Width=83,Height=29,DialogResult=DialogResult.Cancel};
            var save=new Button{Text="Verify and save",Width=133,Height=29};
            actions.Controls.AddRange(new Control[]{cancel,save});root.Controls.Add(actions,0,7);
            form.AcceptButton=save;form.CancelButton=cancel;
            generate.Click+=(s,e)=>{key.Text=GenerateKey();feedback.Text="New key generated. Copy it to Cloudflare as a Secret and deploy the setting first.";};
            reveal.CheckedChanged+=(s,e)=>key.UseSystemPasswordChar=!reveal.Checked;
            copy.Click+=(s,e)=>{
                if(!Regex.IsMatch(key.Text,@"\A[0-9a-f]{64}\z"))return;
                try {Clipboard.SetText(key.Text);feedback.Text="Copied. Paste into Cloudflare as a Secret, then clear your clipboard.";}
                catch{feedback.Text="Clipboard unavailable. Use Show key and copy it manually.";}
            };
            bool busy=false;
            form.FormClosing+=(s,e)=>{if(busy)e.Cancel=true;};
            save.Click+=async(s,e)=>{
                if(busy)return;
                string websiteKey=key.Text.Trim();
                if(!Regex.IsMatch(websiteKey,@"\A[0-9a-f]{64}\z")) {feedback.Text="Enter a 64-character lowercase hex key, or generate one.";return;}
                string discordToken=bot.Text.Trim();
                if(discordToken.Length==0 && hasLocalBot) {
                    try {
                        discordToken=ReadBotToken(pairedFile,legacyFile);
                    } catch {feedback.Text="The saved bot token cannot be opened. Enter it again.";return;}
                }
                if(!Regex.IsMatch(discordToken,@"\A[A-Za-z0-9._-]{30,200}\z")) {feedback.Text="Enter the existing EF Limited bot token without a Bot prefix.";return;}
                busy=true;foreach(var c in new Control[]{bot,key,generate,reveal,copy,save,cancel})c.Enabled=false;
                feedback.Text="Verifying the website key and Discord bot…";
                try {
                    int result=await Task.Run(()=>Validate(script,discordToken,websiteKey));
                    if(result!=0) {
                        feedback.Text=result==3?"The website rejected the key. Check the deployed Secret and Windows clock.":
                            result==2?"Discord rejected the token or it belongs to a different bot.":
                            "Could not complete verification. Check Node.js, your connection and the website.";
                        return;
                    }
                    Save(pairedFile,discordToken,websiteKey);
                    bot.Clear();key.Clear();busy=false;form.DialogResult=DialogResult.OK;form.Close();
                } catch {feedback.Text="Could not save the encrypted pairing. The previous setup was preserved.";}
                finally {busy=false;if(!form.IsDisposed) {
                        foreach(var c in new Control[]{bot,key,generate,reveal,copy,save,cancel})c.Enabled=true;

                    }}
            };
            PresenceTheme.Apply(form);
            if(offlinePreview!=null) form.Shown+=(s,e)=>form.BeginInvoke((Action)(()=>offlinePreview(form)));
            return form.ShowDialog(new Owner(parent))==DialogResult.OK;
        }
    }
}
