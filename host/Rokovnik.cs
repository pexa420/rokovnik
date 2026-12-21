// Rokovnik.exe: a WebView2 window around app/. Started with /tiho it is only the card on the desktop and the reminders,
// without a browser inside, so it is small enough to run all day.
using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Text;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Security;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Win32;
using Windows.Data.Xml.Dom;
using Windows.UI.Notifications;
using Timer = System.Windows.Forms.Timer;

static class Program
{
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int RegisterWindowMessage(string name);
    [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, int m, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] static extern bool AllowSetForegroundWindow(int process);

    public static readonly int ShowYourself = RegisterWindowMessage("Rokovnik.otvori");

    // Arguments, all optional: /tiho, rokovnik:<id> (what a clicked reminder opens), another data folder.
    [STAThread]
    static void Main(string[] args)
    {
        var rest = args.ToList();
        bool quiet = rest.Remove("/tiho");
        string link = rest.FirstOrDefault(a => a.StartsWith("rokovnik:"));
        rest.Remove(link);
        var place = new Place(rest.FirstOrDefault());
        if (link != null) File.WriteAllText(place.Wanted, Regex.Replace(link.Substring(9), "[^a-z0-9-]", ""));

        bool first;
        // Two windows over the same folder would overwrite each other.
        using (new Mutex(true, @"Local\Rokovnik" + (quiet ? "Tiho" : "") + place.Root.ToLowerInvariant().GetHashCode(), out first))
        {
            if (!first)
            {
                AllowSetForegroundWindow(-1);
                if (!quiet) PostMessage((IntPtr)0xffff, ShowYourself, IntPtr.Zero, IntPtr.Zero);
                return;
            }
            Application.EnableVisualStyles();
            if (quiet) Application.Run(new Agent(place));
            else Application.Run(new Window(place));
        }
    }
}

// Where things are kept: the obligations in Documents\Rokovnik, what belongs to this computer in AppData.
class Place
{
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern bool MoveFileEx(string from, string to, int flags);

    public readonly string Root, State;
    public readonly bool Custom;

    public Place(string root)
    {
        Custom = root != null;
        Root = Path.GetFullPath(root ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), "Rokovnik"));
        // A custom data folder keeps its own browser profile and settings, so it never touches the everyday ones.
        State = Custom ? Path.Combine(Root, ".stanje") : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Rokovnik");
        Directory.CreateDirectory(Root);
        Directory.CreateDirectory(State);
    }

    public string Data { get { return Path.Combine(Root, "rokovnik.json"); } }
    public string Settings { get { return Path.Combine(State, "podesavanja.json"); } }
    public string Look { get { return Path.Combine(State, "izgled.txt"); } }
    public string Wanted { get { return Path.Combine(State, "otvori.txt"); } }

    public void Start(string args)
    {
        Process.Start(new ProcessStartInfo(Application.ExecutablePath, args + (Custom ? " \"" + Root + "\"" : "")) { UseShellExecute = false });
    }

    // OneDrive or antivirus may hold a file for a moment.
    public static string Read(string path)
    {
        for (int tries = 0; ; tries++)
        {
            try
            {
                using (var f = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
                using (var r = new StreamReader(f, Encoding.UTF8))
                    return r.ReadToEnd();
            }
            catch (FileNotFoundException) { throw; }
            catch (IOException)
            {
                if (tries == 20) throw;
                Thread.Sleep(50);
            }
        }
    }

    // Write aside, then swap in one step: a crash mid-write can never leave half a file.
    public static void Save(string path, string text)
    {
        string tmp = path + ".tmp";
        File.WriteAllText(tmp, text);
        for (int tries = 0; !MoveFileEx(tmp, path, 1 | 8); tries++)
        {
            if (tries == 20) throw new IOException(new System.ComponentModel.Win32Exception().Message);
            Thread.Sleep(50);
        }
    }
}

// What the user turned on. Nothing runs in the background until then.
class Settings
{
    public bool Remind, Widget;
    public int[] Days = { 7, 3, 1 };

    public static Settings Load(Place place)
    {
        var s = new Settings();
        if (!File.Exists(place.Settings)) return s;
        var d = new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(Place.Read(place.Settings));
        object v;
        if (d.TryGetValue("remind", out v)) s.Remind = (bool)v;
        if (d.TryGetValue("widget", out v)) s.Widget = (bool)v;
        if (d.TryGetValue("days", out v)) s.Days = ((ArrayList)v).Cast<int>().ToArray();
        return s;
    }

