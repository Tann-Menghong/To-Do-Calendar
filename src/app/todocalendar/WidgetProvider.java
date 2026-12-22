package app.todocalendar;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.SystemClock;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONObject;

/** Home screen widget: the next task's countdown and today's list. */
public class WidgetProvider extends AppWidgetProvider {
    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { render(c, m, ids); }

    static void updateAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, WidgetProvider.class));
        if (ids.length > 0) render(c, m, ids);
    }

    private static void render(Context c, AppWidgetManager m, int[] ids) {
        JSONObject w;
        try { w = new JSONObject(ReminderReceiver.prefs(c).getString("widget", "{}")); } catch (Exception e) { w = new JSONObject(); }
        long now = System.currentTimeMillis();
        JSONObject pin = w.optJSONObject("pin");
        JSONObject next = pin != null && pin.optLong("at") > now ? pin : Countdown.next(w.optJSONArray("up"));

        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        v.setTextViewText(R.id.w_label, w.optString("label", "Next up"));
        if (next != null) {
            v.setTextViewText(R.id.w_title, next.optString("title"));
            v.setTextViewText(R.id.w_when, next.optString("when"));
            v.setViewVisibility(R.id.w_chrono, View.VISIBLE);
            v.setChronometer(R.id.w_chrono, SystemClock.elapsedRealtime() + (next.optLong("at") - now), null, true);
            v.setChronometerCountDown(R.id.w_chrono, true);
            // without the countdown notification nothing else moves the widget on when this item is due
            Intent adv = new Intent(c, ReminderReceiver.class).setAction(ReminderReceiver.ADVANCE);
            PendingIntent pi = PendingIntent.getBroadcast(c, 8, adv, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            ReminderReceiver.setAlarm(c, next.optLong("at") + 1000, pi, false);
        } else {
            v.setTextViewText(R.id.w_title, w.optString("empty", "All clear"));
            v.setTextViewText(R.id.w_when, "");
            v.setViewVisibility(R.id.w_chrono, View.GONE);
        }
        v.setTextViewText(R.id.w_today, w.optString("today", ""));
        String late = w.optString("late", "");
        v.setTextViewText(R.id.w_late, late);
        v.setViewVisibility(R.id.w_late, late.isEmpty() ? View.GONE : View.VISIBLE);

        Intent open = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        v.setOnClickPendingIntent(R.id.w_root, PendingIntent.getActivity(c, 10, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        Intent add = new Intent(c, MainActivity.class).setAction(MainActivity.ACTION_ADD).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        v.setOnClickPendingIntent(R.id.w_add, PendingIntent.getActivity(c, 11, add, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        for (int id : ids) m.updateAppWidget(id, v);
    }
}
