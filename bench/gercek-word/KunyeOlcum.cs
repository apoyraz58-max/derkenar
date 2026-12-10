// Künye gerçek Word ölçüm aracı: Word'ün yanıt verme yoklayıcısı, kısayol işaretleri,
// bellek kaydı ve isteğe bağlı otomatik yazım (docs/GERCEK-WORD-PERFORMANS.md).
//
// kunye-olcum.ps1 bu dosyayı Add-Type ile derler (Windows PowerShell 5.1, C# 5); kurulum
// gerekmez. Hiçbir şey ağa gönderilmez; belgenin metni okunmaz. Kayıt: CSV (; ayraçlı, UTF-8).
//
// Ölçtükleri:
//  - Word'ün arayüz iş parçacığı: her 20 ms'de Word penceresine WM_NULL gönderilir; yanıt
//    100 ms'den uzun sürerse "donma" satırı yazılır (Word o sürede tuşa ve fareye yanıt veremez).
//    Word mesaj döngüsü yanıt verse de belge başka bir programın penceresiyle kilitli olabilir;
//    "yazmaya devam edebildiği an" için esas olan kullanıcının işaretidir (Ctrl+Alt+Shift+2).
//  - Ctrl+Alt+Shift+1/2/3: işlemin başladığı, yazmaya devam edilebildiği, bütün güncellemelerin
//    bittiği an. 4: serbest not. 5: otomatik yazımı başlatır/durdurur.
//  - Her 5 sn Word'ün bellek kullanımı.
//  - Otomatik yazım: yalnız Word belgesinin yazı alanı (_WwG) odaktayken, sabit hızda Türkçe
//    metin yazar; görev bölmesi ya da başka pencere odaktaysa bekler.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

namespace KunyeOlcum
{
    public static class Probe
    {
        // ------------------------------------------------------------ Win32
        [DllImport("user32.dll", SetLastError = true)]
        static extern IntPtr SendMessageTimeout(IntPtr hWnd, uint msg, UIntPtr wParam, IntPtr lParam, uint flags, uint timeout, out UIntPtr result);
        [DllImport("user32.dll", SetLastError = true)]
        static extern bool RegisterHotKey(IntPtr hWnd, int id, uint modifiers, uint vk);
        [DllImport("user32.dll")]
        static extern bool UnregisterHotKey(IntPtr hWnd, int id);
        [DllImport("user32.dll")]
        static extern int GetMessage(out MSG msg, IntPtr hWnd, uint min, uint max);
        [DllImport("user32.dll")]
        static extern bool PostThreadMessage(uint threadId, uint msg, UIntPtr wParam, IntPtr lParam);
        [DllImport("kernel32.dll")]
        static extern uint GetCurrentThreadId();
        [DllImport("user32.dll")]
        static extern IntPtr GetForegroundWindow();
        [DllImport("user32.dll")]
        static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
        [DllImport("user32.dll")]
        static extern bool GetGUIThreadInfo(uint threadId, ref GUITHREADINFO info);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        static extern int GetClassName(IntPtr hWnd, StringBuilder name, int max);
        [DllImport("user32.dll", SetLastError = true)]
        static extern uint SendInput(uint count, INPUT[] inputs, int size);
        [DllImport("user32.dll")]
        static extern bool IsWindow(IntPtr hWnd);

        [StructLayout(LayoutKind.Sequential)]
        struct POINT { public int X; public int Y; }
        [StructLayout(LayoutKind.Sequential)]
        struct MSG { public IntPtr hwnd; public uint message; public UIntPtr wParam; public IntPtr lParam; public uint time; public POINT pt; }
        [StructLayout(LayoutKind.Sequential)]
        struct RECT { public int Left, Top, Right, Bottom; }
        [StructLayout(LayoutKind.Sequential)]
        struct GUITHREADINFO
        {
            public int cbSize; public uint flags; public IntPtr hwndActive; public IntPtr hwndFocus; public IntPtr hwndCapture;
            public IntPtr hwndMenuOwner; public IntPtr hwndMoveSize; public IntPtr hwndCaret; public RECT rcCaret;
        }
        [StructLayout(LayoutKind.Sequential)]
        struct MOUSEINPUT { public int dx; public int dy; public uint mouseData; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
        [StructLayout(LayoutKind.Sequential)]
        struct KEYBDINPUT { public ushort wVk; public ushort wScan; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
        [StructLayout(LayoutKind.Explicit)]
        struct InputUnion { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
        [StructLayout(LayoutKind.Sequential)]
        struct INPUT { public uint type; public InputUnion u; }

