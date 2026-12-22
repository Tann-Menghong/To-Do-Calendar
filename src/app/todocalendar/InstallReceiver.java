package app.todocalendar;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;

/** Gets the result of a self-update from PackageInstaller. */
public class InstallReceiver extends BroadcastReceiver {
    interface Listener { void on(int status, String msg, Intent confirm); }
    static volatile Listener listener;

    @SuppressWarnings("deprecation")
    @Override public void onReceive(Context c, Intent i) {
        int st = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        String msg = i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
        Intent confirm = st == PackageInstaller.STATUS_PENDING_USER_ACTION ? (Intent) i.getParcelableExtra(Intent.EXTRA_INTENT) : null;
        Listener l = listener;
        if (l != null) { l.on(st, msg, confirm); return; }
        if (confirm != null) {
            confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try { c.startActivity(confirm); } catch (Exception ignored) { }
        }
    }
}
