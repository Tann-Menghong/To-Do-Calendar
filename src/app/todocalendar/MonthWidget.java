package app.todocalendar;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.text.SpannableString;
import android.text.style.ForegroundColorSpan;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.time.format.TextStyle;
import java.util.Locale;

/** Home screen widget: a month with dots for the tasks, public holidays, the Khmer holy days and today. The arrows leaf through the months
 *  the page has worked out (last month to half a year ahead), a tap on the title comes back to this month, a tap on a day opens it in the app. */
public class MonthWidget extends AppWidgetProvider {
    private static final String LEAF = "app.todocalendar.LEAF";
    private static final int WHITE = 0xFFFFFFFF, FAINT = 0x80FFFFFF, YELLOW = 0xFFFFE3A0;

    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { render(c, m, ids); }
    @Override public void onReceive(Context c, Intent i) {
        if (!LEAF.equals(i.getAction())) { super.onReceive(c, i); return; }
        prefs(c).edit().putString("monthShown", i.getStringExtra("to") + " " + LocalDate.now()).commit();
        updateAll(c);
    }

    private static SharedPreferences prefs(Context c) { return ReminderReceiver.prefs(c); }
    private static int[] ids(Context c) { return AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c, MonthWidget.class)); }
    static boolean onHomeScreen(Context c) { try { return ids(c).length > 0; } catch (Exception e) { return false; } }
    static void updateAll(Context c) { int[] ids = ids(c); if (ids.length > 0) render(c, AppWidgetManager.getInstance(c), ids); }

    private static JSONObject stored(Context c) { try { return new JSONObject(prefs(c).getString("months", "{}")); } catch (Exception e) { return new JSONObject(); } }
    private static JSONObject month(JSONObject w, YearMonth m) {
        JSONArray a = w.optJSONArray("months");
        for (int k = 0; a != null && k < a.length(); k++) { JSONObject x = a.optJSONObject(k); if (x != null && m.toString().equals(x.optString("m"))) return x; }
        return null;
    }
    /** The month the user leafed to today, else this month. */
    private static YearMonth shown(Context c, LocalDate today) {
        try { String[] s = prefs(c).getString("monthShown", "").split(" "); if (s[1].equals(today.toString())) return YearMonth.parse(s[0]); } catch (Exception ignored) { }
        return YearMonth.from(today);
    }

    /** A task was finished outside the app: its dot turns pale at once. */
    static void finished(Context c, String day) {
        try {
            JSONObject w = stored(c), m = month(w, YearMonth.parse(day.substring(0, 7))); int k = Integer.parseInt(day.substring(8)) - 1;
            JSONArray o = m.getJSONArray("o"), f = m.getJSONArray("f");
            if (o.getInt(k) < 1) return;
            o.put(k, o.getInt(k) - 1); f.put(k, f.getInt(k) + 1);
            prefs(c).edit().putString("months", w.toString()).commit();
        } catch (Exception ignored) { }          // a day that is not in the widget
        updateAll(c);
    }

    private static PendingIntent leaf(Context c, int code, YearMonth to) {
        Intent i = new Intent(c, MonthWidget.class).setAction(LEAF).putExtra("to", to.toString());
        return PendingIntent.getBroadcast(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void render(Context c, AppWidgetManager m, int[] ids) { for (int id : ids) m.updateAppWidget(id, new Sheet(c).draw(m.getAppWidgetOptions(id))); }
    @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle size) { render(c, m, new int[]{id}); }

    /** The month as it is drawn on one widget. */
    private static final class Sheet {
        final Context c; final String pkg; final JSONObject w; final JSONArray nums; final LocalDate today = LocalDate.now(); final YearMonth now = YearMonth.from(today), ym; final JSONObject d;
        final Locale loc = Locale.getDefault();
        Sheet(Context c) {
            this.c = c; pkg = c.getPackageName(); w = stored(c); nums = w.optJSONArray("nums");
            YearMonth m = shown(c, today); if (month(w, m) == null) m = now;
            ym = m; d = month(w, m);                                         // null before the app was opened for the first time
        }

        RemoteViews draw(Bundle size) {
            RemoteViews v = new RemoteViews(pkg, R.layout.month);
            WidgetProvider.paint(c, v, R.id.m_bg);
            v.setTextViewText(R.id.m_title, d != null ? d.optString("t") : ym.format(DateTimeFormatter.ofPattern("LLLL yyyy", loc)));
            String sub = d == null || !d.has("o") ? c.getString(R.string.month_open) : d.optString("s");
            v.setTextViewText(R.id.m_sub, sub);
            v.setViewVisibility(R.id.m_sub, sub.isEmpty() ? View.GONE : View.VISIBLE);
            arrow(v, R.id.m_prev, 1, ym.minusMonths(1)); arrow(v, R.id.m_next, 2, ym.plusMonths(1));
            v.setOnClickPendingIntent(R.id.m_add, MainActivity.tap(c, 11, MainActivity.ACTION_ADD, null));
            PendingIntent open = MainActivity.tapDay(c, (ym.equals(now) ? today : ym.atDay(1)).toString());
            v.setOnClickPendingIntent(R.id.m_root, open);
            v.setOnClickPendingIntent(R.id.m_head, ym.equals(now) ? open : leaf(c, 3, now));

            JSONArray names = w.optJSONArray("wd"); int first = w.optInt("ws");
            int lead = (ym.atDay(1).getDayOfWeek().getValue() % 7 - first + 7) % 7, rows = (lead + ym.lengthOfMonth() + 6) / 7;
            v.removeAllViews(R.id.m_wd); v.removeAllViews(R.id.m_rows);
            for (int k = 0; k < 7; k++) {
                RemoteViews x = new RemoteViews(pkg, R.layout.month_name);
                x.setTextViewText(R.id.m_name, names != null ? names.optString(k) : DayOfWeek.of((first + k + 6) % 7 + 1).getDisplayName(TextStyle.NARROW, loc));
                v.addView(R.id.m_wd, x);
            }
            // the size on an upright screen; 74 is the height of everything above and below the days
            int high = size.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT), wide = size.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH);
            int layout = high > 0 && (high - 74) / rows < 38 || wide > 0 && wide < 290 ? R.layout.month_day_small : R.layout.month_day;
            for (int r = 0; r < rows; r++) {
                RemoteViews row = new RemoteViews(pkg, R.layout.month_row);
                for (int k = 0; k < 7; k++) row.addView(R.id.m_row, day(layout, r * 7 + k - lead + 1));
                v.addView(R.id.m_rows, row);
            }
            return v;
        }
        private void arrow(RemoteViews v, int id, int code, YearMonth to) {
            v.setViewVisibility(id, month(w, to) != null ? View.VISIBLE : View.INVISIBLE);
            v.setOnClickPendingIntent(id, leaf(c, code, to));
        }
        private String num(int n) { return nums != null && n <= 31 ? nums.optString(n - 1) : Integer.toString(n); }

        private RemoteViews day(int layout, int n) {
            RemoteViews x = new RemoteViews(pkg, layout);
            if (n < 1 || n > ym.lengthOfMonth()) return x;                   // an empty place before or after the month
            LocalDate k = ym.atDay(n); boolean isToday = k.equals(today);
            JSONArray o = d == null ? null : d.optJSONArray("o"), f = d == null ? null : d.optJSONArray("f");
            int open = o == null ? 0 : o.optInt(n - 1), done = f == null ? 0 : f.optInt(n - 1), a = Math.min(3, open), b = Math.min(3 - a, done), moon = flag(d, "q", n);
            x.setTextViewText(R.id.d_num, num(n));
            x.setTextColor(R.id.d_num, isToday ? WidgetProvider.accent(c) : flag(d, "h", n) > 0 ? YELLOW : WHITE);
            if (isToday) x.setInt(R.id.d_num, "setBackgroundResource", R.drawable.month_today);
            if (a + b > 0) {
                SpannableString s = new SpannableString("●●●".substring(0, a + b));
                if (b > 0) s.setSpan(new ForegroundColorSpan(FAINT), a, a + b, 0);
                x.setTextViewText(R.id.d_dots, s);
            }
            if (moon > 0) x.setTextViewText(R.id.d_moon, "◐●◑○".substring(moon - 1, moon));
            x.setContentDescription(R.id.d_cell, num(n) + " " + (d == null ? "" : d.optString("t")) + (open == 0 ? "" : ", " + w.optString(open == 1 ? "n1" : "nn").replace("{n}", num(open))));
            x.setOnClickPendingIntent(R.id.d_cell, MainActivity.tapDay(c, k.toString()));
            return x;
        }
    }
    /** One digit for each day of the month. */
    private static int flag(JSONObject d, String name, int n) {
        String s = d == null ? "" : d.optString(name);
        return n > s.length() ? 0 : Math.max(0, Math.min(4, s.charAt(n - 1) - '0'));
    }
}
