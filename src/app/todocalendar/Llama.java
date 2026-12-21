package app.todocalendar;

import android.content.Context;
import android.content.SharedPreferences;

import java.io.File;

/** The on-phone model: llama.cpp through libtodoai.so. One model loaded at a time. */
final class Llama {
    interface Sink { boolean onToken(byte[] utf8); }

    static final boolean AVAILABLE;
    static {
        boolean ok;
        try { System.loadLibrary("todoai"); ok = true; } catch (Throwable e) { ok = false; }
        AVAILABLE = ok;
    }

    static native boolean nativeLoad(String libDir, String path, int nCtx, int threads);
    static native void nativeFree();
    static native void nativeStop();
    static native String nativeGenerate(String system, String user, String grammar, int maxTokens, float temp, Sink sink);

    private static String loadedPath = null;

    static File modelFile(Context c) { return new File(new File(c.getFilesDir(), "models"), "model.gguf"); }

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("todo", Context.MODE_PRIVATE); }

    static boolean installed(Context c) { File f = modelFile(c); return f.isFile() && f.length() > 1_000_000; }

    static String name(Context c) { return prefs(c).getString("aiName", "gemma3:1b"); }

    /** Loads the model if it is not loaded yet. Call from a worker thread. */
    static synchronized boolean ensure(Context c) {
        if (!AVAILABLE || !installed(c)) return false;
        String path = modelFile(c).getAbsolutePath();
        if (path.equals(loadedPath)) return true;
        int cores = Runtime.getRuntime().availableProcessors();
        int threads = Math.max(2, Math.min(6, cores - 2));
        boolean ok = nativeLoad(c.getApplicationInfo().nativeLibraryDir, path, 3072, threads);
        loadedPath = ok ? path : null;
        return ok;
    }

    static synchronized void unload() {
        if (!AVAILABLE) return;
        nativeFree();
        loadedPath = null;
    }
}
