package app.todocalendar;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.os.Build;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.function.IntConsumer;

/** Self-update: download the release APK from GitHub, check it, hand it to Android's installer. */
final class Updater {
    private Updater() { }

    /** Only GitHub release files are accepted (the download redirects to *.githubusercontent.com). */
    static boolean trustedHost(URL u) {
        String h = u.getHost().toLowerCase();
        return "https".equals(u.getProtocol())
                && (h.equals("github.com") || h.endsWith(".github.com") || h.endsWith(".githubusercontent.com"));
    }

    /** Try each address twice (the release link, then GitHub's API link for the same file). */
    static File download(Context ctx, String[] urls, IntConsumer onProg) throws Exception {
        Exception last = null;
        for (String u : urls) {
            if (u == null || u.isEmpty()) continue;
            for (int attempt = 0; attempt < 2; attempt++) {
                try { return downloadOnce(ctx, u, onProg); }
                catch (Exception e) { last = e; try { Thread.sleep(1500); } catch (InterruptedException ignored) { } }
            }
        }
        throw new Exception(last == null ? "no download address" : String.valueOf(last.getMessage()));
    }

    private static File downloadOnce(Context ctx, String url, IntConsumer onProg) throws Exception {
        URL u = new URL(url);
        if (!trustedHost(u)) throw new Exception("not a GitHub address");
        File dir = new File(ctx.getCacheDir(), "update");
        if (!dir.isDirectory() && !dir.mkdirs()) throw new Exception("no storage");
        File[] old = dir.listFiles();
        if (old != null) for (File f : old) f.delete();
        File out = new File(dir, "update.apk");
        HttpURLConnection c = (HttpURLConnection) u.openConnection();
        c.setRequestProperty("User-Agent", "TodoCalendar-Android");
        if (u.getHost().equalsIgnoreCase("api.github.com")) c.setRequestProperty("Accept", "application/octet-stream");
        c.setConnectTimeout(15000); c.setReadTimeout(60000);
        int code = c.getResponseCode();
        if (!trustedHost(c.getURL())) throw new Exception("redirected away from GitHub");
        if (code != 200) throw new Exception("HTTP " + code);
        long len = c.getContentLengthLong(), done = 0;
        if (len > 0 && dir.getUsableSpace() < len + 50_000_000L) throw new Exception("not enough free space");
        try (InputStream in = c.getInputStream(); OutputStream os = new FileOutputStream(out)) {
            byte[] b = new byte[1 << 16]; int n; int last = -1;
            while ((n = in.read(b)) > 0) {
                os.write(b, 0, n); done += n;
                int p = len > 0 ? (int) (done * 100 / len) : -1;
                if (p != last) { last = p; onProg.accept(p); }
            }
        } catch (Exception e) { out.delete(); throw e; }
        if (len > 0 && done != len) { out.delete(); throw new Exception("download cut off (" + done + " of " + len + " bytes)"); }
        return out;
    }

    /** Same app, newer version, same signing key. Android checks the key again when installing. */
    static void verify(Context ctx, File apk) throws Exception {
        PackageManager pm = ctx.getPackageManager();
        int flags = Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
        PackageInfo neu = pm.getPackageArchiveInfo(apk.getPath(), flags);
        PackageInfo cur = pm.getPackageInfo(ctx.getPackageName(), flags);
        if (neu == null) { apk.delete(); throw new Exception("the download is not a valid app file"); }
        if (!ctx.getPackageName().equals(neu.packageName)) { apk.delete(); throw new Exception("the download is a different app"); }
        if (code(neu) <= code(cur)) { apk.delete(); throw new Exception("already up to date"); }
        Set<String> a = signers(cur), b = signers(neu);
        if (!a.isEmpty() && !b.isEmpty() && !a.equals(b)) { apk.delete(); throw new Exception("the download is signed with a different key"); }
    }

    @SuppressWarnings("deprecation")
    private static long code(PackageInfo p) { return Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : p.versionCode; }

    @SuppressWarnings("deprecation")
    private static Set<String> signers(PackageInfo p) {
        Signature[] s = null;
        if (Build.VERSION.SDK_INT >= 28 && p.signingInfo != null) s = p.signingInfo.getApkContentsSigners();
        if (s == null) s = p.signatures;
        Set<String> out = new HashSet<>();
        if (s != null) for (Signature x : s) out.add(Arrays.toString(x.toByteArray()));
        return out;
    }

    /** Result arrives in InstallReceiver. */
    static void install(Context ctx, File apk) throws Exception {
        PackageInstaller pi = ctx.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        p.setAppPackageName(ctx.getPackageName());
        p.setSize(apk.length());
        // Android 12+: once this app installed itself, later updates may skip the confirm screen.
        if (Build.VERSION.SDK_INT >= 31) p.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        int sid = pi.createSession(p);
        try (PackageInstaller.Session s = pi.openSession(sid)) {
            try (InputStream in = new FileInputStream(apk); OutputStream os = s.openWrite("base.apk", 0, apk.length())) {
                byte[] b = new byte[1 << 16]; int n;
                while ((n = in.read(b)) > 0) os.write(b, 0, n);
                s.fsync(os);
            }
            Intent i = new Intent(ctx, InstallReceiver.class).setPackage(ctx.getPackageName());
            int fl = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            s.commit(PendingIntent.getBroadcast(ctx, sid, i, fl).getIntentSender());
        } catch (Exception e) {
            try { pi.abandonSession(sid); } catch (Exception ignored) { }
            throw e;
        }
    }
}
