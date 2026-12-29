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

/** Home screen widget: the next task's countdown and today's list. The boxes tick tasks off, a tap on a task opens it. */
public class WidgetProvider extends AppWidgetProvider {
    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { render(c, m, ids); }

    /** The page sends a week of days ({k, rows, late, n}); this is the one for today. */
    private static JSONObject today(JSONObject w) {
        JSONArray days = w.optJSONArray("days");
        if (days == null || days.length() == 0) return w;
        String k = java.time.LocalDate.now().toString(); JSONObject best = days.optJSONObject(0);
        for (int i = 0; i < days.length(); i++) { JSONObject d = days.optJSONObject(i); if (d != null && d.optString("k").compareTo(k) <= 0) best = d; }
        return best == null ? w : best;
    }
    static JSONObject stored(Context c) {
        try { return new JSONObject(ReminderReceiver.prefs(c).getString("widget", "{}")); } catch (Exception e) { return new JSONObject(); }
    }
    /** The colour chosen in the app. */
    static int accent(Context c) {
        try { return android.graphics.Color.parseColor(stored(c).getString("color")); } catch (Exception e) { return VERMILION; }
    }
    private static final int VERMILION = 0xFFD63A22;                                 // widget_bg has this colour already
    static void paint(Context c, RemoteViews v, int bg) { if (accent(c) != VERMILION) v.setInt(bg, "setColorFilter", accent(c)); }
    /** Just after midnight the widget shows the new day and the app icon its overdue count. */
    static void newDay(Context c) {
        String k = java.time.LocalDate.now().toString();
        if (k.equals(ReminderReceiver.prefs(c).getString("badgeDay", ""))) return;
        ReminderReceiver.prefs(c).edit().putString("badgeDay", k).commit();
        JSONObject w = stored(c), d = today(w);
        if (w.optBoolean("badge")) Countdown.badge(c, d.optInt("n"), d.optString("late"));
    }
    private static void atMidnight(Context c) {
        long at = java.time.LocalDate.now().plusDays(1).atStartOfDay(java.time.ZoneId.systemDefault()).toInstant().toEpochMilli() + 3000;
        Intent adv = new Intent(c, ReminderReceiver.class).setAction(ReminderReceiver.ADVANCE);
        ReminderReceiver.setAlarm(c, at, PendingIntent.getBroadcast(c, 9, adv, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE), false);
    }

