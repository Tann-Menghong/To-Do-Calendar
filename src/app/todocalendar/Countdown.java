package app.todocalendar;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;

import org.json.JSONArray;
import org.json.JSONObject;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.Locale;

/** The live countdown in the notification bar, and the overdue count on the app icon. */
final class Countdown {
    static final String CH = "countdown", CH_BADGE = "badge";
    static final int ID = 7001, BADGE_ID = 7002;

    /** The first item in the list that is still in the future, or null. */
    static JSONObject next(JSONArray list) {
        long now = System.currentTimeMillis();
        if (list != null) for (int k = 0; k < list.length(); k++) {
            JSONObject o = list.optJSONObject(k);
            if (o != null && o.optLong("at") > now) return o;
        }
        return null;
    }

    /**
     * Whole days in place of the running clock, or null for the clock. For an item two or more days away; for a countdown without a
     * time ("day") also "Tomorrow" and "Today". up: it counts up from "start". This text changes at midnight, or for up at the time of the start.
     */
    static String days(JSONObject words, JSONObject o, boolean up) {
        if (words == null) return null;
        ZoneId z = ZoneId.systemDefault();
        if (up) {
            long n = ChronoUnit.DAYS.between(Instant.ofEpochMilli(o.optLong("start")).atZone(z).toLocalDateTime(), LocalDateTime.now(z));
            return n < 1 ? null : count(words, n);
        }
        long n = ChronoUnit.DAYS.between(LocalDate.now(z), Instant.ofEpochMilli(o.optLong("at")).atZone(z).toLocalDate());
        if (n > 1) return count(words, n);
        return !o.optBoolean("day") ? null : words.optString(n == 1 ? "tomorrow" : "today");
    }
    private static String count(JSONObject words, long n) {
        StringBuilder s = new StringBuilder(String.format(Locale.US, "%,d", n));
        if (words.optBoolean("kh")) for (int k = 0; k < s.length(); k++) if (Character.isDigit(s.charAt(k))) s.setCharAt(k, (char) (s.charAt(k) - '0' + 0x17E0));
        return words.optString(n == 1 ? "day" : "days", "{n}").replace("{n}", s);
    }

    static void refresh(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        JSONArray list;
        try { list = new JSONArray(ReminderReceiver.prefs(c).getString("countdown", "[]")); } catch (Exception e) { list = null; }
        JSONObject o = next(list);
        if (o == null) { nm.cancel(ID); return; }
        NotificationChannel ch = new NotificationChannel(CH, "Countdown", NotificationManager.IMPORTANCE_LOW);
        ch.setShowBadge(false);
        nm.createNotificationChannel(ch);
        long at = o.optLong("at");
        String days = days(WidgetProvider.stored(c).optJSONObject("count"), o, false);
        Notification n = new Notification.Builder(c, CH)
                .setSmallIcon(R.drawable.ic_notif).setColor(0xFFD63A22)
                .setContentTitle(o.optString("title")).setContentText(o.optString("when"))
                .setWhen(at).setShowWhen(days == null).setUsesChronometer(days == null).setChronometerCountDown(days == null).setSubText(days)
                .setOngoing(true).setOnlyAlertOnce(true)
                .setContentIntent(MainActivity.tap(c, 5, null, o))
                .build();
        try { nm.notify(ID, n); } catch (SecurityException ignored) { }
        // move on to the next item when this one is due
        Intent adv = new Intent(c, ReminderReceiver.class).setAction(ReminderReceiver.ADVANCE);
        PendingIntent pi = PendingIntent.getBroadcast(c, 6, adv, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        c.getSystemService(AlarmManager.class).cancel(pi);
        ReminderReceiver.setAlarm(c, at + 1000, pi, false);
    }

    static void badge(Context c, int n, String text) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (n <= 0) { nm.cancel(BADGE_ID); return; }
        NotificationChannel ch = new NotificationChannel(CH_BADGE, "Overdue count", NotificationManager.IMPORTANCE_MIN);
        ch.setShowBadge(true);
        nm.createNotificationChannel(ch);
        Notification b = new Notification.Builder(c, CH_BADGE).setSmallIcon(R.drawable.ic_notif).setColor(0xFFD63A22)
                .setContentTitle(text).setNumber(n).setOnlyAlertOnce(true).setBadgeIconType(Notification.BADGE_ICON_SMALL)
                .setContentIntent(MainActivity.tap(c, 7, MainActivity.ACTION_TODAY, null))
                .build();
        try { nm.notify(BADGE_ID, b); } catch (SecurityException ignored) { }
    }
}
