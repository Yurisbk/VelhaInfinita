# Logs de debug/verbose somem do release (M7.4). Avisos (w) continuam, sem dados pessoais.
-assumenosideeffects class android.util.Log {
    public static int v(...);
    public static int d(...);
}
-assumenosideeffects class com.velhainfinita.app.AppLog {
    public void d(...);
}