    // Starts with Windows only while there is something to show, and from where the program is now.
    public static void Apply(Place place)
    {
        var s = Load(place);
        bool on = s.Remind || s.Widget;
        if (!place.Custom)
            using (var k = Registry.CurrentUser.CreateSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run"))
            {
                if (on) k.SetValue("Rokovnik", "\"" + Application.ExecutablePath + "\" /tiho");
                else k.DeleteValue("Rokovnik", false);
            }
        if (on) place.Start("/tiho");
    }
}

/* ---------- the window ---------- */

class Window : Form
{
    const string Origin = "https://rokovnik.example/";

    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr h, int attr, ref int value, int size);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int cmd);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);

    readonly Place place;
    readonly WebView2 web = new WebView2 { Dock = DockStyle.Fill };
    readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
    bool done;
    TaskCompletionSource<bool> closing;

    string BoundsFile { get { return Path.Combine(place.State, "prozor.txt"); } }

    public Window(Place place)
    {
        this.place = place;
        Text = "Rokovnik";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        MinimumSize = new Size(900, 600);
        StartPosition = FormStartPosition.CenterScreen;
        Controls.Add(web);
        Where();
        if (File.Exists(place.Look)) { string s = File.ReadAllText(place.Look); Look(s[0] == '1', s.Substring(1)); }
        Load += (s, e) => Start();
    }

    // The window opens where it was closed, unless that screen is gone.
    void Where()
    {
        var area = Screen.PrimaryScreen.WorkingArea;
        Size = new Size(area.Width * 88 / 100, area.Height * 92 / 100);
        if (!File.Exists(BoundsFile)) return;
        var v = Regex.Matches(File.ReadAllText(BoundsFile), "-?\\d+").Cast<Match>().Select(m => int.Parse(m.Value)).ToArray();
        if (v.Length < 5) return;
        var r = new Rectangle(v[0], v[1], v[2], v[3]);
        if (!Screen.AllScreens.Any(s => s.WorkingArea.IntersectsWith(r))) return;
        StartPosition = FormStartPosition.Manual;
        Bounds = r;
        if (v[4] == 1) WindowState = FormWindowState.Maximized;
    }

    async void Start()
    {
        try
        {
            // The app's own files change on update, so they must never come from a stale cache.
            var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(place.State, "WebView2"),
                new CoreWebView2EnvironmentOptions("--disable-http-cache", "sr-Latn-RS"));
            await web.EnsureCoreWebView2Async(env);
        }
        catch (Exception x)
        {
            MessageBox.Show("Rokovnik ne može da se pokrene:\n" + x.Message, "Rokovnik");
            done = true;
            Close();
            return;
        }
        var core = web.CoreWebView2;
        var set = core.Settings;
        set.AreDefaultContextMenusEnabled = false;
        set.AreBrowserAcceleratorKeysEnabled = false;
        set.AreDevToolsEnabled = false;
        set.IsZoomControlEnabled = false;
        set.IsPinchZoomEnabled = false;
        set.IsStatusBarEnabled = false;
        set.IsSwipeNavigationEnabled = false;
        set.IsGeneralAutofillEnabled = false;
        core.SetVirtualHostNameToFolderMapping("rokovnik.example",
            Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "app"), CoreWebView2HostResourceAccessKind.DenyCors);
        core.NavigationStarting += (s, e) => e.Cancel = !e.Uri.StartsWith(Origin);
        core.NewWindowRequested += (s, e) => e.Handled = true;
        core.PermissionRequested += (s, e) => e.State = e.PermissionKind == CoreWebView2PermissionKind.ClipboardRead
            ? CoreWebView2PermissionState.Allow : CoreWebView2PermissionState.Deny;
        core.ProcessFailed += (s, e) =>
        {
            if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited) core.Reload();
        };
        core.WebMessageReceived += OnMessage;
        core.Navigate(Origin + "index.html");
        web.Focus();
        try { Settings.Apply(place); } catch { /* the planner itself works without the card */ }
    }

    void OnMessage(object sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        if (!e.Source.StartsWith(Origin)) return;
        var msg = json.Deserialize<Dictionary<string, object>>(e.WebMessageAsJson);
        object result = null;
        string error = null;
        try { result = Call((string)msg["m"], (ArrayList)msg["a"]); }
        catch (Exception x) { error = x.Message; }
        if (!IsDisposed) web.CoreWebView2.PostWebMessageAsJson(json.Serialize(new { id = msg["id"], r = result, e = error }));
    }

    object Call(string method, ArrayList a)
    {
        switch (method)
        {
            case "read":
                return File.Exists(At(a[0])) ? Place.Read(At(a[0])) : null;
            case "write":
                Place.Save(At(a[0]), (string)a[1]);
                return null;
            case "copy":
                File.Copy(At(a[0]), At(a[1]), true);
                return null;
            case "settings":
                return File.Exists(place.Settings) ? Place.Read(place.Settings) : null;
            case "set":
                Place.Save(place.Settings, (string)a[0]);
                Settings.Apply(place);
                return null;
            case "look":
                Look((bool)a[0], (string)a[1]);
                File.WriteAllText(place.Look, ((bool)a[0] ? "1" : "0") + (string)a[1]);
                return null;
            case "wanted":
                return Wanted();
            case "close":
                closing.TrySetResult((bool)a[0]);
                return null;
        }
        throw new ArgumentException(method);
    }

    // Every path that comes from the page stays inside the data folder.
    string At(object relative)
    {
        string p = Path.GetFullPath(Path.Combine(place.Root, (string)relative));
        if (!p.StartsWith(place.Root + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
            throw new UnauthorizedAccessException((string)relative);
        return p;
    }

    string Wanted()
    {
        if (!File.Exists(place.Wanted)) return null;
        string id = File.ReadAllText(place.Wanted);
        File.Delete(place.Wanted);
        return id;
    }

    protected override void WndProc(ref Message m)
    {
        base.WndProc(ref m);
        if (m.Msg != Program.ShowYourself) return;
        if (WindowState == FormWindowState.Minimized) ShowWindow(Handle, 9);
        SetForegroundWindow(Handle);
        string id = Wanted();
        if (!string.IsNullOrEmpty(id) && web.CoreWebView2 != null) web.CoreWebView2.PostWebMessageAsJson(json.Serialize(new { open = id }));
    }

    void Look(bool dark, string hex)
    {
        Color c = ColorTranslator.FromHtml(hex);
        BackColor = c;
        web.DefaultBackgroundColor = c;
        int on = dark ? 1 : 0, rgb = c.R | c.G << 8 | c.B << 16;
        DwmSetWindowAttribute(Handle, 20, ref on, 4);
        DwmSetWindowAttribute(Handle, 35, ref rgb, 4);
    }

    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        base.OnFormClosing(e);
        var r = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
        File.WriteAllText(BoundsFile, string.Join(" ", r.X, r.Y, r.Width, r.Height, WindowState == FormWindowState.Maximized ? 1 : 0));
        // Cancelling during shutdown would block Windows itself; autosave is at most a third of a second behind.
        if (done || web.CoreWebView2 == null || e.CloseReason == CloseReason.WindowsShutDown) return;
        e.Cancel = true;
        if (closing == null) SaveAndClose();
    }

    async void SaveAndClose()
    {
        closing = new TaskCompletionSource<bool>();
        web.CoreWebView2.PostWebMessageAsJson("{\"close\":true}");
        bool saved = await Task.WhenAny(closing.Task, Task.Delay(5000)) == closing.Task && closing.Task.Result;
        done = saved || MessageBox.Show(this, "Poslednje izmene nisu sačuvane. Zatvoriti ipak?", "Rokovnik",
            MessageBoxButtons.YesNo, MessageBoxIcon.Warning) == DialogResult.Yes;
        closing = null;
        if (done) Close();
    }
}

