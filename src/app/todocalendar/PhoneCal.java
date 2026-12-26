package app.todocalendar;

import android.Manifest;
import android.content.ContentUris;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.provider.CalendarContract;
import android.provider.CalendarContract.Calendars;
import android.provider.CalendarContract.Events;
import android.provider.CalendarContract.Instances;

import org.json.JSONArray;
import org.json.JSONObject;

/** The phone's own calendars (Google Calendar and others). The app only reads them, only while the user has switched that on,
 *  and keeps nothing: the page asks for the months it shows. What to show is a choice for this phone alone, so it has its own
 *  file and is not in backups or the sync. */
final class PhoneCal {
    private static final int MAX = 3000;
    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("device", Context.MODE_PRIVATE); }
    static boolean allowed(Context c) { return c.checkSelfPermission(Manifest.permission.READ_CALENDAR) == PackageManager.PERMISSION_GRANTED; }
    private static boolean on(Context c) { return prefs(c).getBoolean("cal", false) && allowed(c); }
    private static String hex(int color) { return String.format("#%06x", color & 0xFFFFFF); }

    /** Switches one calendar, or with an empty id all of them. */
    static void show(Context c, String id, boolean on) { prefs(c).edit().putBoolean("cal" + (id == null ? "" : id), on).commit(); }

    /** { on, list: [{ id, name, color, on }] }. Off at first: calendars hidden in the calendar app, and Google's public holidays, which this app has itself. */
    static JSONObject info(Context c) throws Exception {
        JSONObject out = new JSONObject().put("on", on(c)); JSONArray list = new JSONArray(); out.put("list", list);
        if (!on(c)) return out;
        try (Cursor q = c.getContentResolver().query(Calendars.CONTENT_URI, new String[]{Calendars._ID, Calendars.CALENDAR_DISPLAY_NAME,
                Calendars.CALENDAR_COLOR, Calendars.VISIBLE, Calendars.OWNER_ACCOUNT}, null, null, Calendars._ID)) {
            while (q != null && q.moveToNext()) {
                String id = Long.toString(q.getLong(0)), owner = q.getString(4);
                boolean first = q.getInt(3) != 0 && (owner == null || !owner.contains("#holiday@"));
                list.put(new JSONObject().put("id", id).put("name", q.getString(1) == null ? "" : q.getString(1)).put("color", hex(q.getInt(2)))
                        .put("on", prefs(c).getBoolean("cal" + id, first)));
            }
        }
        return out;
    }

    /** What happens between the two times: [{ id, s, e, a: all day, f: does not take up time, t, p: place, c: color }]. All-day times are midnights in UTC. */
    static JSONArray read(Context c, long from, long to) throws Exception {
        JSONArray out = new JSONArray(), list = info(c).getJSONArray("list"); StringBuilder ids = new StringBuilder();
        for (int k = 0; k < list.length(); k++) if (list.getJSONObject(k).getBoolean("on")) ids.append(ids.length() > 0 ? "," : "").append(list.getJSONObject(k).getString("id"));
        if (ids.length() == 0) return out;
        Uri.Builder u = Instances.CONTENT_URI.buildUpon(); ContentUris.appendId(u, from); ContentUris.appendId(u, to);
        try (Cursor q = c.getContentResolver().query(u.build(), new String[]{Instances.EVENT_ID, Instances.BEGIN, Instances.END, Instances.ALL_DAY, Instances.AVAILABILITY,
                Instances.TITLE, Instances.EVENT_LOCATION, Instances.DISPLAY_COLOR, Instances.STATUS, Instances.SELF_ATTENDEE_STATUS},
                Instances.CALENDAR_ID + " IN (" + ids + ")", null, Instances.BEGIN)) {
            while (q != null && q.moveToNext() && out.length() < MAX) {
                if (q.getInt(8) == Events.STATUS_CANCELED || q.getInt(9) == CalendarContract.Attendees.ATTENDEE_STATUS_DECLINED) continue;
                JSONObject o = new JSONObject().put("id", Long.toString(q.getLong(0))).put("s", q.getLong(1)).put("e", q.getLong(2)).put("t", q.getString(5) == null ? "" : q.getString(5)).put("c", hex(q.getInt(7)));
                if (q.getInt(3) != 0) o.put("a", 1);
                if (q.getInt(4) == Events.AVAILABILITY_FREE) o.put("f", 1);
                if (q.getString(6) != null && !q.getString(6).trim().isEmpty()) o.put("p", q.getString(6).trim());
                out.put(o);
            }
        }
        return out;
    }

    /** The event in the phone's calendar app. */
    static Intent open(String event, long from, long to) {
        return new Intent(Intent.ACTION_VIEW, ContentUris.withAppendedId(Events.CONTENT_URI, Long.parseLong(event)))
                .putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, from).putExtra(CalendarContract.EXTRA_EVENT_END_TIME, to);
    }
}
