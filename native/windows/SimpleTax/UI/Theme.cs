using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Markup;
using Windows.UI;

namespace SimpleTax.UI;

/// The app's colours and a few styles, on top of the Fluent defaults.
static class Theme {
    // SimpleTax blue (#2454DB) and its lighter and darker steps, used by every accent control.
    static readonly (string Key, uint Rgb)[] Accent = [
        ("SystemAccentColor", 0x2454DB),
        ("SystemAccentColorLight1", 0x4A72E3), ("SystemAccentColorLight2", 0x7090EA), ("SystemAccentColorLight3", 0x97AFF1),
        ("SystemAccentColorDark1", 0x1E47BC), ("SystemAccentColorDark2", 0x183A9C), ("SystemAccentColorDark3", 0x122C7A),
    ];

    const string Styles = """
        <ResourceDictionary xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
                            xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml">
          <ResourceDictionary.ThemeDictionaries>
            <ResourceDictionary x:Key="Light">
              <SolidColorBrush x:Key="WarningTintBrush" Color="#FFF6E5"/>
              <SolidColorBrush x:Key="WarningTextBrush" Color="#8A4B00"/>
              <SolidColorBrush x:Key="AccentTintBrush" Color="#1A2454DB"/>
              <SolidColorBrush x:Key="AccentTextBrush" Color="#2454DB"/>
              <SolidColorBrush x:Key="MarkBrush" Color="#171717"/>
            </ResourceDictionary>
            <ResourceDictionary x:Key="Dark">
              <SolidColorBrush x:Key="WarningTintBrush" Color="#3A2A12"/>
              <SolidColorBrush x:Key="WarningTextBrush" Color="#F5B65A"/>
              <SolidColorBrush x:Key="AccentTintBrush" Color="#334A72E3"/>
              <SolidColorBrush x:Key="AccentTextBrush" Color="#7090EA"/>
              <SolidColorBrush x:Key="MarkBrush" Color="#2A2A2A"/>
            </ResourceDictionary>
          </ResourceDictionary.ThemeDictionaries>

          <Style x:Key="PlainWindow" TargetType="Grid">
            <Setter Property="Background" Value="{ThemeResource SolidBackgroundFillColorBaseBrush}"/>
          </Style>
          <Style x:Key="Card" TargetType="Border">
            <Setter Property="Background" Value="{ThemeResource CardBackgroundFillColorDefaultBrush}"/>
            <Setter Property="BorderBrush" Value="{ThemeResource CardStrokeColorDefaultBrush}"/>
            <Setter Property="BorderThickness" Value="1"/>
            <Setter Property="CornerRadius" Value="8"/>
            <Setter Property="Padding" Value="20,18"/>
          </Style>
          <Style x:Key="ListCard" TargetType="Border" BasedOn="{StaticResource Card}">
            <Setter Property="Padding" Value="4"/>
          </Style>
          <Style x:Key="Quiet" TargetType="TextBlock" BasedOn="{StaticResource BodyTextBlockStyle}">
            <Setter Property="Foreground" Value="{ThemeResource TextFillColorSecondaryBrush}"/>
          </Style>
          <Style x:Key="Caption" TargetType="TextBlock" BasedOn="{StaticResource CaptionTextBlockStyle}">
            <Setter Property="Foreground" Value="{ThemeResource TextFillColorSecondaryBrush}"/>
          </Style>
          <Style x:Key="Mono" TargetType="TextBlock">
            <Setter Property="FontFamily" Value="Cascadia Mono, Consolas"/>
            <Setter Property="FontSize" Value="11"/>
            <Setter Property="CharacterSpacing" Value="80"/>
            <Setter Property="Foreground" Value="{ThemeResource TextFillColorSecondaryBrush}"/>
          </Style>
          <Style x:Key="Error" TargetType="TextBlock" BasedOn="{StaticResource BodyTextBlockStyle}">
            <Setter Property="Foreground" Value="{ThemeResource SystemFillColorCriticalBrush}"/>
            <Setter Property="TextWrapping" Value="Wrap"/>
          </Style>
          <Style x:Key="Hairline" TargetType="Rectangle">
            <Setter Property="Height" Value="1"/>
            <Setter Property="Fill" Value="{ThemeResource DividerStrokeColorDefaultBrush}"/>
          </Style>
          <Style x:Key="RowButton" TargetType="Button" BasedOn="{StaticResource DefaultButtonStyle}">
            <Setter Property="HorizontalAlignment" Value="Stretch"/>
            <Setter Property="HorizontalContentAlignment" Value="Stretch"/>
            <Setter Property="Background" Value="Transparent"/>
            <Setter Property="BorderThickness" Value="0"/>
            <Setter Property="Padding" Value="12,10"/>
            <Setter Property="CornerRadius" Value="4"/>
          </Style>
        </ResourceDictionary>
        """;

    public static void Apply(ResourceDictionary app) {
        foreach (var (key, rgb) in Accent)
            app[key] = Color.FromArgb(0xFF, (byte)(rgb >> 16), (byte)(rgb >> 8), (byte)rgb);
        app.MergedDictionaries.Add((ResourceDictionary)XamlReader.Load(Styles));
    }

    public static T Get<T>(string key) where T : class => (T)Application.Current.Resources[key];
    public static Style Style(string key) => Get<Style>(key);
}