    static void updateAll(Context c) {
        atMidnight(c);
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, WidgetProvider.class));
        if (ids.length > 0) render(c, m, ids);
    }

    /** A task was ticked outside the app: take it off the widget and the countdown now; the app catches up when it opens. */
    static synchronized void drop(Context c, String id, String occ) {
        try {
            JSONObject w = new JSONObject(ReminderReceiver.prefs(c).getString("widget", "{}"));
            if (w.has("up")) w.put("up", without(w.optJSONArray("up"), id, occ));
            JSONArray days = w.optJSONArray("days");
            for (int k = 0; days != null && k < days.length(); k++) { JSONObject d = days.getJSONObject(k); d.put("rows", without(d.optJSONArray("rows"), id, occ)); }
            JSONObject pin = w.optJSONObject("pin");
            if (pin != null && id.equals(pin.optString("id")) && occ.equals(pin.optString("occ"))) w.remove("pin");
            JSONArray cd = without(new JSONArray(ReminderReceiver.prefs(c).getString("countdown", "[]")), id, occ);
            ReminderReceiver.prefs(c).edit().putString("widget", w.toString()).putString("countdown", cd.toString()).commit();
        } catch (Exception ignored) { }
        Countdown.refresh(c);
        updateAll(c);
        MonthWidget.finished(c, occ);
    }
    private static JSONArray without(JSONArray a, String id, String occ) {
        JSONArray out = new JSONArray();
        for (int k = 0; a != null && k < a.length(); k++) {
            JSONObject o = a.optJSONObject(k);
            if (o != null && !(id.equals(o.optString("id")) && occ.equals(o.optString("occ")))) out.put(o);
        }
        return out;
    }

    /** The next moment a full day more has passed since the start. */
    private static long nextDay(long start, long now) {
        java.time.ZoneId z = java.time.ZoneId.systemDefault();
        java.time.ZonedDateTime at = java.time.Instant.ofEpochMilli(start).atZone(z);
        return at.plusDays(java.time.temporal.ChronoUnit.DAYS.between(at, java.time.Instant.ofEpochMilli(now).atZone(z)) + 1).toInstant().toEpochMilli();
    }

    private static void render(Context c, AppWidgetManager m, int[] ids) {
        JSONObject w = stored(c), day = today(w);
        long now = System.currentTimeMillis();
        JSONObject pin = w.optJSONObject("pin");
        boolean up = pin != null && pin.has("since") && pin.optLong("at") <= now;                    // the big countdown of the app counts up
        JSONObject next = pin != null && (up || pin.optLong("at") > now) ? pin : Countdown.next(w.optJSONArray("up"));

        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        paint(c, v, R.id.w_bg);
        v.setTextViewText(R.id.w_label, up ? pin.optString("up") : w.optString("label", "Next up"));
        if (next != null) {
            v.setTextViewText(R.id.w_title, next.optString("title"));
            v.setTextViewText(R.id.w_when, next.optString(up ? "since" : "when"));
            String days = Countdown.days(w.optJSONObject("count"), next, up);
            v.setTextViewText(R.id.w_days, days == null ? "" : days);
            v.setViewVisibility(R.id.w_days, days == null ? View.GONE : View.VISIBLE);
            v.setViewVisibility(R.id.w_chrono, days == null ? View.VISIBLE : View.GONE);
            v.setChronometer(R.id.w_chrono, SystemClock.elapsedRealtime() + (next.optLong(up ? "start" : "at") - now), null, days == null);
            v.setChronometerCountDown(R.id.w_chrono, !up);
            // without the countdown notification nothing else moves the widget on when this item is due
            Intent adv = new Intent(c, ReminderReceiver.class).setAction(ReminderReceiver.ADVANCE);
            PendingIntent pi = PendingIntent.getBroadcast(c, 8, adv, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            ReminderReceiver.setAlarm(c, (up ? nextDay(next.optLong("start"), now) : next.optLong("at")) + 1000, pi, false);
        } else {
            v.setTextViewText(R.id.w_title, w.optString("empty", "All clear"));
            v.setTextViewText(R.id.w_when, "");
            v.setViewVisibility(R.id.w_chrono, View.GONE);
            v.setViewVisibility(R.id.w_days, View.GONE);
        }
        for (int part : new int[]{R.id.w_title, R.id.w_chrono, R.id.w_days, R.id.w_when}) v.setOnClickPendingIntent(part, MainActivity.tap(c, 13, null, next));
        JSONArray rows = day.optJSONArray("rows");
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
            r.setOnClickPendingIntent(R.id.r_row, MainActivity.tap(c, 13, null, o));
            v.addView(R.id.w_rows, r);
        }
        boolean any = rows != null && rows.length() > 0;
        v.setViewVisibility(R.id.w_rows, any ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.w_today, any ? View.GONE : View.VISIBLE);
        v.setTextViewText(R.id.w_today, rows != null ? w.optString("clear", "") : w.optString("today", ""));
        String late = day.optString("late", "");
        v.setTextViewText(R.id.w_late, late);
        v.setViewVisibility(R.id.w_late, late.isEmpty() ? View.GONE : View.VISIBLE);

        v.setOnClickPendingIntent(R.id.w_root, MainActivity.tap(c, 10, null, null));
        v.setOnClickPendingIntent(R.id.w_add, MainActivity.tap(c, 11, MainActivity.ACTION_ADD, null));
        for (int id : ids) m.updateAppWidget(id, v);
    }
}