        const uint WM_NULL = 0x0000, WM_HOTKEY = 0x0312, WM_QUIT = 0x0012;
        const uint SMTO_NORMAL = 0x0000;
        const uint MOD_ALT = 0x1, MOD_CONTROL = 0x2, MOD_SHIFT = 0x4, MOD_NOREPEAT = 0x4000;
        const uint INPUT_KEYBOARD = 1, KEYEVENTF_KEYUP = 0x2, KEYEVENTF_UNICODE = 0x4;

        // ------------------------------------------------------------ state
        static readonly object Gate = new object();
        static readonly Stopwatch Clock = Stopwatch.StartNew();
        static DateTime StartWall;
        static StreamWriter Csv;
        static volatile bool Running;
        static Thread PollThread, HotkeyThread, MemoryThread, TypingThread;
        static uint HotkeyThreadId;
        static IntPtr WordWindow = IntPtr.Zero;
        static int WordPid;
        static bool VersionLogged;

        /** Freeze threshold, ms. */
        public static int Threshold = 100;
        /** Poll interval, ms. */
        public static int Interval = 20;
        /** Auto-typing speed (characters a second) and length (minutes). */
        public static double TypingRate = 5;
        public static double TypingMinutes = 10;

        static string Label = "(etiketsiz)";
        static double T1 = -1, T2 = -1, T3 = -1;
        static double WindowMax, WindowTotal;
        static int WindowCount;
        static readonly List<string> Results = new List<string>();
        static volatile bool Typing;
        static double TypingMax, TypingTotal;
        static int TypingCount, TypingOver250, TypingOver1000;
        static long Samples;

        static double Now() { return Clock.Elapsed.TotalMilliseconds; }
        static string Wall(double ms) { return StartWall.AddMilliseconds(ms).ToString("yyyy-MM-ddTHH:mm:ss.fff", CultureInfo.InvariantCulture); }
        static string F(double ms) { return Math.Round(ms).ToString(CultureInfo.InvariantCulture); }
        static string Clean(string s) { return (s ?? "").Replace(";", ",").Replace("\r", " ").Replace("\n", " "); }

        static void Row(double at, string kind, string value, string detail)
        {
            lock (Gate)
            {
                if (Csv == null) return;
                Csv.WriteLine(Wall(at) + ";" + F(at) + ";" + kind + ";" + Clean(Label) + ";" + value + ";" + Clean(detail));
                Csv.Flush();
            }
        }

        static void Say(string s) { Console.WriteLine("  " + DateTime.Now.ToString("HH:mm:ss") + "  " + s); }

        static void Beep(int freq)
        {
            ThreadPool.QueueUserWorkItem(delegate { try { Console.Beep(freq, 70); } catch { } });
        }

        // ------------------------------------------------------------ API used by the script
        public static void Start(string csvPath)
        {
            StartWall = DateTime.Now;
            Clock.Restart();
            Csv = new StreamWriter(csvPath, false, new UTF8Encoding(true));
            Csv.WriteLine("zaman;ms;tur;etiket;deger_ms;ayrinti");
            Running = true;
            PollThread = new Thread(Poll); PollThread.IsBackground = true; PollThread.Start();
            MemoryThread = new Thread(Memory); MemoryThread.IsBackground = true; MemoryThread.Start();
            HotkeyThread = new Thread(Hotkeys); HotkeyThread.IsBackground = true; HotkeyThread.SetApartmentState(ApartmentState.STA); HotkeyThread.Start();
        }

