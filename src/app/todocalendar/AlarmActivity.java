package app.todocalendar;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.media.AudioAttributes;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

/** Full-screen alarm for tasks marked "alarm style": rings until Done, Snooze or Dismiss. */
public class AlarmActivity extends Activity {
    private Ringtone tone;
    private Vibrator vib;
    private JSONObject o;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
            KeyguardManager km = getSystemService(KeyguardManager.class);
            if (km != null) km.requestDismissKeyguard(this, null);
        } else {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        try { o = new JSONObject(getIntent().getStringExtra("json")); } catch (Exception e) { o = new JSONObject(); }
        JSONObject lab = ReminderReceiver.labels(this);
        int red = 0xFFD63A22;
        getWindow().setStatusBarColor(red);
        getWindow().setNavigationBarColor(red);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(red);
        int pad = dp(28);
        root.setPadding(pad, pad, pad, pad);

        TextView title = text(o.optString("title", "Reminder"), 34, true);
        TextView sub = text(o.optString("text"), 18, false);
        sub.setPadding(0, dp(12), 0, dp(40));
        root.addView(title);
        root.addView(sub);
        int sn = lab.optInt("snoozeMin", 10);
        root.addView(button(lab.optString("done", "Done"), true, () -> send(ReminderReceiver.DONE, 0)));
        root.addView(button(lab.optString("snooze", sn + " min"), false, () -> send(ReminderReceiver.SNOOZE, sn)));
        root.addView(button(lab.optString("dismiss", "Dismiss"), false, () -> { ReminderReceiver.clear(this, o.optString("key")); finish(); }));
        setContentView(root);

        try {
            tone = RingtoneManager.getRingtone(this, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM));
            if (tone != null) {
                tone.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
                if (Build.VERSION.SDK_INT >= 28) tone.setLooping(true);
                tone.play();
            }
        } catch (Exception ignored) { }
        vib = getSystemService(Vibrator.class);
        if (vib != null && vib.hasVibrator()) vib.vibrate(VibrationEffect.createWaveform(new long[]{0, 700, 500}, 0));
    }

    private void send(String action, int min) {
        Intent i = new Intent(this, ReminderReceiver.class).setAction(action).putExtra("json", o.toString()).putExtra("min", min);
        sendBroadcast(i);
        finish();
    }

    private int dp(int v) { return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics())); }

    /** Khmer text and numbers in Kantumruy Pro, like in the app; other letters stay in the phone's font. */
    private CharSequence khmer(String s, boolean bold) {
        try {
            Typeface f = new Typeface.Builder(getAssets(), "fonts/KantumruyPro.ttf").setFontVariationSettings(bold ? "'wght' 700" : "'wght' 400").build();
            if (f == null || s == null) return s;
            android.text.SpannableString t = new android.text.SpannableString(s);
            java.util.regex.Matcher m = java.util.regex.Pattern.compile("[0-9\\u1780-\\u17FF\\u200B-\\u200D]+").matcher(s);
            while (m.find()) t.setSpan(new Face(f), m.start(), m.end(), android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            return t;
        } catch (Exception e) { return s; }
    }
    private static final class Face extends android.text.style.MetricAffectingSpan {
        private final Typeface f;
        Face(Typeface f) { this.f = f; }
        @Override public void updateDrawState(android.text.TextPaint p) { p.setTypeface(f); }
        @Override public void updateMeasureState(android.text.TextPaint p) { p.setTypeface(f); }
    }

    private TextView text(String s, int sp, boolean bold) {
        TextView t = new TextView(this);
        t.setText(khmer(s, bold)); t.setTextColor(Color.WHITE); t.setTextSize(sp); t.setGravity(Gravity.CENTER);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }

    private Button button(String s, boolean primary, Runnable r) {
        Button b = new Button(this);
        b.setText(khmer(s, true)); b.setAllCaps(false); b.setTextSize(18);
        b.setTextColor(primary ? 0xFFD63A22 : Color.WHITE);
        GradientDrawable bg = new GradientDrawable();
        bg.setCornerRadius(dp(16));
        bg.setColor(primary ? Color.WHITE : 0x33FFFFFF);
        b.setBackground(bg);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(60));
        lp.topMargin = dp(12);
        b.setLayoutParams(lp);
        b.setOnClickListener(v -> r.run());
        return b;
    }

    @Override protected void onDestroy() {
        super.onDestroy();
        if (tone != null) tone.stop();
        if (vib != null) vib.cancel();
    }
}