/* ---------- obligations, as the card and the reminders see them ---------- */

class Item
{
    public string Id, Type, Name, Time, Room;
    public DateTime Date, Set;
    public int Known, Topics;

    // The same kinds and colors as TYPES in app/js/parse.js.
    static readonly Dictionary<string, string[]> Types = new Dictionary<string, string[]> {
        { "ispit", new[] { "Ispit", "#c2412d" } }, { "kolokvijum", new[] { "Kolokvijum", "#2f62b5" } }, { "test", new[] { "Test", "#2e8558" } },
        { "usmeni", new[] { "Usmeni", "#b3478a" } }, { "domaci", new[] { "Domaći", "#b9791a" } }, { "projekat", new[] { "Projekat", "#7550b3" } },
        { "vezbe", new[] { "Vežbe", "#1f8494" } }, { "prijava", new[] { "Prijava", "#8b5e3c" } }, { "ostalo", new[] { "Ostalo", "#5f6670" } } };
    static readonly string[] Months = { "januar", "februar", "mart", "april", "maj", "jun", "jul", "avgust", "septembar", "oktobar", "novembar", "decembar" };
    static readonly string[] DayNames = { "nedelja", "ponedeljak", "utorak", "sreda", "četvrtak", "petak", "subota" };

    public string Label { get { return Types[Type][0]; } }
    public Color Color { get { return ColorTranslator.FromHtml(Types[Type][1]); } }
    public string Title { get { return Name == "" ? Label : Name; } }
    public int Left { get { return (Date - DateTime.Today).Days; } }
    public string When { get { return Left == 0 ? "danas" : Left == 1 ? "sutra" : "za " + Left + " " + Dan(Left); } }
    public string ShortDay { get { return DayNames[(int)Date.DayOfWeek].Substring(0, 3) + " " + Date.Day + ". " + Months[Date.Month - 1].Substring(0, 3) + At; } }
    public string LongDay { get { return DayNames[(int)Date.DayOfWeek] + ", " + Date.Day + ". " + Months[Date.Month - 1] + At + (Room == "" ? "" : ", " + Room); } }
    string At { get { return Time == "" ? "" : " u " + Time; } }
    public static string Dan(int n) { return n % 10 == 1 && n % 100 != 11 ? "dan" : "dana"; }

