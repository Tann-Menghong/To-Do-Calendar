package app.todocalendar;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.SparseArray;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

public class MainActivity extends Activity {
    interface Result { void done(int code, Intent data); }

    static final String ACTION_ADD = "app.todocalendar.ADD";
    static final String ACTION_TODAY = "app.todocalendar.TODAY";
    static final String ACTION_AI = "app.todocalendar.AI";
    /* Text shared from another app (Share > To-do Calendar), kept until the page takes it. */
    private static volatile String shared = null;
    static String takeShared() { String s = shared; shared = null; return s == null ? "" : s; }
    static final int UNAVAILABLE = -99;

    private WebView web;
    private boolean pageReady = false;
    private String waiting;          // a request (new task, share...) that came before the page had loaded
    private final SparseArray<Result> results = new SparseArray<>();
    private int nextReq = 100;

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
        switch (i.getAction()) {
            case ACTION_ADD: return "add";
            case ACTION_TODAY: return "today";
            case ACTION_AI: return "ai";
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

    @Override public void onWindowFocusChanged(boolean on) { super.onWindowFocusChanged(on); if (on && pageReady) js("window.onAppFocus&&onAppFocus()"); }
    @Override protected void onPause() { super.onPause(); if (pageReady) js("window.onAppPause&&onAppPause()"); }
    @Override protected void onResume() { super.onResume(); if (pageReady) js("window.onAppResume&&onAppResume()"); }

    @Override public void onBackPressed() {
        web.evaluateJavascript("window.onBack ? window.onBack() : false", value -> {
            if (!"true".equals(value)) MainActivity.super.onBackPressed();
        });
    }

    @Override public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (level >= TRIM_MEMORY_BACKGROUND) new Thread(Llama::unload).start();
    }
}
