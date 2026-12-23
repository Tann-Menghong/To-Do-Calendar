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

import org.json.JSONArray;
import org.json.JSONObject;

/** Home screen widget: the next task's countdown and today's list, with boxes to tick tasks off. */
public class WidgetProvider extends AppWidgetProvider {
    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { render(c, m, ids); }

    static void updateAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, WidgetProvider.class));
        if (ids.length > 0) render(c, m, ids);
    }

    /** A task was ticked outside the app: take it off the widget and the countdown now; the app catches up when it opens. */
    static synchronized void drop(Context c, String id, String occ) {
        try {
            JSONObject w = new JSONObject(ReminderReceiver.prefs(c).getString("widget", "{}"));
            for (String list : new String[]{"rows", "up"}) if (w.has(list)) w.put(list, without(w.optJSONArray(list), id, occ));
            JSONObject pin = w.optJSONObject("pin");
            if (pin != null && id.equals(pin.optString("id")) && occ.equals(pin.optString("occ"))) w.remove("pin");
            JSONArray cd = without(new JSONArray(ReminderReceiver.prefs(c).getString("countdown", "[]")), id, occ);
            ReminderReceiver.prefs(c).edit().putString("widget", w.toString()).putString("countdown", cd.toString()).commit();
        } catch (Exception ignored) { }
        Countdown.refresh(c);
        updateAll(c);
    }
    private static JSONArray without(JSONArray a, String id, String occ) {
        JSONArray out = new JSONArray();
        for (int k = 0; a != null && k < a.length(); k++) {
            JSONObject o = a.optJSONObject(k);
            if (o != null && !(id.equals(o.optString("id")) && occ.equals(o.optString("occ")))) out.put(o);
        }
        return out;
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
        JSONArray rows = w.optJSONArray("rows");
        v.removeAllViews(R.id.w_rows);
        for (int k = 0; rows != null && k < rows.length() && k < 8; k++) {
            JSONObject o = rows.optJSONObject(k);
            if (o == null) continue;
            RemoteViews r = new RemoteViews(c.getPackageName(), R.layout.widget_row);
            r.setTextViewText(R.id.r_title, o.optString("title"));
            r.setTextViewText(R.id.r_time, o.optString("time"));
            r.setTextColor(R.id.r_time, o.optBoolean("late") ? 0xFFFFE3A0 : 0xCCFFFFFF);
            r.setContentDescription(R.id.r_box, ReminderReceiver.labels(c).optString("done", "Done") + ": " + o.optString("title"));
            JSONObject x = new JSONObject();
            try { x.put("key", o.optString("key")); x.put("id", o.optString("id")); x.put("occ", o.optString("occ")); x.put("title", o.optString("title")); x.put("widget", true); } catch (Exception ignored) { }
            r.setOnClickPendingIntent(R.id.r_box, ReminderReceiver.bcast(c, ReminderReceiver.DONE, "w/" + o.optString("key"), x, 3));
            v.addView(R.id.w_rows, r);
        }
        boolean any = rows != null && rows.length() > 0;
        v.setViewVisibility(R.id.w_rows, any ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.w_today, any ? View.GONE : View.VISIBLE);
        v.setTextViewText(R.id.w_today, rows != null ? w.optString("clear", "") : w.optString("today", ""));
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