    static string Str(Dictionary<string, object> d, string k) { object v; return d.TryGetValue(k, out v) ? v as string ?? "" : ""; }
    static bool Day(Dictionary<string, object> d, string k, out DateTime t) { return DateTime.TryParseExact(Str(d, k), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out t); }
    static IEnumerable<Dictionary<string, object>> Open(Dictionary<string, object> data, string list)
    {
        object v, done;
        if (!data.TryGetValue(list, out v)) return new Dictionary<string, object>[0];
        return ((ArrayList)v).Cast<Dictionary<string, object>>().Where(d => !(d.TryGetValue("done", out done) && true.Equals(done)));
    }

    // Everything from today on that is not done, the nearest first.
    public static List<Item> Ahead(Place place)
    {
        var list = new List<Item>();
        if (!File.Exists(place.Data)) return list;
        var data = new JavaScriptSerializer { MaxJsonLength = int.MaxValue }.Deserialize<Dictionary<string, object>>(Place.Read(place.Data));
        DateTime date, set;
        foreach (var d in Open(data, "events"))
        {
            if (!Day(d, "date", out date)) continue;
            Day(d, "set", out set);
            object topics;
            var t = d.TryGetValue("topics", out topics) && topics is ArrayList ? ((ArrayList)topics).Cast<Dictionary<string, object>>().ToList() : new List<Dictionary<string, object>>();
            list.Add(new Item { Id = Str(d, "id"), Date = date, Set = set, Type = Types.ContainsKey(Str(d, "type")) ? Str(d, "type") : "ostalo", Name = Str(d, "name"),
                Time = Str(d, "time"), Room = Str(d, "place"), Topics = t.Count, Known = t.Count(x => true.Equals(x["d"])) });
        }
        foreach (var d in Open(data, "periods"))
        {
            if (!Day(d, "reg", out date)) continue;
            Day(d, "set", out set);
            list.Add(new Item { Id = "rok-" + Str(d, "id"), Date = date, Set = set, Type = "prijava", Name = Str(d, "name"), Time = "", Room = "" });
        }
        return list.Where(i => i.Left >= 0).OrderBy(i => i.Date).ThenBy(i => i.Time == "" ? "24" : i.Time).ToList();
    }
}

/* ---------- in the background: the card and the reminders ---------- */

class Agent : ApplicationContext
{
    const int Morning = 9; // reminders wait for this hour

    readonly Place place;
    readonly Timer timer = new Timer { Interval = 2000 };
    readonly DateTime started = DateTime.Now;
    List<Item> ahead = new List<Item>();
    Settings settings = new Settings();
    string stamp;
    Card card;

    public Agent(Place place)
    {
        this.place = place;
        if (!place.Custom) Register();
        timer.Tick += (s, e) => Tick();
        timer.Start();
        Tick();
    }

