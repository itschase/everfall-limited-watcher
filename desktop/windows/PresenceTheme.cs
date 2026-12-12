using System;
using System.Drawing;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Windows.Forms;

internal static class PresenceTheme {
    internal static readonly Color Background=Color.FromArgb(9,9,11);
    internal static readonly Color Surface=Color.FromArgb(24,24,27);
    internal static readonly Color Border=Color.FromArgb(39,39,42);
    internal static readonly Color Text=Color.FromArgb(250,250,250);
    internal static readonly Color Muted=Color.FromArgb(161,161,170);
    static readonly Color Field=Color.FromArgb(31,31,37);

    [DllImport("user32.dll")] static extern bool ReleaseCapture();
    [DllImport("uxtheme.dll",CharSet=CharSet.Unicode)] static extern int SetWindowTheme(IntPtr window,string app,string id);
    [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr hwnd,int message,IntPtr wParam,IntPtr lParam);
    internal static void Apply(Form form) {
        form.SuspendLayout();
        var size=form.ClientSize;
        form.FormBorderStyle=FormBorderStyle.None;
        form.KeyPreview=true;
        form.KeyDown+=(s,e)=>{if(e.Alt&&e.KeyCode==Keys.F4){e.SuppressKeyPress=true;form.Close();}};
        form.Padding=new Padding(1);
        form.BackColor=Border;form.ForeColor=Text;
        const int barHeight=40;
        var body=new Panel{Location=new Point(1,barHeight+1),Size=size,BackColor=Background,TabIndex=0,
            Anchor=AnchorStyles.Top|AnchorStyles.Bottom|AnchorStyles.Left|AnchorStyles.Right};
        var content=new Control[form.Controls.Count];
        form.Controls.CopyTo(content,0);
        foreach(var child in content)body.Controls.Add(child);
        var bar=new Panel{Name="EFTitleBar",Location=new Point(1,1),Size=new Size(size.Width,barHeight),BackColor=Color.FromArgb(17,19,21),
            Anchor=AnchorStyles.Top|AnchorStyles.Left|AnchorStyles.Right,TabIndex=1};
        var maker=new PictureBox{Name="EFAppIcon",Location=new Point(14,10),Size=new Size(20,20),SizeMode=PictureBoxSizeMode.Zoom,TabStop=false};
        try {
            using(var brand=Icon.ExtractAssociatedIcon(Assembly.GetExecutingAssembly().Location)) if(brand!=null)maker.Image=brand.ToBitmap();
            if(maker.Image!=null)form.Disposed+=(s,e)=>maker.Image.Dispose();
        } catch {}
        var title=new Label{Text=form.Text,Location=new Point(49,10),Size=new Size(Math.Max(80,size.Width-112),24),ForeColor=Text};
        var chromeClose=new Button{Name="EFCloseWindow",Text="\u00d7",AccessibleName="Close window",CausesValidation=false,
            Anchor=AnchorStyles.Top|AnchorStyles.Right,Location=new Point(size.Width-45,5),Size=new Size(39,30)};
        chromeClose.Click+=(s,e)=>form.Close();
        MouseEventHandler drag=(s,e)=>{
            if(e.Button!=MouseButtons.Left)return;
            ReleaseCapture();SendMessage(form.Handle,0x00A1,new IntPtr(2),IntPtr.Zero);
        };
        bar.MouseDown+=drag;maker.MouseDown+=drag;title.MouseDown+=drag;
        bar.Controls.AddRange(new Control[]{maker,title,chromeClose});
        form.ClientSize=new Size(size.Width+2,size.Height+barHeight+2);
        form.Controls.Add(body);form.Controls.Add(bar);
        StyleChildren(form);
        chromeClose.FlatAppearance.BorderSize=0;
        chromeClose.BackColor=bar.BackColor;
        chromeClose.FlatAppearance.MouseOverBackColor=Color.FromArgb(82,35,39);
        form.ResumeLayout(true);
    }
    sealed class Owner : IWin32Window { public IntPtr Handle { get; private set; } internal Owner(IntPtr handle){Handle=handle;} }
    internal static bool Confirm(IntPtr owner,string title,string message,string action,Action<Form> preview=null) {
        using(var form=new Form{Text=title,ClientSize=new Size(440,174),StartPosition=FormStartPosition.CenterParent,ShowInTaskbar=false,Font=new Font("Segoe UI",10)}) {
            var heading=new Label{Text=title,Location=new Point(20,17),Size=new Size(400,24),Font=new Font("Segoe UI Semibold",13)};
            var info=new Label{Text=message,Location=new Point(20,51),Size=new Size(400,67),ForeColor=Muted};
            var cancel=new Button{Name="CancelConfirmation",Text="Cancel",Location=new Point(214,124),Size=new Size(86,32),DialogResult=DialogResult.Cancel};
            var accept=new Button{Name="AcceptConfirmation",Text=action,Location=new Point(310,124),Size=new Size(110,32),DialogResult=DialogResult.OK};
            form.Controls.AddRange(new Control[]{heading,info,cancel,accept});form.CancelButton=cancel;
            form.ActiveControl=cancel;Apply(form);
            accept.BackColor=Color.FromArgb(38,64,44);accept.FlatAppearance.BorderColor=Color.FromArgb(75,116,78);
            if(preview!=null)form.Shown+=(s,e)=>form.BeginInvoke((Action)(()=>preview(form)));
            return form.ShowDialog(new Owner(owner))==DialogResult.OK;
        }
    }
    static void StyleChildren(Control parent) {
        foreach(Control child in parent.Controls) {
            var button=child as Button;
            if(button!=null) {
                button.FlatStyle=FlatStyle.Flat;
                button.FlatAppearance.BorderColor=Border;
                button.FlatAppearance.MouseDownBackColor=Border;
                button.FlatAppearance.MouseOverBackColor=Field;
                button.UseVisualStyleBackColor=false;
                button.BackColor=Surface;button.ForeColor=Text;
            } else if(child is TextBox||child is ComboBox||child is NumericUpDown) {
                child.BackColor=Field;child.ForeColor=Text;
                var combo=child as ComboBox;if(combo!=null){
                    combo.FlatStyle=FlatStyle.Flat;
                    EventHandler theme=(s,e)=>{try {SetWindowTheme(combo.Handle,"DarkMode_CFD",null);}catch{}};
                    combo.HandleCreated+=theme;if(combo.IsHandleCreated)theme(combo,EventArgs.Empty);
                    if(combo.DropDownStyle==ComboBoxStyle.DropDownList){
                        combo.DrawMode=DrawMode.OwnerDrawFixed;combo.ItemHeight=Math.Max(22,combo.Font.Height+6);combo.IntegralHeight=false;
                        combo.DrawItem+=(s,e)=>{
                            bool highlighted=(e.State&DrawItemState.Selected)!=0&&(e.State&DrawItemState.ComboBoxEdit)==0;
                            using(var background=new SolidBrush(highlighted?Color.FromArgb(37,62,46):Field))e.Graphics.FillRectangle(background,e.Bounds);
                            if(e.Index>=0&&e.Index<combo.Items.Count){
                                var r=Rectangle.Inflate(e.Bounds,-7,0);
                                TextRenderer.DrawText(e.Graphics,combo.GetItemText(combo.Items[e.Index]),e.Font,r,combo.Enabled?Text:Muted,
                                    TextFormatFlags.VerticalCenter|TextFormatFlags.EndEllipsis|TextFormatFlags.NoPrefix);
                            }
                            if((e.State&DrawItemState.Focus)!=0)e.DrawFocusRectangle();
                        };
                    }
                }
                var box=child as TextBox;if(box!=null)box.BorderStyle=BorderStyle.FixedSingle;
            }
            if(!(child is NumericUpDown))StyleChildren(child);
        }
    }
}
