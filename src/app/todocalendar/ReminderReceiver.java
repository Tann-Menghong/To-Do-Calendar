package app.todocalendar;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.time.LocalDateTime;
import java.time.ZoneId;

/** Schedules and shows reminders; handles Done/Snooze from notifications; re-arms after reboot. */
public class ReminderReceiver extends BroadcastReceiver {
    static final String REMIND = "app.todocalendar.REMIND", DONE = "app.todocalendar.DONE", SNOOZE = "app.todocalendar.SNOOZE",
            ADVANCE = "app.todocalendar.ADVANCE", FOCUS = "app.todocalendar.FOCUS";
    static final String CH_REMIND = "reminders", CH_ALARM = "alarms2", CH_SUMMARY = "summary", CH_FOCUS = "focus";
    static final int MAX_NAGS = 12;

    /** Off the main thread: after a restart or a clock change there can be hundreds of alarms to set, and that froze the app. */
    @Override
    public void onReceive(Context ctx, Intent i) {
        Context c = ctx.getApplicationContext();
        PendingResult pr = goAsync();
        new Thread(() -> { try { handle(c, i); } catch (Exception ignored) { } finally { if (pr != null) pr.finish(); } }, "reminders").start();
    }
    private static void handle(Context c, Intent i) {
        String a = i.getAction() == null ? "" : i.getAction();
        switch (a) {
            case REMIND: fire(c, i); break;
            case DONE: done(c, i); break;
            case SNOOZE: snooze(c, i, i.getIntExtra("min", 10)); break;
            case ADVANCE: Countdown.refresh(c); WidgetProvider.updateAll(c); MonthWidget.updateAll(c); WidgetProvider.newDay(c); break;
            case FOCUS: showFocus(c, i.getStringExtra("title"), i.getStringExtra("text")); break;
            default: // boot, app update, clock or time-zone change
                arm(c);
                Countdown.refresh(c); WidgetProvider.updateAll(c); MonthWidget.updateAll(c);
        }
    }

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("todo", Context.MODE_PRIVATE); }

    static void channels(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        NotificationChannel r = new NotificationChannel(CH_REMIND, "Task reminders", NotificationManager.IMPORTANCE_HIGH);
        r.enableVibration(true);
        nm.createNotificationChannel(r);
        NotificationChannel al = new NotificationChannel(CH_ALARM, "Alarms", NotificationManager.IMPORTANCE_HIGH);
        al.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM),
                new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
        al.enableVibration(true);
        al.setVibrationPattern(new long[]{0, 600, 400, 600, 400, 600});
        nm.createNotificationChannel(al);
        nm.createNotificationChannel(new NotificationChannel(CH_SUMMARY, "Morning summary", NotificationManager.IMPORTANCE_DEFAULT));
        nm.createNotificationChannel(new NotificationChannel(CH_FOCUS, "Focus timer", NotificationManager.IMPORTANCE_HIGH));
    }

    static PendingIntent bcast(Context c, String action, String key, JSONObject extras, int code) {
        Intent i = new Intent(c, ReminderReceiver.class).setAction(action).setData(Uri.parse("todo://" + action.substring(action.lastIndexOf('.') + 1) + "/" + Uri.encode(key)));
        if (extras != null) i.putExtra("json", extras.toString());
        return PendingIntent.getBroadcast(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static long timeOf(JSONObject o) {
        if (o.has("abs")) return o.optLong("abs");
        try {
            String local = o.getString("local");
            long base = LocalDateTime.parse(local).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
            return base - o.optLong("before", 0) * 60000L;
        } catch (Exception e) { return o.optLong("at", 0); }
    }

    static void setAlarm(Context c, long at, PendingIntent pi, boolean alarmClock) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        boolean exact = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
        try {
            if (alarmClock && exact) am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, null), pi);
            else if (exact) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
            else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
        } catch (SecurityException e) { am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi); }
    }

    /** json: {items:[...], open:[...], labels:{...}} from the page. Replaces every alarm set last time. */
    static void schedule(Context c, String json) {
        synchronized (ReminderReceiver.class) {
            try { prefs(c).edit().putString("reminders", json).putString("labels", String.valueOf(new JSONObject(json).optJSONObject("labels"))).commit(); }
            catch (Exception e) { return; }
        }
        BG.execute(() -> { arm(c); tidy(c, json); });
    }
    private static final java.util.concurrent.ExecutorService BG = java.util.concurrent.Executors.newSingleThreadExecutor();
    /** What this process has set: key -> time and content. Only the differences go to Android. A forced stop clears the alarms and this map together. */
    private static final java.util.HashMap<String, String> ARMED = new java.util.HashMap<>();
    private static synchronized void arm(Context c) {
        SharedPreferences p = prefs(c);
        AlarmManager am = c.getSystemService(AlarmManager.class);
        java.util.Set<String> old = new java.util.HashSet<>(java.util.Arrays.asList(p.getString("reminderKeys", "").split("\n")));
        StringBuilder keys = new StringBuilder();
        boolean exact = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
        try {
            JSONObject root = new JSONObject(p.getString("reminders", "{}"));
            JSONArray items = root.optJSONArray("items");
            long now = System.currentTimeMillis();
            int n = 0;
            if (items != null) for (int k = 0; k < items.length() && n < 400; k++) {
                JSONObject o = items.getJSONObject(k);
                long at = timeOf(o);
                if (at <= now) continue;
                String key = o.getString("key");
                String sig = at + (exact ? " " : "~") + o;
                if (!sig.equals(ARMED.get(key))) { setAlarm(c, at, bcast(c, REMIND, key, o, 0), o.optBoolean("alarm")); ARMED.put(key, sig); }
                keys.append(key).append('\n'); n++; old.remove(key);
            }
        } catch (Exception ignored) { }
        for (String key : old) if (!key.isEmpty()) { am.cancel(bcast(c, REMIND, key, null, 0)); ARMED.remove(key); }
        p.edit().putString("reminderKeys", keys.toString()).commit();
    }

    static JSONObject labels(Context c) {
        try { return new JSONObject(prefs(c).getString("labels", "{}")); } catch (Exception e) { return new JSONObject(); }
    }
    private static JSONObject extras(Intent i) {
        try { return new JSONObject(i.getStringExtra("json")); } catch (Exception e) { return new JSONObject(); }
    }
    static int nid(String key) { return 1000 + (key.hashCode() & 0x3fffffff); }
    private static String base(String key) { int h = key.indexOf('#'); return h < 0 ? key : key.substring(0, h); }

    private static void fire(Context c, Intent i) {
        JSONObject o = extras(i);
        show(c, o);
        int nag = o.optInt("nag"), count = o.optInt("n");
        if (nag > 0 && count < MAX_NAGS && !"summary".equals(o.optString("kind"))) {
            try {
                JSONObject next = new JSONObject(o.toString());
                next.put("n", count + 1);
                setAlarm(c, System.currentTimeMillis() + nag * 60000L, bcast(c, REMIND, base(o.optString("key")) + "#nag", next, 0), false);
            } catch (Exception ignored) { }
        }
    }

    static void show(Context c, JSONObject o) {
        channels(c);
        String key = o.optString("key", "x"), kind = o.optString("kind", "task");
        boolean alarm = o.optBoolean("alarm");
        int id = nid(base(key));
        JSONObject lab = labels(c);
        boolean own = "task".equals(kind) || "event".equals(kind);          // a task or a countdown: a tap opens it
        Notification.Builder b = new Notification.Builder(c, "summary".equals(kind) ? CH_SUMMARY : alarm ? CH_ALARM : CH_REMIND)
                .setSmallIcon(R.drawable.ic_notif)
                .setColor(0xFFD63A22)
                .setContentTitle(o.optString("title", lab.optString("app", "To-do Calendar")))
                .setContentText(o.optString("text"))
                .setStyle(new Notification.BigTextStyle().bigText(o.optString("text")))
                .setCategory(alarm ? Notification.CATEGORY_ALARM : Notification.CATEGORY_REMINDER)
                .setAutoCancel(true)
                .setContentIntent(MainActivity.tap(c, id, "summary".equals(kind) ? MainActivity.ACTION_TODAY : null, own ? o : null));
        if ("task".equals(kind)) {
            JSONObject x = new JSONObject();
            try { x.put("key", key); x.put("id", o.optString("id")); x.put("occ", o.optString("occ")); x.put("title", o.optString("title")); x.put("text", o.optString("text"));
                  x.put("alarm", alarm); x.put("nag", o.optInt("nag")); } catch (Exception ignored) { }
            int sn = lab.optInt("snoozeMin", 10);
            b.addAction(new Notification.Action.Builder(null, lab.optString("done", "Done"), bcast(c, DONE, key, x, 1)).build());
            b.addAction(new Notification.Action.Builder(null, lab.optString("snooze", sn + " min"), snoozePi(c, key, x, sn)).build());
            b.addAction(new Notification.Action.Builder(null, lab.optString("hour", "1 hour"), snoozePi(c, key + "#h", x, 60)).build());
        }
        if (alarm) {
            Intent full = new Intent(c, AlarmActivity.class).putExtra("json", o.toString()).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_USER_ACTION);
            b.setFullScreenIntent(PendingIntent.getActivity(c, id + 1, full, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE), true);
            b.setOngoing(true);
        }
        try { c.getSystemService(NotificationManager.class).notify(id, b.build()); } catch (SecurityException ignored) { }
        if (own) shown(c, base(key), true);
    }
    private static PendingIntent snoozePi(Context c, String key, JSONObject x, int min) {
        Intent i = new Intent(c, ReminderReceiver.class).setAction(SNOOZE).setData(Uri.parse("todo://SNOOZE/" + Uri.encode(key) + "/" + min))
                .putExtra("json", x.toString()).putExtra("min", min);
        return PendingIntent.getBroadcast(c, 2, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /* ---------- actions from the notification ---------- */
    static void done(Context c, Intent i) {
        JSONObject o = extras(i);
        String key = o.optString("key");
        clear(c, key);
        inbox(c, "done", o.optString("id"), o.optString("occ"), System.currentTimeMillis());
        dropStored(c, o.optString("id"), o.optString("occ"));
        WidgetProvider.drop(c, o.optString("id"), o.optString("occ"));
        if (o.optBoolean("widget")) new android.os.Handler(android.os.Looper.getMainLooper()).post(() -> Toast.makeText(c, "\u2713 " + o.optString("title"), Toast.LENGTH_SHORT).show());
    }
    static void snooze(Context c, Intent i, int min) {
        JSONObject o = extras(i);
        String key = o.optString("key");
        clear(c, key);
        long at = System.currentTimeMillis() + min * 60000L;
        try {
            JSONObject x = new JSONObject(o.toString());
            x.put("key", o.optString("id") + "@" + o.optString("occ") + "#s"); x.put("kind", "task"); x.remove("n");
            x.put("abs", at); keepStored(c, x);
            setAlarm(c, at, bcast(c, REMIND, x.getString("key"), x, 0), o.optBoolean("alarm"));
        } catch (Exception ignored) { }
        inbox(c, "snooze", o.optString("id"), o.optString("occ"), at);
    }
    /** A snooze joins the stored reminders, so a restart or a clock change before the app is opened does not lose it. */
    private static synchronized void keepStored(Context c, JSONObject x) throws Exception {
        JSONObject root = new JSONObject(prefs(c).getString("reminders", "{}"));
        JSONArray items = root.optJSONArray("items"), keep = new JSONArray();
        keep.put(x);
        for (int k = 0; items != null && k < items.length(); k++) if (!x.getString("key").equals(items.getJSONObject(k).optString("key"))) keep.put(items.getJSONObject(k));
        root.put("items", keep);
        prefs(c).edit().putString("reminders", root.toString()).putString("reminderKeys", prefs(c).getString("reminderKeys", "") + x.getString("key") + "\n").commit();
        ARMED.remove(x.getString("key"));
    }
    /** Cancels the notification and any keep-reminding alarm for this task. */
    static void clear(Context c, String key) {
        c.getSystemService(NotificationManager.class).cancel(nid(base(key)));
        c.getSystemService(AlarmManager.class).cancel(bcast(c, REMIND, base(key) + "#nag", null, 0));
        shown(c, base(key), false);
    }
    private static final Object SHOWN = new Object();
    /** The tasks (id@day) that were reminded of, newest last, until they are cleared. */
    private static void shown(Context c, String base, boolean on) {
        synchronized (SHOWN) {
            java.util.ArrayList<String> l = shown(c);
            boolean had = l.remove(base);
            if (on) l.add(base); else if (!had) return;
            while (l.size() > 200) l.remove(0);
            prefs(c).edit().putString("shown", String.join("\n", l)).commit();
        }
    }
    private static java.util.ArrayList<String> shown(Context c) {
        java.util.ArrayList<String> l = new java.util.ArrayList<>();
        for (String k : prefs(c).getString("shown", "").split("\n")) if (!k.isEmpty()) l.add(k);
        return l;
    }
    /** Completed, moved or deleted in the app: the notification goes, and so does "keep reminding". The page lists what still waits. */
    private static void tidy(Context c, String json) {
        java.util.ArrayList<String> l = shown(c);
        if (l.isEmpty()) return;
        try {
            JSONObject root = new JSONObject(json);
            JSONArray open = root.optJSONArray("open"), items = root.optJSONArray("items");
            if (open == null) return;
            java.util.HashSet<String> keep = new java.util.HashSet<>();
            for (int k = 0; k < open.length(); k++) keep.add(open.getString(k));
            long now = System.currentTimeMillis();                    // rang while this list was on its way: not in "open" yet
            for (int k = 0; items != null && k < items.length(); k++) if (timeOf(items.getJSONObject(k)) <= now) keep.add(base(items.getJSONObject(k).optString("key")));
            for (String key : l) if (!keep.contains(key)) clear(c, key);
        } catch (Exception ignored) { }
    }
    private static final Object INBOX = new Object();            // its own lock: the page reads the inbox while it starts and must not wait for the alarms
    private static void inbox(Context c, String action, String id, String occ, long at) {
        synchronized (INBOX) { try {
            JSONArray a = new JSONArray(prefs(c).getString("inbox", "[]"));
            JSONObject o = new JSONObject();
            o.put("a", action); o.put("id", id); o.put("occ", occ); o.put("at", at);
            a.put(o);
            prefs(c).edit().putString("inbox", a.toString()).commit();
        } catch (Exception ignored) { } }
    }
    static String takeInbox(Context c) {
        synchronized (INBOX) {
            String s = prefs(c).getString("inbox", "[]");
            if (!"[]".equals(s)) prefs(c).edit().putString("inbox", "[]").commit();
            return s;
        }
    }
    /** After Done from a notification, other reminders of that occurrence must not ring, even after a reboot. */
    private static synchronized void dropStored(Context c, String id, String occ) {
        try {
            JSONObject root = new JSONObject(prefs(c).getString("reminders", "{}"));
            JSONArray items = root.optJSONArray("items"), keep = new JSONArray();
            AlarmManager am = c.getSystemService(AlarmManager.class);
            if (items == null) return;
            for (int k = 0; k < items.length(); k++) {
                JSONObject o = items.getJSONObject(k);
                if (id.equals(o.optString("id")) && occ.equals(o.optString("occ"))) { am.cancel(bcast(c, REMIND, o.optString("key"), null, 0)); ARMED.remove(o.optString("key")); }
                else keep.put(o);
            }
            root.put("items", keep);
            prefs(c).edit().putString("reminders", root.toString()).commit();
        } catch (Exception ignored) { }
    }

    /* ---------- test reminder and focus timer ---------- */
    static void test(Context c, String title, String text) {
        try {
            JSONObject o = new JSONObject();
            o.put("key", "test@0#0"); o.put("id", "test"); o.put("occ", "0"); o.put("title", title); o.put("text", text); o.put("kind", "test");
            setAlarm(c, System.currentTimeMillis() + 5000, bcast(c, REMIND, "test", o, 0), false);
        } catch (Exception ignored) { }
    }
    static void focus(Context c, long at, String title, String text) {
        Intent i = new Intent(c, ReminderReceiver.class).setAction(FOCUS).putExtra("title", title).putExtra("text", text);
        PendingIntent pi = PendingIntent.getBroadcast(c, 3, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        AlarmManager am = c.getSystemService(AlarmManager.class);
        am.cancel(pi);
        if (at > System.currentTimeMillis()) setAlarm(c, at, pi, false);
    }
    private static void showFocus(Context c, String title, String text) {
        channels(c);
        Notification n = new Notification.Builder(c, CH_FOCUS).setSmallIcon(R.drawable.ic_notif).setColor(0xFFD63A22)
                .setContentTitle(title).setContentText(text).setAutoCancel(true)
                .setContentIntent(MainActivity.tap(c, 4, null, null)).build();
        try { c.getSystemService(NotificationManager.class).notify(7003, n); } catch (SecurityException ignored) { }
    }
}
