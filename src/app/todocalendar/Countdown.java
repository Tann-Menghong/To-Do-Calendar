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
        Intent open = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        Notification n = new Notification.Builder(c, CH)
                .setSmallIcon(R.drawable.ic_notif).setColor(0xFFD63A22)
                .setContentTitle(o.optString("title")).setContentText(o.optString("when"))
                .setWhen(at).setShowWhen(true).setUsesChronometer(true).setChronometerCountDown(true)
                .setOngoing(true).setOnlyAlertOnce(true)
                .setContentIntent(PendingIntent.getActivity(c, 5, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE))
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
        Intent open = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        Notification b = new Notification.Builder(c, CH_BADGE).setSmallIcon(R.drawable.ic_notif).setColor(0xFFD63A22)
                .setContentTitle(text).setNumber(n).setOnlyAlertOnce(true).setBadgeIconType(Notification.BADGE_ICON_SMALL)
                .setContentIntent(PendingIntent.getActivity(c, 7, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE))
                .build();
        try { nm.notify(BADGE_ID, b); } catch (SecurityException ignored) { }
    }
}
