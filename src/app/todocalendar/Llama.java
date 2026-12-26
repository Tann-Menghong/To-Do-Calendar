package app.todocalendar;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Log;

import java.io.File;

/** The on-phone model: llama.cpp through libtodoai.so. One model loaded at a time.
 *  The native library is loaded only when the AI is first used, never at start-up. */
final class Llama {
    interface Sink { boolean onToken(byte[] utf8); }

    private static Boolean available = null;
    private static String loadedPath = null;
    /** Stop was tapped. Also counts while the model is still loading, which takes some seconds. */
    static volatile boolean stopped = false;

    static synchronized boolean available() {
        if (available == null) {
            boolean ok;
            try { System.loadLibrary("todoai"); ok = true; }
            catch (Throwable e) { Log.w("TodoAI", "AI engine not available", e); ok = false; }
            available = ok;
        }
        return available;
    }

    /** True if the engine library is present in the APK, without loading it. */
    static boolean bundled(Context c) {
        return new File(c.getApplicationInfo().nativeLibraryDir, "libtodoai.so").isFile();
    }

    static native boolean nativeLoad(String libDir, String path, int nCtx, int threads);
    static native void nativeFree();
    static native void nativeStop();
    static native String nativeGenerate(String system, String user, String grammar, int maxTokens, float temp, Sink sink);

    static File modelFile(Context c) { return new File(new File(c.getFilesDir(), "models"), "model.gguf"); }

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("todo", Context.MODE_PRIVATE); }

    static boolean installed(Context c) { File f = modelFile(c); return f.isFile() && f.length() > 1_000_000; }

    static String name(Context c) { return prefs(c).getString("aiName", "gemma3:1b"); }

    /** Loads the model if it is not loaded yet. Call from a worker thread. */
    static synchronized boolean ensure(Context c) {
        if (!installed(c) || !available()) return false;
        String path = modelFile(c).getAbsolutePath();
        if (path.equals(loadedPath)) return true;
        if (loadedPath != null) { nativeFree(); loadedPath = null; }
        int cores = Runtime.getRuntime().availableProcessors();
        int threads = Math.max(2, Math.min(6, cores - 2));
        boolean ok = nativeLoad(c.getApplicationInfo().nativeLibraryDir, path, 3072, threads);
        loadedPath = ok ? path : null;
        return ok;
    }

    static synchronized void unload() {
        if (loadedPath == null) return;   // nothing loaded: do not touch the native library
        nativeFree();
        loadedPath = null;
    }

    static void stop() { stopped = true; if (loadedPath != null) nativeStop(); }
}
