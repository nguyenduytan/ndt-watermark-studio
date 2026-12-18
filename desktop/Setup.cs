// Small Windows per-user installer. Only creates files in a new directory.
using System;
using System.IO;
using System.Reflection;
using System.Windows.Forms;
using System.Diagnostics;

class Setup {
    static readonly string[] files = { "NDT Watermark Studio.exe", "ndt.exe", "README.md", "LICENSE", "job.toml", "QR-LICENSE.txt", "THIRD-PARTY-NOTICES.txt" };
    static void Install(string destination) {
        if (Directory.Exists(destination)) throw new IOException("Please choose a new folder. Existing files will not be overwritten.");
        Directory.CreateDirectory(destination);
        foreach (string file in files) {
            using (Stream data = Assembly.GetExecutingAssembly().GetManifestResourceStream(file))
            using (FileStream output = File.Open(Path.Combine(destination,file),FileMode.CreateNew,FileAccess.Write))
                data.CopyTo(output);
        }
    }
    [STAThread]
    static int Main(string[] args) {
        const string title = "NDT Watermark Studio 1.0.2";
        bool test = args.Length == 1 && args[0] == "--verify";
        try {
            if (test) {
                var folder = Path.Combine(Path.GetTempPath(), Guid.NewGuid().ToString());
                Install(folder);
                foreach (string name in files) {
                    string path = Path.Combine(folder,name);
                    if(new FileInfo(path).Length == 0) return 1;
                    File.Delete(path);
                }
                Directory.Delete(folder);
                return 0;
            }
            Application.EnableVisualStyles();
            using(var picker = new FolderBrowserDialog()) {
                picker.Description = "Choose a parent folder. Setup creates a new subfolder for NDT Watermark Studio. Requires WebView2. FFmpeg is optional and installed separately.";
                picker.SelectedPath = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
                if(picker.ShowDialog()!=DialogResult.OK)return 0;
                string folder = Path.Combine(picker.SelectedPath,title);
                Install(folder);
                MessageBox.Show("Installed in " + folder + "\nOpen NDT Watermark Studio.exe to start.",title);
                Process.Start("explorer.exe","\""+folder+"\"");
            }
            return 0;
        } catch(Exception e) {
            if(!test)MessageBox.Show(e.Message,title);
            return 1;
        }
    }
}
