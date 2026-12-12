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
    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr hwnd,int attribute,ref int value,int length);
    internal static void Apply(Form form) {
        form.BackColor=Background;form.ForeColor=Text;
        StyleChildren(form);
        form.HandleCreated+=(s,e)=>{
            int dark=1;
            try{DwmSetWindowAttribute(form.Handle,20,ref dark,4);}catch(DllNotFoundException){}catch(EntryPointNotFoundException){}
        };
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
            }
            if(!(child is NumericUpDown))StyleChildren(child);
        }
    }
}