    // Toasts need a registered sender, and a click on one comes back as a rokovnik: link.
    static void Register()
    {
        string exe = Application.ExecutablePath;
        Action<string, string, string> set = (key, name, value) => { using (var k = Registry.CurrentUser.CreateSubKey(@"Software\Classes\" + key)) k.SetValue(name, value); };
        set(@"AppUserModelId\Rokovnik", "DisplayName", "Rokovnik");
        set(@"AppUserModelId\Rokovnik", "IconUri", Path.Combine(Path.GetDirectoryName(exe), @"app\ikona.png"));
        set("rokovnik", "", "URL:Rokovnik");
        set("rokovnik", "URL Protocol", "");
        set(@"rokovnik\shell\open\command", "", "\"" + exe + "\" \"%1\"");
    }

    static string Changed(string path) { return File.GetLastWriteTimeUtc(path).Ticks + " "; }

    void Tick()
    {
        try
        {
            bool morning = DateTime.Now.Hour >= Morning && (DateTime.Now - started).TotalSeconds > 15;
            string now = Changed(place.Data) + Changed(place.Settings) + Changed(place.Look) + DateTime.Today + morning;
            if (now == stamp) return;
            settings = Settings.Load(place);
            if (!settings.Remind && !settings.Widget) { ExitThread(); return; }
            ahead = Item.Ahead(place);
            Show();
            if (settings.Remind && morning) Remind();
            stamp = now;
        }
        catch (Exception) { /* a file in the middle of being written or synced; the next tick tries again */ }
    }

    void Show()
    {
        if (!settings.Widget)
        {
            var old = card;
            card = null;
            if (old != null) old.Close();
            return;
        }
        if (card == null)
        {
            card = new Card(place);
            card.FormClosed += (s, e) => { if (s == card) ExitThread(); }; // closed from outside, as an update does
        }
        card.Fill(ahead);
        if (!card.Visible) card.Show();
    }

    // Each obligation is announced once for every chosen number of days, late if the computer was off.
    void Remind()
    {
        string file = Path.Combine(place.State, "podseceno.txt");
        var told = new HashSet<string>(File.Exists(file) ? File.ReadAllLines(file) : new string[0]);
        int before = told.Count;
        try
        {
            foreach (var i in ahead)
            {
                bool due = false;
                foreach (int n in settings.Days)
                    if (i.Left <= n && told.Add(i.Date.ToString("yyyy-MM-dd") + " " + n + " " + i.Id) && i.Date.AddDays(-n) > i.Set) due = true;
                if (due) Toast(i);
            }
        }
        finally // also when Windows refuses a toast, or the ones before it would come again and again
        {
            if (told.Count != before) File.WriteAllLines(file, told.Where(t => string.CompareOrdinal(t, DateTime.Today.ToString("yyyy-MM-dd")) >= 0));
        }
    }

    static void Toast(Item i)
    {
        var lines = new List<string> { i.Name == "" || i.Type == "ostalo" ? i.Title + " " + i.When : i.Name + ": " + i.Label.ToLower() + " " + i.When, char.ToUpper(i.LongDay[0]) + i.LongDay.Substring(1) };
        if (i.Topics > 0) lines.Add("Gradivo: pređeno " + i.Known + " od " + i.Topics);
        var x = new XmlDocument();
        x.LoadXml("<toast launch=\"rokovnik:" + SecurityElement.Escape(i.Id) + "\" activationType=\"protocol\" duration=\"long\"><visual><binding template=\"ToastGeneric\">"
            + string.Concat(lines.Select(l => "<text>" + SecurityElement.Escape(l) + "</text>")) + "</binding></visual></toast>");
        ToastNotificationManager.CreateToastNotifier("Rokovnik").Show(new ToastNotification(x));
    }
}

// The next three obligations, lying on the desktop under all other windows.
class Card : Form
{
    delegate void WinEvent(IntPtr hook, uint ev, IntPtr h, int obj, int child, uint thread, uint time);
    [DllImport("user32.dll")] static extern IntPtr SetWinEventHook(uint min, uint max, IntPtr module, WinEvent f, uint process, uint thread, uint flags);
    [DllImport("user32.dll")] static extern bool UnhookWinEvent(IntPtr hook);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] static extern bool AllowSetForegroundWindow(int process);
    [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, int how);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int max);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int hh, int flags);
    [DllImport("user32.dll")] static extern int GetDpiForWindow(IntPtr h);
    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr h, int attr, ref int value, int size);

    const int Wide = 304;
    static readonly IntPtr Lowest = (IntPtr)1, Highest = (IntPtr)(-1), NotHighest = (IntPtr)(-2);

    readonly Place place;
    readonly WinEvent onForeground; // kept, or it would be collected while Windows still calls it
    readonly IntPtr hook;
    readonly Timer settle = new Timer { Interval = 200 };
    List<Item> items = new List<Item>();
    readonly List<KeyValuePair<RectangleF, string>> spots = new List<KeyValuePair<RectangleF, string>>();
    bool dark, dragged;
    Point grip;
    int hover = -1;

    string SpotFile { get { return Path.Combine(place.State, "kartica.txt"); } }
    float S { get { return GetDpiForWindow(Handle) / 96f; } }

    public Card(Place place)
    {
        this.place = place;
        Text = "Rokovnik kartica";
        FormBorderStyle = FormBorderStyle.None;
        ShowInTaskbar = false;
        StartPosition = FormStartPosition.Manual;
        DoubleBuffered = true;
        ResizeRedraw = true;
        AutoScaleMode = AutoScaleMode.None;

        var menu = new ContextMenuStrip();
        menu.Items.Add("Otvori Rokovnik", null, (s, e) => OpenPlanner(""));
        menu.Items.Add("Skloni karticu", null, (s, e) => Hide(place));
        ContextMenuStrip = menu;
        menu.Opening += (s, e) => SetForegroundWindow(Handle); // otherwise a click elsewhere would not close it

        onForeground = (a, b, c, d, e, f, g) => { settle.Stop(); settle.Start(); };
        settle.Tick += (s, e) => { settle.Stop(); Level(); };
        hook = SetWinEventHook(3, 3, IntPtr.Zero, onForeground, 0, 0, 0);
    }

    protected override bool ShowWithoutActivation { get { return true; } }
    protected override CreateParams CreateParams
    {
        get { var p = base.CreateParams; p.ExStyle |= 0x80 | 0x08000000; return p; } // a tool window that never takes the focus
    }

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        int round = 2;
        DwmSetWindowAttribute(Handle, 33, ref round, 4);
    }

    protected override void OnShown(EventArgs e)
    {
        base.OnShown(e);
        SetWindowPos(Handle, Lowest, 0, 0, 0, 0, 0x13);
    }

    protected override void OnFormClosed(FormClosedEventArgs e)
    {
        UnhookWinEvent(hook);
        settle.Dispose();
        base.OnFormClosed(e);
    }

    public void Fill(List<Item> ahead)
    {
        items = ahead.Take(3).ToList();
        dark = File.Exists(place.Look) && File.ReadAllText(place.Look)[0] == '1';
        Arrange();
        Invalidate();
    }

    // Size for what is shown; position as the user left it, or the top right corner.
    void Arrange()
    {
        float s = S;
        Size = new Size((int)(Wide * s), (int)((items.Count == 0 ? 78 : 16 + 92 + 14 + Math.Max(0, items.Count - 1) * 52) * s));
        var area = Screen.PrimaryScreen.WorkingArea;
        var at = new Point(area.Right - Width - (int)(24 * s), area.Top + (int)(24 * s));
        if (File.Exists(SpotFile))
        {
            var v = Regex.Matches(File.ReadAllText(SpotFile), "-?\\d+").Cast<Match>().Select(m => int.Parse(m.Value)).ToArray();
            if (v.Length == 2 && Screen.AllScreens.Any(x => x.WorkingArea.Contains(v[0] + Width / 2, v[1] + Height / 2))) at = new Point(v[0], v[1]);
        }
        if (Location != at) Location = at;
    }

    /* Under everything else; above it only while Windows shows the bare desktop (Win+D lifts the desktop over normal windows). */
    void Level()
    {
        string c = ClassOf(GetForegroundWindow());
        if (c == "Progman" || c == "WorkerW")
        {
            for (IntPtr w = GetWindow(Handle, 3); w != IntPtr.Zero; w = GetWindow(w, 3))
                if (IsWindowVisible(w) && (ClassOf(w) == "Progman" || ClassOf(w) == "WorkerW")) { SetWindowPos(Handle, Highest, 0, 0, 0, 0, 0x13); return; }
        }
        else if (c != "Shell_TrayWnd" && !ContextMenuStrip.Visible)
        {
            SetWindowPos(Handle, NotHighest, 0, 0, 0, 0, 0x13);
            SetWindowPos(Handle, Lowest, 0, 0, 0, 0, 0x13);
        }
    }

    static string ClassOf(IntPtr h)
    {
        var s = new StringBuilder(64);
        GetClassName(h, s, 64);
        return s.ToString();
    }

    void OpenPlanner(string id)
    {
        AllowSetForegroundWindow(-1);
        place.Start("rokovnik:" + id);
    }

    static void Hide(Place place)
    {
        var json = new JavaScriptSerializer();
        var d = json.Deserialize<Dictionary<string, object>>(Place.Read(place.Settings));
        d["widget"] = false;
        Place.Save(place.Settings, json.Serialize(d));
    }

    protected override void WndProc(ref Message m)
    {
        base.WndProc(ref m);
        if (m.Msg == 0x02E0 || m.Msg == 0x007E) { Arrange(); Invalidate(); } // another scale or another screen
    }

    /* ---------- mouse ---------- */

    protected override void OnMouseDown(MouseEventArgs e) { base.OnMouseDown(e); grip = e.Location; dragged = false; }

    protected override void OnMouseMove(MouseEventArgs e)
    {
        base.OnMouseMove(e);
        if (e.Button == MouseButtons.Left && (dragged || Math.Abs(e.X - grip.X) + Math.Abs(e.Y - grip.Y) > 6))
        {
            dragged = true;
            Location = new Point(Left + e.X - grip.X, Top + e.Y - grip.Y);
        }
        int now = spots.FindIndex(x => x.Key.Contains(e.Location));
        Cursor = now >= 0 || items.Count == 0 ? Cursors.Hand : Cursors.Default;
        if (now != hover) { hover = now; Invalidate(); }
    }

    protected override void OnMouseLeave(EventArgs e) { base.OnMouseLeave(e); hover = -1; Invalidate(); }

    protected override void OnMouseUp(MouseEventArgs e)
    {
        base.OnMouseUp(e);
        if (e.Button != MouseButtons.Left) return;
        if (dragged) { File.WriteAllText(SpotFile, Left + " " + Top); return; }
        int i = spots.FindIndex(x => x.Key.Contains(e.Location));
        OpenPlanner(i < 0 ? "" : spots[i].Value);
    }

    /* ---------- drawing ---------- */

    static Color Mix(Color a, Color b, float t) { return Color.FromArgb((int)(a.R + (b.R - a.R) * t), (int)(a.G + (b.G - a.G) * t), (int)(a.B + (b.B - a.B) * t)); }

    static GraphicsPath Round(RectangleF r, float top, float bottom)
    {
        var p = new GraphicsPath();
        p.AddArc(r.X, r.Y, top * 2, top * 2, 180, 90);
        p.AddArc(r.Right - top * 2, r.Y, top * 2, top * 2, 270, 90);
        p.AddArc(r.Right - bottom * 2, r.Bottom - bottom * 2, bottom * 2, bottom * 2, 0, 90);
        p.AddArc(r.X, r.Bottom - bottom * 2, bottom * 2, bottom * 2, 90, 90);
        p.CloseFigure();
        return p;
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        var g = e.Graphics;
        float s = S;
        g.SmoothingMode = SmoothingMode.AntiAlias;
        g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;
        Color back = ColorTranslator.FromHtml(dark ? "#212429" : "#fffefb"), ink = ColorTranslator.FromHtml(dark ? "#e9e6df" : "#24262b"), soft = ColorTranslator.FromHtml(dark ? "#94959b" : "#6c6a63");
        g.Clear(back);
        spots.Clear();
        Action<string, float, Color, RectangleF, bool, StringAlignment> text = (t, size, color, r, bold, align) =>
        {
            using (var f = new Font(bold ? "Segoe UI Semibold" : "Segoe UI", size * s, GraphicsUnit.Pixel))
            using (var b = new SolidBrush(color))
            using (var sf = new StringFormat(StringFormat.GenericTypographic) { Trimming = StringTrimming.EllipsisCharacter, FormatFlags = StringFormatFlags.NoWrap, Alignment = align, LineAlignment = StringAlignment.Center })
                g.DrawString(t, f, b, new RectangleF(r.X * s, r.Y * s, r.Width * s, r.Height * s), sf);
        };
        Action<RectangleF, float, float, Color> box = (r, top, bottom, color) =>
        {
            using (var p = Round(new RectangleF(r.X * s, r.Y * s, r.Width * s, r.Height * s), top * s, bottom * s))
            using (var b = new SolidBrush(color)) g.FillPath(b, p);
        };
        if (items.Count == 0)
        {
            text("Nema obaveza na vidiku", 15, ink, new RectangleF(16, 16, Wide - 32, 24), true, StringAlignment.Center);
            text("Klikni da upišeš novu", 13, soft, new RectangleF(16, 40, Wide - 32, 20), false, StringAlignment.Center);
            return;
        }
        float y = 0;
        for (int n = 0; n < items.Count; n++)
        {
            var i = items[n];
            float h = n == 0 ? 116 : 52;
            var spot = new RectangleF(6, y + 4, Wide - 12, h - 8);
            spots.Add(new KeyValuePair<RectangleF, string>(new RectangleF(0, y * s, Wide * s, h * s), i.Id));
            if (hover == n) box(spot, 8, 8, Mix(back, ink, .05f));
            Color c = dark ? Mix(i.Color, Color.White, .4f) : i.Color;
            string sub = i.Label + ", " + i.ShortDay;
            if (n == 0)
            {
                // the same tear-off pad as in the planner
                Color paper = ColorTranslator.FromHtml(dark ? "#ece8dd" : "#fffefb"), hole = back;
                box(new RectangleF(18, y + 28, 74, 78), 3, 9, Mix(paper, Color.Black, .22f));
                box(new RectangleF(16, y + 26, 78, 78), 3, 9, Mix(paper, Color.Black, dark ? .1f : .14f));
                box(new RectangleF(17, y + 26, 76, 76), 3, 8, paper);
                box(new RectangleF(16, y + 14, 78, 18), 7, 2, i.Color);
                using (var b = new SolidBrush(hole))
                    foreach (float x in new[] { 34f, 76f }) g.FillEllipse(b, (x - 3) * s, (y + 20) * s, 6 * s, 6 * s);
                if (i.Left == 0) text("danas", 19, Color.FromArgb(0x24, 0x26, 0x2b), new RectangleF(17, y + 34, 76, 66), true, StringAlignment.Center);
                else
                {
                    text(i.Left.ToString(), i.Left > 99 ? 30 : 38, Color.FromArgb(0x24, 0x26, 0x2b), new RectangleF(17, y + 36, 76, 42), true, StringAlignment.Center);
                    text(Item.Dan(i.Left), 12, Color.FromArgb(0x6c, 0x6a, 0x63), new RectangleF(17, y + 78, 76, 18), false, StringAlignment.Center);
                }
                var r = new RectangleF(110, 0, Wide - 110 - 16, 22);
                float top = y + (i.Topics > 0 ? 18 : 24);
                text(i.Title, 17, ink, new RectangleF(r.X, top, r.Width, 25), true, StringAlignment.Near);
                text(i.Label, 13, c, new RectangleF(r.X, top + 25, r.Width, 20), true, StringAlignment.Near);
                text(i.ShortDay, 13, soft, new RectangleF(r.X, top + 45, r.Width, 20), false, StringAlignment.Near);
                if (i.Topics > 0)
                {
                    box(new RectangleF(r.X, top + 74, r.Width, 4), 2, 2, Mix(back, ink, .14f));
                    if (i.Known > 0) box(new RectangleF(r.X, top + 74, Math.Max(4, r.Width * i.Known / i.Topics), 4), 2, 2, c);
                }
            }
            else
            {
                using (var p = new Pen(Mix(back, ink, .1f))) g.DrawLine(p, 16 * s, y * s, (Wide - 16) * s, y * s);
                box(new RectangleF(16, y + 12, 4, 28), 2, 2, c);
                text(i.Title, 14, ink, new RectangleF(30, y + 6, Wide - 30 - 70, 22), true, StringAlignment.Near);
                text(sub, 12, soft, new RectangleF(30, y + 26, Wide - 30 - 70, 19), false, StringAlignment.Near);
                var end = new RectangleF(Wide - 66, y, 50, 0);
                if (i.Left < 2) text(i.When, 14, c, new RectangleF(end.X, y + 14, end.Width, 24), true, StringAlignment.Far);
                else
                {
                    text(i.Left.ToString(), 18, ink, new RectangleF(end.X + 6, y + 6, 44, 24), true, StringAlignment.Center);
                    text(Item.Dan(i.Left), 11, soft, new RectangleF(end.X + 6, y + 28, 44, 16), false, StringAlignment.Center);
                }
            }
            y += h;
        }
    }
}
