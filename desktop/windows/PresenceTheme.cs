using System;
using System.Drawing;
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
        var maker=new Label{Text="EF",BackColor=Color.FromArgb(158,222,157),ForeColor=Background,
            TextAlign=ContentAlignment.MiddleCenter,Location=new Point(14,10),Size=new Size(25,20)};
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
                var combo=child as ComboBox;if(combo!=null)combo.FlatStyle=FlatStyle.Flat;
                var box=child as TextBox;if(box!=null)box.BorderStyle=BorderStyle.FixedSingle;
            }
            if(!(child is NumericUpDown))StyleChildren(child);
        }
    }
}
