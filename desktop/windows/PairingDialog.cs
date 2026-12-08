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
    internal static bool Open(IntPtr parent, string script, string pairedFile, string legacyFile) {
        var bg=Color.FromArgb(18,18,20);var ink=Color.FromArgb(240,240,243);var muted=Color.FromArgb(190,190,198);
        bool hasLocalBot=File.Exists(pairedFile)||File.Exists(legacyFile);
        using(var form=new Form {
            Text="Set up EF Limited Presence", ClientSize=new Size(540,330), FormBorderStyle=FormBorderStyle.FixedDialog,
            MinimizeBox=false, MaximizeBox=false, StartPosition=FormStartPosition.CenterParent, ShowInTaskbar=false,
            BackColor=bg, ForeColor=ink, Font=new Font("Segoe UI",10)
        }) using(var root=new TableLayoutPanel {Dock=DockStyle.Fill, Padding=new Padding(16), ColumnCount=1, RowCount=8}) {
            form.Controls.Add(root);root.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,100));
            foreach(int h in new[]{23,27,29,49,27,39,40})root.RowStyles.Add(new RowStyle(SizeType.Absolute,h));
            root.RowStyles.Add(new RowStyle(SizeType.Percent,100));
            root.Controls.Add(new Label{Text="EF Limited Discord bot token",AutoSize=true},0,0);
            var bot=new TextBox{Dock=DockStyle.Fill,UseSystemPasswordChar=true,MaxLength=200,AccessibleName="Discord bot token"};
            root.Controls.Add(bot,0,1);
            root.Controls.Add(new Label{Text=hasLocalBot?"Leave blank to keep your existing bot token.":"This token only goes to Discord, never to the Watcher website.",AutoSize=true,ForeColor=muted},0,2);
            root.Controls.Add(new Label{Text="Website gateway key\nIn Cloudflare → Workers & Pages → Everfall Limited Watcher → Settings,\nadd EF_PRESENCE_RELAY_KEY as a Secret. Never use a plain variable.",AutoSize=true},0,3);
            var key=new TextBox{Dock=DockStyle.Fill,UseSystemPasswordChar=true,MaxLength=64,AccessibleName="Website gateway key"};
            root.Controls.Add(key,0,4);
            var controls=new FlowLayoutPanel{Dock=DockStyle.Fill,WrapContents=false};
            var generate=new Button{Text="Generate gateway key",Width=145,Height=29};
            var reveal=new CheckBox{Text="Show key",Width=100,Height=28};
            var copy=new Button{Text="Copy key",Width=95,Height=29};
            controls.Controls.AddRange(new Control[]{generate,reveal,copy});root.Controls.Add(controls,0,5);
            var feedback=new Label{Text="Apply the Cloudflare Secret before validating. Unsaved changes do not change this PC.",Dock=DockStyle.Fill,ForeColor=muted,AccessibleName="Pairing status"};
            root.Controls.Add(feedback,0,6);
            var actions=new FlowLayoutPanel{Dock=DockStyle.Fill,FlowDirection=FlowDirection.RightToLeft,WrapContents=false};
            var cancel=new Button{Text="Cancel",Width=83,Height=29,DialogResult=DialogResult.Cancel};
            var save=new Button{Text="Verify and save",Width=133,Height=29};
            var reset=new Button{Text="Reset pairing",Width=118,Height=29,Enabled=File.Exists(pairedFile)};
            actions.Controls.AddRange(new Control[]{cancel,save,reset});root.Controls.Add(actions,0,7);
            form.AcceptButton=save;form.CancelButton=cancel;
            generate.Click+=(s,e)=>{key.Text=GenerateKey();feedback.Text="New key generated. Copy it to Cloudflare as a Secret and deploy the setting first.";};
            reveal.CheckedChanged+=(s,e)=>key.UseSystemPasswordChar=!reveal.Checked;
            copy.Click+=(s,e)=>{
                if(!Regex.IsMatch(key.Text,@"\A[0-9a-f]{64}\z"))return;
                try {Clipboard.SetText(key.Text);feedback.Text="Copied. Paste into Cloudflare as a Secret, then clear your clipboard.";}
                catch{feedback.Text="Clipboard unavailable. Use Show key and copy it manually.";}
            };
            bool busy=false;
            reset.Click+=(s,e)=>{
                if(busy || !File.Exists(pairedFile))return;
                var confirm=MessageBox.Show(form,
                    "This removes the website key from this PC and stops the profile relay until you pair again. The Discord bot token stays encrypted. It does not revoke the Cloudflare Secret.",
                    "Reset website pairing",MessageBoxButtons.OKCancel,MessageBoxIcon.Warning,MessageBoxDefaultButton.Button2);
                if(confirm!=DialogResult.OK)return;
                try {
                    Save(pairedFile,ReadBotToken(pairedFile,legacyFile),Unpaired);
                    bot.Clear();key.Clear();form.DialogResult=DialogResult.OK;form.Close();
                } catch {feedback.Text="Could not reset this pairing. The saved setup was not changed.";}
            };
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
                busy=true;foreach(var c in new Control[]{bot,key,generate,reveal,copy,save,cancel,reset})c.Enabled=false;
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
                        reset.Enabled=File.Exists(pairedFile);
                    }}
            };
            return form.ShowDialog(new Owner(parent))==DialogResult.OK;
        }
    }
}