        public static void Info(string key, string value) { Row(Now(), "bilgi", "", key + ": " + value); }

        public static void SetLabel(string label)
        {
            lock (Gate)
            {
                Label = string.IsNullOrEmpty(label) ? "(etiketsiz)" : label.Trim();
                T1 = T2 = T3 = -1;
            }
            Row(Now(), "etiket", "", "");
            Say("Etiket: " + Label + "   (Word'e geçin; işlem anında Ctrl+Alt+Shift+1)");
        }

        public static string Stop()
        {
            Running = false;
            Typing = false;
            if (HotkeyThreadId != 0) PostThreadMessage(HotkeyThreadId, WM_QUIT, UIntPtr.Zero, IntPtr.Zero);
            if (PollThread != null) PollThread.Join(2000);
            Row(Now(), "bilgi", "", "yoklama sayısı: " + Samples);
            lock (Gate)
            {
                if (Csv != null) { Csv.Flush(); Csv.Close(); Csv = null; }
                return string.Join(Environment.NewLine, Results.ToArray());
            }
        }

        // ------------------------------------------------------------ Word window
        static IntPtr FindWord()
        {
            if (WordWindow != IntPtr.Zero && IsWindow(WordWindow)) return WordWindow;
            WordWindow = IntPtr.Zero;
            foreach (Process p in Process.GetProcessesByName("WINWORD"))
            {
                try
                {
                    p.Refresh();
                    if (p.MainWindowHandle == IntPtr.Zero) continue;
                    WordWindow = p.MainWindowHandle;
                    if (WordPid != p.Id)
                    {
                        WordPid = p.Id;
                        Row(Now(), "bilgi", "", "Word bulundu (süreç " + p.Id + ")");
                        Say("Word bulundu.");
                    }
                    if (!VersionLogged)
                    {
                        VersionLogged = true;
                        try { Row(Now(), "bilgi", "", "Word sürümü: " + p.MainModule.FileVersionInfo.ProductVersion); }
                        catch (Exception e) { Row(Now(), "bilgi", "", "Word sürümü okunamadı: " + e.Message); }
                    }
                    return WordWindow;
                }
                catch { }
            }
            return IntPtr.Zero;
        }

        // ------------------------------------------------------------ responsiveness probe
        static void Poll()
        {
            bool absent = false;
            while (Running)
            {
                IntPtr h = FindWord();
                if (h == IntPtr.Zero)
                {
                    if (!absent) { Row(Now(), "bilgi", "", "Word açık değil"); Say("Word açık değil; açılınca yoklama sürer."); absent = true; }
                    Thread.Sleep(500);
                    continue;
                }
                absent = false;
                double t0 = Now();
                UIntPtr r;
                IntPtr ok = SendMessageTimeout(h, WM_NULL, UIntPtr.Zero, IntPtr.Zero, SMTO_NORMAL, 60000, out r);
                double ms = Now() - t0;
                Samples++;
                if (ok == IntPtr.Zero && !IsWindow(h)) { WordWindow = IntPtr.Zero; continue; }
                if (ms >= Threshold) Freeze(t0, ms, ok == IntPtr.Zero);
                int rest = Interval - (int)ms;
                if (rest > 0) Thread.Sleep(rest);
            }
        }

        static void Freeze(double at, double ms, bool timedOut)
        {
            Row(at, "donma", F(ms), timedOut ? "60 sn içinde yanıt yok" : "");
            lock (Gate)
            {
                if (T1 >= 0 && T3 < 0)
                {
                    WindowCount++;
                    WindowTotal += ms;
                    if (ms > WindowMax) WindowMax = ms;
                }
                if (Typing)
                {
                    TypingCount++;
                    TypingTotal += ms;
                    if (ms > TypingMax) TypingMax = ms;
                    if (ms >= 250) TypingOver250++;
                    if (ms >= 1000) TypingOver1000++;
                }
            }
            if (ms >= 1000) Say("Word " + F(ms) + " ms yanıt vermedi.");
        }

