package app.todocalendar;

import android.Manifest;
import android.app.Activity;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.util.SparseArray;
import android.view.ViewGroup;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.util.Collections;
import java.util.List;

public class MainActivity extends Activity {
    interface Result { void done(int code, Intent data); }

    static final String ACTION_ADD = "app.todocalendar.ADD";
    static final String ACTION_TODAY = "app.todocalendar.TODAY";
    static final String ACTION_AI = "app.todocalendar.AI";
    private static final String ACTION_OPEN = "app.todocalendar.OPEN";
    /** What a tap on a notification or the widget does: opens the app and, when o is a task ({id, occ}), that task.
     *  Each task has its own address, because Android tells two of these apart by the address and not by what is inside. */
    static PendingIntent tap(Context c, int code, String action, JSONObject o) {
        Intent i = new Intent(c, MainActivity.class).setAction(action).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        if (o != null && !o.optString("id").isEmpty())
            i.setAction(ACTION_OPEN).setData(new Uri.Builder().scheme("todo").authority("open").appendPath(o.optString("id")).appendPath(o.optString("occ")).build());
        return PendingIntent.getActivity(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    /** A tap on a day of the month widget: opens the calendar on that day. */
    static PendingIntent tapDay(Context c, String day) {
        Intent i = new Intent(c, MainActivity.class).setAction(ACTION_OPEN).setData(new Uri.Builder().scheme("todo").authority("day").appendPath(day).build())
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(c, 14, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    /* Text shared from another app (Share > To-do Calendar), kept until the page takes it. */
    private static volatile String shared = null;
    static String takeShared() { String s = shared; shared = null; return s == null ? "" : s; }
    static final int UNAVAILABLE = -99;

    private WebView web;
    private boolean pageReady = false;
    private String waiting;          // a request (new task, share...) that came before the page had loaded
    private final SparseArray<Result> results = new SparseArray<>();
    private int nextReq = 100;
    private Runnable asked;          // goes on when the user has answered Android's question for a permission
    private static long lostAt;      // when the page last had to be loaded again

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        web = new WebView(this);
        web.setBackgroundColor(0x00000000);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setTextZoom(Math.round(getResources().getConfiguration().fontScale * 100));
        web.addJavascriptInterface(new Bridge(this), "Android");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if ("file".equals(u.getScheme())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
                return true;
            }
            @Override public void onPageFinished(WebView v, String url) {
                pageReady = true;
                if (waiting != null) { String w = waiting; waiting = null; send(w); }
            }
            /* Android took the page's memory (a big AI model, many open apps): load it again instead of closing the app. */
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                if (v != web) return true;
                long now = SystemClock.elapsedRealtime(); boolean again = lostAt > 0 && now - lostAt < 30000;
                lostAt = now;
                if (again) return false;                // it breaks every time: do not go round in circles
                closePage(); recreate(); return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onConsoleMessage(android.webkit.ConsoleMessage m) {
                android.util.Log.println(m.messageLevel() == android.webkit.ConsoleMessage.MessageLevel.ERROR ? android.util.Log.ERROR : android.util.Log.INFO,
                        "TodoWeb", m.message() + " @" + m.sourceId().replaceAll(".*/", "") + ":" + m.lineNumber());
                return true;
            }
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                try {
                    forResult(p.createIntent(), (code, data) -> cb.onReceiveValue(FileChooserParams.parseResult(code, data)));
                    return true;
                } catch (Exception e) { cb.onReceiveValue(null); return false; }
            }
        });
        setContentView(web);
        String open = saved == null ? intentAction(getIntent()) : null;       // brought back by Android: the old request was already handled
        web.loadUrl("file:///android_asset/index.html" + (open != null ? "?open=" + open : ""));

        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1);
        }
    }

    private static String intentAction(Intent i) {
        if (i == null || i.getAction() == null) return null;
        if ((i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return null;       // opened from the recent apps: that request is an old one
        switch (i.getAction()) {
            case ACTION_ADD: return "add";
            case ACTION_TODAY: return "today";
            case ACTION_AI: return "ai";
            case ACTION_OPEN: {                                     // other apps can send this too: only a plain id and a day may reach the page
                List<String> p = i.getData() == null ? Collections.<String>emptyList() : i.getData().getPathSegments();
                String id = p.isEmpty() ? "" : p.get(0), day = p.size() < 2 ? "" : p.get(1);
                if (i.getData() != null && "day".equals(i.getData().getAuthority())) return id.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}") ? "day:" + id : "today";
                return id.matches("[A-Za-z0-9_-]{1,80}") && day.matches("([0-9]{4}-[0-9]{2}-[0-9]{2})?") ? "task:" + id + "@" + day : "today";
            }
            case Intent.ACTION_SEND: {
                CharSequence sub = i.getCharSequenceExtra(Intent.EXTRA_SUBJECT), txt = i.getCharSequenceExtra(Intent.EXTRA_TEXT);
                String a = sub == null ? "" : sub.toString().trim(), b = txt == null ? "" : txt.toString().trim();
                String all = a.isEmpty() ? b : b.isEmpty() || b.contains(a) ? (b.isEmpty() ? a : b) : a + "\n" + b;
                if (all.isEmpty()) return null;
                shared = all.length() > 4000 ? all.substring(0, 4000) : all;
                return "share";
            }
            default: return null;
        }
    }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        String open = intentAction(i);
        if (open == null) return;
        if (pageReady) send(open); else waiting = open;
    }
    private void send(String open) { js("window.onIntent&&onIntent('" + open + "')"); }

    /* The page of a closed screen must not go on: it would save its old tasks and set its old reminders over the new ones. */
    private void closePage() {
        WebView w = web; if (w == null) return;
        web = null; pageReady = false;
        if (w.getParent() instanceof ViewGroup) ((ViewGroup) w.getParent()).removeView(w);
        w.destroy();
    }
    @Override protected void onDestroy() { closePage(); Llama.stop(); super.onDestroy(); }

    void js(String code) {
        runOnUiThread(() -> { if (web != null) web.evaluateJavascript(code, null); });
    }

    void forResult(Intent i, Result r) {
        runOnUiThread(() -> {
            int req = nextReq++;
            results.put(req, r);
            try { startActivityForResult(i, req); }
            catch (RuntimeException e) { results.remove(req); r.done(UNAVAILABLE, null); }
        });
    }

    @Override protected void onActivityResult(int req, int code, Intent data) {
        Result r = results.get(req);
        results.remove(req);
        if (r != null) r.done(code, code == RESULT_OK ? data : null);
        else super.onActivityResult(req, code, data);
    }

    void ask(String permission, Runnable then) {
        runOnUiThread(() -> { asked = then; requestPermissions(new String[]{permission}, 2); });
    }
    @Override public void onRequestPermissionsResult(int req, String[] names, int[] granted) {
        Runnable r = asked;
        if (req == 2 && r != null) { asked = null; r.run(); }
    }

    @Override public void onWindowFocusChanged(boolean on) { super.onWindowFocusChanged(on); if (on && pageReady) js("window.onAppFocus&&onAppFocus()"); }
    @Override protected void onPause() { super.onPause(); if (pageReady) js("window.onAppPause&&onAppPause()"); }
    @Override protected void onResume() { super.onResume(); if (pageReady) js("window.onAppResume&&onAppResume()"); }

    @Override public void onBackPressed() {
        if (web == null) { super.onBackPressed(); return; }
        web.evaluateJavascript("window.onBack ? window.onBack() : false", value -> {
            if (!"true".equals(value)) MainActivity.super.onBackPressed();
        });
    }

    @Override public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (level >= TRIM_MEMORY_BACKGROUND) new Thread(Llama::unload).start();
    }
}
