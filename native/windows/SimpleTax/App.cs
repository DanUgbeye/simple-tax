using Microsoft.UI.Dispatching;
using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Markup;
using Microsoft.UI.Xaml.XamlTypeInfo;
using SimpleTax.Model;
using SimpleTax.UI;

namespace SimpleTax;

/// The app. Its pages are built in C#; the WinUI controls' own type info comes from
/// XamlControlsXamlMetaDataProvider, which a XAML project would generate.
public partial class App : Application, IXamlMetadataProvider {
    readonly XamlControlsXamlMetaDataProvider meta = new();
    Shell? shell;

    public IXamlType GetXamlType(Type type) => meta.GetXamlType(type);
    public IXamlType GetXamlType(string fullName) => meta.GetXamlType(fullName);
    public XmlnsDefinition[] GetXmlnsDefinitions() => meta.GetXmlnsDefinitions();

    // WinUI otherwise closes the app with only a number (0xC000027B).
    public App() => UnhandledException += (_, e) => Console.Error.WriteLine($"{e.Message}\n{e.Exception}");

    protected override void OnLaunched(LaunchActivatedEventArgs args) {
        Resources.MergedDictionaries.Add(new XamlControlsResources());
        Theme.Apply(Resources);

        AppModel? model = null;
        string? failure = null;
        try {
            model = new AppModel(DatabasePath());
            // --demo opens straight onto the example profile (for screenshots and trying it out).
            if (Environment.GetCommandLineArgs().Contains("--demo")) model.OpenDemo();
        } catch (Exception e) {
            failure = e.Message;
        }
        shell = new Shell(model, failure);
        shell.Window.Activate();
    }

    static string DatabasePath() {
        var dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "SimpleTax");
        Directory.CreateDirectory(dir);
        return Path.Combine(dir, "simpletax.db");
    }

    [STAThread]
    static void Main() {
        WinRT.ComWrappersSupport.InitializeComWrappers();
        Application.Start(p => {
            SynchronizationContext.SetSynchronizationContext(new DispatcherQueueSynchronizationContext(DispatcherQueue.GetForCurrentThread()));
            _ = new App();
        });
    }
}