        // ------------------------------------------------------------ memory
        static void Memory()
        {
            while (Running)
            {
                try
                {
                    foreach (Process p in Process.GetProcessesByName("WINWORD"))
                    {
                        p.Refresh();
                        Row(Now(), "bellek", "", "Word özel bellek MB: " + (p.PrivateMemorySize64 / 1048576) + ", çalışma kümesi MB: " + (p.WorkingSet64 / 1048576));
                    }
                }
                catch { }
                for (int i = 0; i < 50 && Running; i++) Thread.Sleep(100);
            }
        }

        // ------------------------------------------------------------ hotkeys
        static void Hotkeys()
        {
            HotkeyThreadId = GetCurrentThreadId();
            uint mods = MOD_CONTROL | MOD_ALT | MOD_SHIFT | MOD_NOREPEAT;
            for (int i = 1; i <= 5; i++)
            {
                if (!RegisterHotKey(IntPtr.Zero, i, mods, (uint)(0x30 + i)))
                {
                    Row(Now(), "bilgi", "", "kısayol kaydedilemedi: Ctrl+Alt+Shift+" + i);
                    Say("UYARI: Ctrl+Alt+Shift+" + i + " kaydedilemedi (başka bir program kullanıyor olabilir).");
                }
            }
            MSG msg;
            while (GetMessage(out msg, IntPtr.Zero, 0, 0) > 0)
            {
                if (msg.message == WM_HOTKEY) Hotkey((int)msg.wParam.ToUInt32());
            }
            for (int i = 1; i <= 5; i++) UnregisterHotKey(IntPtr.Zero, i);
        }

        static void Hotkey(int id)
        {
            double now = Now();
            if (id == 1)
            {
                lock (Gate) { T1 = now; T2 = T3 = -1; WindowMax = WindowTotal = 0; WindowCount = 0; }
                Row(now, "isaret", "", "1 başladı");
                Beep(880);
                Say("[1] başladı: " + Label);
            }
            else if (id == 2)
            {
                double t1;
                lock (Gate) { T2 = now; t1 = T1; }
                Row(now, "isaret", t1 >= 0 ? F(now - t1) : "", "2 yazılabilir");
                Beep(1175);
                Say(t1 >= 0 ? "[2] yazılabilir: " + F(now - t1) + " ms" : "[2] ama önce 1'e basılmamış.");
            }
            else if (id == 3)
            {
                double t1, t2, max, total; int count;
                lock (Gate) { T3 = now; t1 = T1; t2 = T2; max = WindowMax; total = WindowTotal; count = WindowCount; }
                if (t1 < 0) { Say("[3] ama önce 1'e basılmamış."); return; }
                string res = Label + ";" + (t2 >= 0 ? F(t2 - t1) : "") + ";" + F(now - t1) + ";" + F(max) + ";" + F(total) + ";" + count;
                lock (Gate) Results.Add(res);
                Row(now, "isaret", F(now - t1), "3 tamam");
                Row(now, "sonuc", F(now - t1), "yazılabilir_ms=" + (t2 >= 0 ? F(t2 - t1) : "") + ", tamam_ms=" + F(now - t1) + ", en_uzun_donma_ms=" + F(max) + ", toplam_donma_ms=" + F(total) + ", donma_sayisi=" + count);
                Beep(1568);
                Say("[3] tamam: yazılabilir " + (t2 >= 0 ? F(t2 - t1) + " ms" : "—") + ", bütün güncellemeler " + F(now - t1) + " ms, en uzun donma " + F(max) + " ms (" + count + " donma)");
            }
            else if (id == 4)
            {
                Row(now, "isaret", "", "4 not");
                Beep(660);
                Say("[4] not işareti.");
            }
            else if (id == 5)
            {
                if (Typing) { Typing = false; Say("[5] otomatik yazım durduruluyor."); }
                else
                {
                    Typing = true;
                    TypingThread = new Thread(TypeText); TypingThread.IsBackground = true; TypingThread.Start();
                }
            }
        }

