# Keep core Kotlin/Android classes used by WebView, SplashScreen, and Material components
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod

# Keep Config constants clean if referenced reflectively
-keep class com.nikhadfood.App.Config { *; }

# Keep AndroidX SplashScreen
-keep class androidx.core.splashscreen.** { *; }

# Safe optional rules for Google Mobile Ads SDK (no errors when AdMob is disabled)
-dontwarn com.google.android.gms.ads.**
-keep public class com.google.android.gms.ads.** {
    public *;
}
-keep public class com.google.ads.** {
    public *;
}

# Remove verbose debug/info logs in release builds
-assumenosideeffects class android.util.Log {
    public static int v(...);
    public static int d(...);
}
