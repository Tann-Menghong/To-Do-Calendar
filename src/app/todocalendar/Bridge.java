package app.todocalendar;

import android.Manifest;
import android.app.ActivityManager;
import android.app.AlarmManager;
import android.app.NotificationManager;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Color;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.net.Uri;
import android.os.Build;
import android.os.CancellationSignal;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.OpenableColumns;
import android.provider.Settings;
import android.speech.RecognizerIntent;
import android.view.View;
import android.webkit.JavascriptInterface;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Everything the page calls as window.Android.* */
final class Bridge {
    private final MainActivity a;
    private final Context ctx;
    private final ExecutorService io = Executors.newCachedThreadPool();
    private final ExecutorService gen = Executors.newSingleThreadExecutor();

    Bridge(MainActivity a) { this.a = a; this.ctx = a.getApplicationContext(); }

    private SharedPreferences prefs() { return ctx.getSharedPreferences("todo", Context.MODE_PRIVATE); }
    private void cb(int id, boolean ok, String data) { a.js("__cb(" + id + "," + ok + "," + JSONObject.quote(data == null ? "" : data) + ")"); }
    private void prog(int id, int p) { a.js("__prog(" + id + "," + p + ")"); }

    /* ---------- data ---------- */
    @JavascriptInterface public String version() {
        try { return ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0).versionName; } catch (Exception e) { return "2.0.0"; }
    }
    @JavascriptInterface public String load() { return prefs().getString("tasks", ""); }
    @JavascriptInterface public void save(String json) { prefs().edit().putString("tasks", json).commit(); }
    /* Daily backups: files/backups/2026-12-23_45.json (day_tasks; "b" after the day: made before going back). The newest 8 stay. */
    private static final java.util.regex.Pattern BK = java.util.regex.Pattern.compile("\\d{4}-\\d{2}-\\d{2}b?_\\d{1,6}");
    private java.io.File bkDir() { java.io.File d = new java.io.File(ctx.getFilesDir(), "backups"); d.mkdirs(); return d; }
    private java.util.List<String> bkNames() {
        java.util.List<String> l = new java.util.ArrayList<>();
        String[] fs = bkDir().list();
        if (fs != null) for (String f : fs) if (f.endsWith(".json") && BK.matcher(f.substring(0, f.length() - 5)).matches()) l.add(f.substring(0, f.length() - 5));
        l.sort(java.util.Collections.reverseOrder());
        return l;
    }
    @JavascriptInterface public String backups() { return new org.json.JSONArray(bkNames()).toString(); }
    @JavascriptInterface public String backupRead(String name) {
        if (name == null || !BK.matcher(name).matches()) return "";
        try { return new String(java.nio.file.Files.readAllBytes(new java.io.File(bkDir(), name + ".json").toPath()), java.nio.charset.StandardCharsets.UTF_8); }
        catch (Exception e) { return ""; }
    }
    @JavascriptInterface public void backupSave(String name, String json) {
        if (name == null || json == null || !BK.matcher(name).matches()) return;
        java.io.File tmp = new java.io.File(bkDir(), "new.tmp"), f = new java.io.File(bkDir(), name + ".json");
        try {
            java.nio.file.Files.write(tmp.toPath(), json.getBytes(java.nio.charset.StandardCharsets.UTF_8));
            if (!tmp.renameTo(f)) return;                     // the old copies stay unless the new one is complete
        } catch (Exception e) { return; }
        String day = name.substring(0, name.indexOf('_') + 1); int n = 0;
        for (String o : bkNames()) if (!o.equals(name) && (o.startsWith(day) || ++n >= 8)) new java.io.File(bkDir(), o + ".json").delete();
    }
    /* A form that was open and not saved when the app went to the background. */
    private SharedPreferences draft() { return ctx.getSharedPreferences("draft", Context.MODE_PRIVATE); }
    @JavascriptInterface public void keepDraft(String json) {
        if (json != null && !json.isEmpty()) draft().edit().putString("form", json).commit();
        else if (draft().contains("form")) draft().edit().remove("form").commit();
    }
    @JavascriptInterface public String takeDraft() { String s = draft().getString("form", ""); keepDraft(""); return s; }
    /* What the user earns: in the file for this phone alone, which Android's backup leaves out. */
    private SharedPreferences device() { return ctx.getSharedPreferences("device", Context.MODE_PRIVATE); }
    @JavascriptInterface public String pay() { return device().getString("pay", ""); }
    @JavascriptInterface public boolean setPay(String json) { return device().edit().putString("pay", json).commit(); }
    @JavascriptInterface public String takeInbox() { return ReminderReceiver.takeInbox(ctx); }
    @JavascriptInterface public String takeShared() { return MainActivity.takeShared(); }

    /* ---------- reminders, countdown, widget, badge ---------- */
    @JavascriptInterface public void setReminders(String json) { ReminderReceiver.schedule(ctx, json); }
    @JavascriptInterface public void setCountdown(String json) { prefs().edit().putString("countdown", json).commit(); Countdown.refresh(ctx); }
    @JavascriptInterface public void setWidget(String json) { prefs().edit().putString("widget", json).commit(); WidgetProvider.updateAll(ctx); }
    /** The months for the month widget. The page counts the tasks of half a year for it only when that widget is there. */
    @JavascriptInterface public void setMonths(String json) { prefs().edit().putString("months", json).commit(); MonthWidget.updateAll(ctx); }
    @JavascriptInterface public boolean hasMonths() { return MonthWidget.onHomeScreen(ctx); }
    @JavascriptInterface public void setBadge(int n, String text) { Countdown.badge(ctx, n, text); }
    @JavascriptInterface public void testReminder(String title, String text) { ReminderReceiver.test(ctx, title, text); }
    @JavascriptInterface public void focusAlarm(long at, String title, String text) { ReminderReceiver.focus(ctx, at, title, text); }
    @JavascriptInterface public void focusCancel() { ReminderReceiver.focus(ctx, 0, null, null); }

    @JavascriptInterface public void vibrate(int ms) {
        Vibrator v = (Vibrator) ctx.getSystemService(Context.VIBRATOR_SERVICE);
        if (v != null && v.hasVibrator()) v.vibrate(VibrationEffect.createOneShot(Math.max(10, Math.min(ms, 2000)), VibrationEffect.DEFAULT_AMPLITUDE));
    }

    @JavascriptInterface public String status() {
        JSONObject o = new JSONObject();
        try {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
            PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            boolean notif = nm.areNotificationsEnabled();
            if (Build.VERSION.SDK_INT >= 33) notif = notif && ctx.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
            o.put("notif", notif);
            o.put("exact", Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms());
            o.put("battery", pm.isIgnoringBatteryOptimizations(ctx.getPackageName()));
            o.put("fullscreen", Build.VERSION.SDK_INT < 34 || nm.canUseFullScreenIntent());
            o.put("sdk", Build.VERSION.SDK_INT);
            o.put("font", ctx.getResources().getConfiguration().fontScale);
            o.put("maker", Build.MANUFACTURER + " " + Build.BRAND);
            o.put("model", Build.MODEL);
            ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
            ((ActivityManager) ctx.getSystemService(Context.ACTIVITY_SERVICE)).getMemoryInfo(mi);
            o.put("ram", Math.round(mi.totalMem / 1073741824.0));
        } catch (Exception ignored) { }
        return o.toString();
    }

    @JavascriptInterface public void openSettings(String which) {
        String pkg = ctx.getPackageName();
        Intent i;
        switch (which == null ? "" : which) {
            case "notif": i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, pkg); break;
            case "exact": i = Build.VERSION.SDK_INT >= 31 ? new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + pkg)) : null; break;
            case "battery": i = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + pkg)); break;
            case "fullscreen": i = Build.VERSION.SDK_INT >= 34 ? new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + pkg)) : null; break;
            case "sound": i = channel(ReminderReceiver.CH_REMIND); break;
            case "alarmsound": i = channel(ReminderReceiver.CH_ALARM); break;
            default: i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + pkg));
        }
        if (i == null) i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + pkg));
        final Intent go = i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        a.runOnUiThread(() -> {
            try { a.startActivity(go); }
            catch (Exception e) {
                try { a.startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + pkg))); } catch (Exception ignored) { }
            }
        });
    }
    private Intent channel(String ch) {
        ReminderReceiver.channels(ctx);
        return new Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS)
                .putExtra(Settings.EXTRA_APP_PACKAGE, ctx.getPackageName()).putExtra(Settings.EXTRA_CHANNEL_ID, ch);
    }

    @JavascriptInterface public void setBars(String status, String nav, boolean lightNav) {
        a.runOnUiThread(() -> {
            try {
                a.getWindow().setStatusBarColor(Color.parseColor(status));
                a.getWindow().setNavigationBarColor(Color.parseColor(nav));
                View d = a.getWindow().getDecorView();
                int f = d.getSystemUiVisibility() & ~(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
                // light theme: the top bar and bottom bar are light, so both get dark icons
                if (lightNav) f |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                d.setSystemUiVisibility(f);
            } catch (Exception ignored) { }
        });
    }

    @JavascriptInterface public void openUrl(String url) {
        if (url == null || !(url.startsWith("https://") || url.startsWith("http://") || url.startsWith("tel:") || url.startsWith("mailto:"))) return;
        a.runOnUiThread(() -> { try { a.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception ignored) { } });
    }

    /** Asks the home screen to add one of the two widgets (Android shows its own "add" dialog). False if it cannot. */
    @JavascriptInterface public boolean pinWidget(boolean month) {
        android.appwidget.AppWidgetManager m = android.appwidget.AppWidgetManager.getInstance(ctx);
        try { return m.isRequestPinAppWidgetSupported() && m.requestPinAppWidget(new android.content.ComponentName(ctx, month ? MonthWidget.class : WidgetProvider.class), null, null); }
        catch (Exception e) { return false; }
    }

    @JavascriptInterface public void share(String text) {
        Intent s = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text);
        a.runOnUiThread(() -> { try { a.startActivity(Intent.createChooser(s, null)); } catch (Exception ignored) { } });
    }

    /* ---------- files ---------- */
    @JavascriptInterface public void saveFile(int id, String name, String mime, String text) {
        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(mime).putExtra(Intent.EXTRA_TITLE, name);
        a.forResult(i, (code, data) -> {
            if (data == null || data.getData() == null) { cb(id, false, "cancelled"); return; }
            io.execute(() -> {
                try (OutputStream os = ctx.getContentResolver().openOutputStream(data.getData(), "wt")) {
                    os.write(text.getBytes(StandardCharsets.UTF_8));
                    cb(id, true, "ok");
                } catch (Exception e) { cb(id, false, e.getMessage()); }
            });
        });
    }

    @JavascriptInterface public void openFile(int id, String mimes) {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
        a.forResult(i, (code, data) -> {
            if (data == null || data.getData() == null) { cb(id, false, "cancelled"); return; }
            io.execute(() -> {
                Uri u = data.getData();
                try (InputStream in = ctx.getContentResolver().openInputStream(u)) {
                    ByteArrayOutputStream bo = new ByteArrayOutputStream();
                    byte[] b = new byte[65536]; int n; long total = 0;
                    while ((n = in.read(b)) > 0) { bo.write(b, 0, n); total += n; if (total > 20_000_000) throw new Exception("file too large"); }
                    JSONObject o = new JSONObject();
                    o.put("name", displayName(u)); o.put("text", new String(bo.toByteArray(), StandardCharsets.UTF_8));
                    cb(id, true, o.toString());
                } catch (Exception e) { cb(id, false, e.getMessage()); }
            });
        });
    }
    private String displayName(Uri u) {
        try (Cursor c = ctx.getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) return c.getString(0);
        } catch (Exception ignored) { }
        return "file";
    }
    private long fileSize(Uri u) {
        try (Cursor c = ctx.getContentResolver().query(u, new String[]{OpenableColumns.SIZE}, null, null, null)) {
            if (c != null && c.moveToFirst() && !c.isNull(0)) return c.getLong(0);
        } catch (Exception ignored) { }
        return -1;
    }

    /* ---------- the phone's own calendars, only to read ---------- */
    @JavascriptInterface public String calInfo() { try { return PhoneCal.info(ctx).toString(); } catch (Exception e) { return "{}"; } }
    @JavascriptInterface public void calShow(String id, boolean on) { PhoneCal.show(ctx, id, on); }
    @JavascriptInterface public void calAsk(int id) { a.ask(Manifest.permission.READ_CALENDAR, () -> cb(id, PhoneCal.allowed(ctx), "denied")); }
    @JavascriptInterface public void calRead(int id, long from, long to) {
        io.execute(() -> { try { cb(id, true, PhoneCal.read(ctx, from, to).toString()); } catch (Exception e) { cb(id, false, String.valueOf(e.getMessage())); } });
    }
    @JavascriptInterface public void calOpen(int id, String event, long from, long to) {
        a.runOnUiThread(() -> { try { a.startActivity(PhoneCal.open(event, from, to)); cb(id, true, "ok"); } catch (Exception e) { cb(id, false, "unavailable"); } });
    }

    /* ---------- automatic copies in a folder ---------- */
    private static final ExecutorService FOLDER = Executors.newSingleThreadExecutor();          // one after the other; a slow memory card holds up nothing else
    @JavascriptInterface public String folderInfo() { return Folder.info(ctx); }
    @JavascriptInterface public void folderPick(int id) {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE)
                .putExtra(android.provider.DocumentsContract.EXTRA_INITIAL_URI, android.provider.DocumentsContract.buildDocumentUri("com.android.externalstorage.documents", "primary:Documents"));
        a.forResult(i, (code, data) -> {
            if (data == null || data.getData() == null) { cb(id, false, code == MainActivity.UNAVAILABLE ? "unavailable" : "cancelled"); return; }
            try { Folder.pick(ctx, data.getData()); cb(id, true, Folder.info(ctx)); } catch (Exception e) { cb(id, false, String.valueOf(e.getMessage())); }
        });
    }
    @JavascriptInterface public void folderOff() { Folder.off(ctx); }
    @JavascriptInterface public void folderSave(int id, String day, String json) {
        FOLDER.execute(() -> { try { Folder.save(ctx, day, json); cb(id, true, "ok"); } catch (Exception e) { cb(id, false, String.valueOf(e.getMessage())); } });
    }

    /* ---------- voice ---------- */
    @JavascriptInterface public void voice(int id, String lang) {
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
        a.forResult(i, (code, data) -> {
            if (code == MainActivity.UNAVAILABLE) { cb(id, false, "unavailable"); return; }
            ArrayList<String> r = data == null ? null : data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            if (r == null || r.isEmpty()) cb(id, false, "cancelled"); else cb(id, true, r.get(0));
        });
    }

    /* ---------- biometrics ---------- */
    @JavascriptInterface public boolean bioAvailable() {
        if (Build.VERSION.SDK_INT < 29) return false;
        BiometricManager bm = ctx.getSystemService(BiometricManager.class);
        return bm != null && bm.canAuthenticate() == BiometricManager.BIOMETRIC_SUCCESS;
    }
    @JavascriptInterface public void bio(int id, String title, String cancel) {
        if (Build.VERSION.SDK_INT < 29) { cb(id, false, "unavailable"); return; }
        a.runOnUiThread(() -> {
            try {
                BiometricPrompt p = new BiometricPrompt.Builder(a).setTitle(title)
                        .setNegativeButton(cancel, a.getMainExecutor(), (d, w) -> cb(id, false, "cancelled")).build();
                p.authenticate(new CancellationSignal(), a.getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                    @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) { cb(id, true, "ok"); }
                    @Override public void onAuthenticationError(int code, CharSequence msg) { cb(id, false, String.valueOf(msg)); }
                });
            } catch (Exception e) { cb(id, false, e.getMessage()); }
        });
    }

    /* ---------- updates ---------- */
    @JavascriptInterface public void checkUpdate(int id, String repo) {
        io.execute(() -> {
            try {
                HttpURLConnection c = (HttpURLConnection) new URL("https://api.github.com/repos/" + repo + "/releases/latest").openConnection();
                c.setRequestProperty("Accept", "application/vnd.github+json");
                c.setRequestProperty("User-Agent", "TodoCalendar-Android");
                c.setConnectTimeout(8000); c.setReadTimeout(8000);
                if (c.getResponseCode() != 200) throw new Exception("HTTP " + c.getResponseCode());
                JSONObject j = new JSONObject(readAll(c.getInputStream()));
                JSONObject out = new JSONObject();
                out.put("tag", j.optString("tag_name")); out.put("page", j.optString("html_url"));
                JSONArray as = j.optJSONArray("assets");
                String url = j.optString("html_url");
                if (as != null) for (int k = 0; k < as.length(); k++) {
                    JSONObject x = as.getJSONObject(k);
                    if (x.optString("name").toLowerCase().endsWith(".apk")) { url = x.optString("browser_download_url"); out.put("api", x.optString("url")); break; }
                }
                out.put("url", url);
                cb(id, true, out.toString());
            } catch (Exception e) { cb(id, false, e.getMessage()); }
        });
    }
    /** Download the release APK, check it and install it. mode "auto": Android's PackageInstaller first
     *  (lets later updates run with fewer taps); if the phone refuses that (some brands do), or mode is
     *  "view", open the file in the phone's own installer, like tapping an APK in a file manager. */
    @JavascriptInterface public void installUpdate(int id, String url, String alt, String mode) {
        io.execute(() -> {
            String step = "start";
            try {
                if (!ctx.getPackageManager().canRequestPackageInstalls()) {
                    a.runOnUiThread(() -> {
                        try { a.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + ctx.getPackageName()))); }
                        catch (ActivityNotFoundException ignored) { }
                    });
                    updLog("permission", "waiting for Install unknown apps"); cb(id, false, "permission"); return;
                }
                step = "download";
                File f = Updater.download(ctx, new String[] { url, alt }, p -> prog(id, p));
                step = "check";
                Updater.verify(ctx, f);
                if ("view".equals(mode)) { viewInstall(id, "chosen"); return; }
                step = "install";
                InstallReceiver.listener = (st, msg, confirm) -> {
                    if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                        if (confirm != null) a.runOnUiThread(() -> {
                            try { a.startActivity(confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
                            catch (Exception e) { viewInstall(id, "confirm screen: " + e.getMessage()); }
                        });
                        prog(id, 101);  // 101 = waiting for the user to confirm
                    } else if (st == PackageInstaller.STATUS_SUCCESS) { updLog("ok", "installed"); cb(id, true, "installed"); }
                    else if (st == PackageInstaller.STATUS_FAILURE_ABORTED) { updLog("install", "cancelled" + (msg == null ? "" : ": " + msg)); cb(id, false, "cancelled"); }
                    else viewInstall(id, msg == null ? "status " + st : msg);   // refused: try the phone's own installer
                };
                try { Updater.install(ctx, f); } catch (Exception e) { viewInstall(id, String.valueOf(e.getMessage())); }
            } catch (Exception e) { updLog(step, String.valueOf(e.getMessage())); cb(id, false, step + ": " + e.getMessage()); }
        });
    }
    /** Hand the downloaded APK to the phone's installer screen. */
    private void viewInstall(int id, String why) {
        updLog("system installer", why);
        a.runOnUiThread(() -> {
            try {
                a.startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(ApkProvider.URI, ApkProvider.MIME)
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK));
                cb(id, true, "opened");
            } catch (Exception e) { updLog("system installer", String.valueOf(e.getMessage())); cb(id, false, "install: " + e.getMessage()); }
        });
    }
    private void updLog(String step, String msg) {
        try { prefs().edit().putString("updLog", new JSONObject().put("at", System.currentTimeMillis()).put("step", step).put("msg", msg).toString()).apply(); }
        catch (Exception ignored) { }
    }
    @JavascriptInterface public String updateLog() { return prefs().getString("updLog", ""); }
    @JavascriptInterface public boolean canInstallPackages() { return ctx.getPackageManager().canRequestPackageInstalls(); }
    private static String readAll(InputStream in) throws Exception {
        ByteArrayOutputStream bo = new ByteArrayOutputStream(); byte[] b = new byte[16384]; int n;
        while ((n = in.read(b)) > 0) bo.write(b, 0, n);
        in.close();
        return new String(bo.toByteArray(), StandardCharsets.UTF_8);
    }

    /* ---------- on-phone AI ---------- */
    @JavascriptInterface public boolean aiHasEngine() { return Llama.bundled(ctx); }
    @JavascriptInterface public String aiStatus() {
        JSONObject o = new JSONObject();
        try {
            File f = Llama.modelFile(ctx);
            o.put("engine", Llama.bundled(ctx)); o.put("installed", Llama.installed(ctx));
            o.put("size", f.isFile() ? f.length() : 0); o.put("name", Llama.name(ctx));
        } catch (Exception ignored) { }
        return o.toString();
    }
    @JavascriptInterface public void aiRemove() { gen.execute(() -> { Llama.unload(); Llama.modelFile(ctx).delete(); }); }
    @JavascriptInterface public void aiUnload() { gen.execute(Llama::unload); }
    @JavascriptInterface public void aiStop() { Llama.stop(); }

    @JavascriptInterface public void aiDownload(int id, String url, String key, String name) {
        if (url == null || !url.startsWith("http")) { cb(id, false, "bad address"); return; }
        io.execute(() -> {
            File tmp = new File(Llama.modelFile(ctx).getParentFile(), "download.part");
            try {
                HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
                c.setRequestProperty("X-Key", key == null ? "" : key);
                c.setConnectTimeout(8000); c.setReadTimeout(60000);
                int code = c.getResponseCode();
                if (code == 401) throw new Exception("wrong key");
                if (code != 200) throw new Exception("HTTP " + code);
                long len = c.getContentLengthLong();
                copyModel(id, c.getInputStream(), len, tmp);
                finishModel(id, tmp, name);
            } catch (Exception e) { tmp.delete(); cb(id, false, e.getMessage()); }
        });
    }
    @JavascriptInterface public void aiImport(int id) {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
        a.forResult(i, (code, data) -> {
            if (data == null || data.getData() == null) { cb(id, false, "cancelled"); return; }
            Uri u = data.getData();
            io.execute(() -> {
                File tmp = new File(Llama.modelFile(ctx).getParentFile(), "download.part");
                try (InputStream in = ctx.getContentResolver().openInputStream(u)) {
                    copyModel(id, in, fileSize(u), tmp);
                    String n = displayName(u).replaceAll("(?i)\\.gguf$", "");
                    finishModel(id, tmp, n);
                } catch (Exception e) { tmp.delete(); cb(id, false, e.getMessage()); }
            });
        });
    }
    private void copyModel(int id, InputStream in, long len, File tmp) throws Exception {
        File dir = tmp.getParentFile();
        if (!dir.isDirectory() && !dir.mkdirs()) throw new Exception("no storage");
        if (len > 0 && dir.getUsableSpace() < len + 300_000_000L) throw new Exception("not enough free space");
        byte[] magic = new byte[4];
        try (OutputStream os = new FileOutputStream(tmp)) {
            byte[] b = new byte[1 << 20]; int n; long done = 0; int last = -1;
            while ((n = in.read(b)) > 0) {
                if (done == 0 && n >= 4) System.arraycopy(b, 0, magic, 0, 4);
                os.write(b, 0, n); done += n;
                int p = len > 0 ? (int) (100 * done / len) : -1;
                if (p != last && p >= 0) { last = p; prog(id, p); }
            }
        } finally { in.close(); }
        if (!"GGUF".equals(new String(magic, StandardCharsets.US_ASCII))) throw new Exception("not a .gguf model file");
    }
    private void finishModel(int id, File tmp, String name) {
        gen.execute(() -> {
            Llama.unload();
            File f = Llama.modelFile(ctx);
            f.delete();
            if (!tmp.renameTo(f)) { tmp.delete(); cb(id, false, "could not save the model"); return; }
            prefs().edit().putString("aiName", name == null || name.isEmpty() ? "model" : name).commit();
            cb(id, true, "ok");
        });
    }

    @JavascriptInterface public void aiGenerate(int id, String system, String user, String grammar, int max, double temp) {
        Llama.stopped = false;
        gen.execute(() -> {
            try {
                if (!Llama.ensure(ctx)) { a.js("__ai(" + id + ",'err'," + JSONObject.quote(Llama.installed(ctx) ? "could not load the model" : "no model on the phone") + ")"); return; }
                String err = Llama.stopped ? null : Llama.nativeGenerate(system, user, grammar, Math.max(16, Math.min(max, 1024)), (float) temp, bytes -> {
                    a.js("__ai(" + id + ",'tok'," + JSONObject.quote(new String(bytes, StandardCharsets.UTF_8)) + ")");
                    return !Llama.stopped;
                });
                a.js("__ai(" + id + "," + (err == null ? "'done',''" : "'err'," + JSONObject.quote(err)) + ")");
            } catch (Throwable e) {
                a.js("__ai(" + id + ",'err'," + JSONObject.quote(String.valueOf(e.getMessage())) + ")");
            }
        });
    }
}