        // ------------------------------------------------------------ auto-typing
        static readonly string[] Words = {
            "kelâm", "ilminin", "temel", "meselelerinden", "biri", "olan", "bu", "konu", "müellif", "tarafından",
            "farklı", "açılardan", "ele", "alınmış", "ve", "delillerle", "desteklenmiştir", "ancak", "sonraki",
            "dönem", "âlimleri", "görüşü", "eleştirmiş", "özellikle", "usûl", "bakımından", "tartışma", "devam",
            "etmiştir", "nitekim", "şerhlerde", "haşiyelerde", "aynı", "mesele", "yeniden", "yorumlanmıştır"
        };

        static bool DocumentFocused()
        {
            IntPtr fg = GetForegroundWindow();
            if (fg == IntPtr.Zero) return false;
            uint pid;
            uint tid = GetWindowThreadProcessId(fg, out pid);
            if (pid != (uint)WordPid) return false;
            GUITHREADINFO info = new GUITHREADINFO();
            info.cbSize = Marshal.SizeOf(typeof(GUITHREADINFO));
            if (!GetGUIThreadInfo(tid, ref info) || info.hwndFocus == IntPtr.Zero) return false;
            StringBuilder name = new StringBuilder(64);
            GetClassName(info.hwndFocus, name, name.Capacity);
            return name.ToString() == "_WwG";
        }

        static void SendChar(char c)
        {
            INPUT[] input = new INPUT[2];
            input[0].type = INPUT_KEYBOARD;
            input[0].u.ki.wScan = c;
            input[0].u.ki.dwFlags = KEYEVENTF_UNICODE;
            input[1].type = INPUT_KEYBOARD;
            input[1].u.ki.wScan = c;
            input[1].u.ki.dwFlags = KEYEVENTF_UNICODE | KEYEVENTF_KEYUP;
            SendInput(2, input, Marshal.SizeOf(typeof(INPUT)));
        }

        static void TypeText()
        {
            lock (Gate) { TypingMax = TypingTotal = 0; TypingCount = TypingOver250 = TypingOver1000 = 0; }
            double start = Now();
            double end = start + TypingMinutes * 60000;
            double gap = 1000.0 / TypingRate;
            Random rnd = new Random(7);
            int typed = 0, words = 0;
            double waited = 0;
            Row(start, "yazim", "", "başladı: " + TypingRate + " karakter/sn, " + TypingMinutes + " dk");
            Say("[5] otomatik yazım başladı (" + TypingRate + " karakter/sn, " + TypingMinutes + " dk). Durdurmak için yine Ctrl+Alt+Shift+5.");
            Beep(988);
            string pending = "";
            double next = Now();
            while (Typing && Running && Now() < end)
            {
                if (!DocumentFocused()) { Thread.Sleep(100); waited += 100; next = Now(); continue; }
                if (pending.Length == 0)
                {
                    words++;
                    string w = Words[rnd.Next(Words.Length)];
                    pending = (words % 12 == 0 ? w + ". " : w + " ");
                }
                SendChar(pending[0]);
                pending = pending.Substring(1);
                typed++;
                next += gap;
                double sleep = next - Now();
                if (sleep > 0) Thread.Sleep((int)sleep);
            }
            Typing = false;
            double stop = Now();
            string detail;
            lock (Gate)
            {
                detail = "bitti: " + typed + " karakter, " + F(stop - start) + " ms, odak dışında bekleme " + F(waited) + " ms, donma " + TypingCount + " (≥250 ms: " + TypingOver250 + ", ≥1 sn: " + TypingOver1000 + "), en uzun " + F(TypingMax) + " ms, toplam " + F(TypingTotal) + " ms";
                Results.Add(Label + " (otomatik yazım);;" + F(stop - start) + ";" + F(TypingMax) + ";" + F(TypingTotal) + ";" + TypingCount);
            }
            Row(stop, "yazim", F(stop - start), detail);
            Beep(784);
            Say("[5] otomatik yazım " + detail);
        }
    }
}
