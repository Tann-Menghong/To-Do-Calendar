package app.todocalendar;

import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.TreeSet;
import org.json.JSONObject;

/** Automatic copies in a folder the person picked: on the phone, on the memory card, or one that another app keeps online. Unlike the copies
 *  inside the app they stay when it is uninstalled. One file a day, written again after changes; the newest 10 days stay. Every installation
 *  has its own mark in the names, so files from before a reinstall, or of another phone, are never touched.
 *  The folder is in the file for this phone alone ("device"): a new phone has to be given its own. */
final class Folder {
    private static final int KEEP = 10, RW = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
    private static final String START = "todo-calendar-auto-";
    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("device", Context.MODE_PRIVATE); }

    /** {"name": the folder, "at": time of the last copy (0 = none yet), "bad": the last try failed}, or {} when no folder is chosen. */
    static String info(Context c) {
        SharedPreferences p = prefs(c); JSONObject o = new JSONObject();
        try { if (p.contains("folder")) o.put("name", p.getString("folderName", "")).put("at", p.getLong("folderAt", 0)).put("bad", p.getBoolean("folderBad", false)); }
        catch (org.json.JSONException ignored) { }
        return o.toString();
    }
    static void pick(Context c, Uri tree) {
        c.getContentResolver().takePersistableUriPermission(tree, RW);
        String old = prefs(c).getString("folder", "");
        if (!old.equals(tree.toString())) release(c, old);
        prefs(c).edit().putString("folder", tree.toString()).putString("folderName", name(c, tree)).remove("folderAt").remove("folderSum").remove("folderBad").commit();
    }
    /** The copies that are there stay. */
    static void off(Context c) {
        release(c, prefs(c).getString("folder", ""));
        prefs(c).edit().remove("folder").remove("folderName").remove("folderAt").remove("folderSum").remove("folderBad").commit();
    }
    private static void release(Context c, String tree) {
        if (!tree.isEmpty()) try { c.getContentResolver().releasePersistableUriPermission(Uri.parse(tree), RW); } catch (Exception ignored) { }
    }
    private static String name(Context c, Uri tree) {
        String id = DocumentsContract.getTreeDocumentId(tree); int i = id.indexOf(':');
        if ("com.android.externalstorage.documents".equals(tree.getAuthority()) && i > 0 && i < id.length() - 1) return id.substring(i + 1);     // "primary:Documents/Copies"
        String s = one(c.getContentResolver(), DocumentsContract.buildDocumentUriUsingTree(tree, id));
        return s.isEmpty() ? id : s;
    }
    private static String one(ContentResolver r, Uri u) {
        try (Cursor q = r.query(u, new String[]{Document.COLUMN_DISPLAY_NAME}, null, null, null)) { if (q != null && q.moveToFirst() && q.getString(0) != null) return q.getString(0); }
        catch (Exception ignored) { }
        return "";
    }
    private static String mark(Context c) {
        String m = prefs(c).getString("folderMark", "");
        if (m.isEmpty()) prefs(c).edit().putString("folderMark", m = Long.toString(1679616 + new java.security.SecureRandom().nextInt(58786560), 36)).commit();   // 5 letters and digits
        return m;
    }

    /** The copy of a day. Does nothing when no folder is chosen, or when nothing has changed since the last copy of the same day. */
    static synchronized void save(Context c, String day, String json) throws Exception {
        SharedPreferences p = prefs(c);
        if (!p.contains("folder") || !day.matches("\\d{4}-\\d{2}-\\d{2}")) return;
        byte[] b = json.getBytes(StandardCharsets.UTF_8); java.util.zip.CRC32 z = new java.util.zip.CRC32(); z.update(b);
        String sum = day + " " + b.length + " " + z.getValue();
        if (sum.equals(p.getString("folderSum", "")) && !p.getBoolean("folderBad", false)) return;
        try {
            write(c, Uri.parse(p.getString("folder", "")), day, b);
            p.edit().putString("folderSum", sum).putLong("folderAt", System.currentTimeMillis()).remove("folderBad").commit();
        } catch (Exception e) { p.edit().putBoolean("folderBad", true).commit(); throw e; }
    }
    private static void write(Context c, Uri tree, String day, byte[] b) throws Exception {
        ContentResolver r = c.getContentResolver(); String id = DocumentsContract.getTreeDocumentId(tree), end = "-" + mark(c), name = START + day + end + ".json";
        List<String[]> old = new ArrayList<>();                               // {day, document} of this installation
        try (Cursor q = r.query(DocumentsContract.buildChildDocumentsUriUsingTree(tree, id), new String[]{Document.COLUMN_DOCUMENT_ID, Document.COLUMN_DISPLAY_NAME}, null, null, null)) {
            if (q == null) throw new IOException("folder not found");
            while (q.moveToNext()) {
                String n = q.getString(1);
                if (n != null && n.startsWith(START) && n.startsWith(end, START.length() + 10)) old.add(new String[]{n.substring(START.length(), START.length() + 10), q.getString(0)});
            }
        }
        Uri u = DocumentsContract.createDocument(r, DocumentsContract.buildDocumentUriUsingTree(tree, id), "application/json", name);
        if (u == null) throw new IOException("file not made");
        try {
            try (OutputStream o = r.openOutputStream(u, "w")) { o.write(b); }
            if (length(r, u) != b.length) throw new IOException("file not complete");
        } catch (Exception e) { delete(r, u); throw e; }
        // Only now, with the new copy complete, the older one of this day goes, and those of days long ago.
        TreeSet<String> days = new TreeSet<>(Collections.reverseOrder()); days.add(day); for (String[] o : old) days.add(o[0]);
        while (days.size() > KEEP) days.pollLast();
        for (String[] o : old) if (o[0].equals(day) || !days.contains(o[0])) delete(r, DocumentsContract.buildDocumentUriUsingTree(tree, o[1]));
        if (!name.equals(one(r, u))) try { DocumentsContract.renameDocument(r, u, name); } catch (Exception ignored) { }        // it was "… (1)" next to the older one
    }
    private static long length(ContentResolver r, Uri u) throws IOException {
        long n = 0; byte[] b = new byte[65536]; int k;
        try (InputStream in = r.openInputStream(u)) { while ((k = in.read(b)) > 0) n += k; }
        return n;
    }
    private static void delete(ContentResolver r, Uri u) { try { DocumentsContract.deleteDocument(r, u); } catch (Exception ignored) { } }
}
