package com.fahmworld.fahmnotes;

import android.content.Context;
import android.content.Intent;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

@CapacitorPlugin(name = "FahmNative")
public class FahmNativePlugin extends Plugin implements SensorEventListener {
    private static final float SHAKE_THRESHOLD = 13.5f; // m/s^2 net above gravity
    private static final long SHAKE_MIN_INTERVAL_MS = 380L;
    private static final long SHAKE_RESET_WINDOW_MS = 2400L;
    private static final int SHAKES_REQUIRED = 3;

    private SensorManager sensorManager;
    private Sensor accelerometer;
    private int shakeCount = 0;
    private long lastShakeMs = 0L;

    @Override
    public void load() {
        sensorManager = (SensorManager) getContext().getSystemService(Context.SENSOR_SERVICE);
        if (sensorManager != null) {
            accelerometer = sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
        }
        cleanupUpdatesDir();
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        if (sensorManager != null && accelerometer != null) {
            sensorManager.registerListener(this, accelerometer, SensorManager.SENSOR_DELAY_UI);
        }
    }

    @Override
    protected void handleOnPause() {
        super.handleOnPause();
        if (sensorManager != null) {
            sensorManager.unregisterListener(this);
        }
    }

    @Override
    public void onSensorChanged(SensorEvent event) {
        if (event.sensor.getType() != Sensor.TYPE_ACCELEROMETER) return;
        float x = event.values[0];
        float y = event.values[1];
        float z = event.values[2];
        double magnitude = Math.sqrt(x * x + y * y + z * z) - SensorManager.GRAVITY_EARTH;
        long now = System.currentTimeMillis();

        if (magnitude > SHAKE_THRESHOLD && (now - lastShakeMs) > SHAKE_MIN_INTERVAL_MS) {
            if ((now - lastShakeMs) > SHAKE_RESET_WINDOW_MS) {
                shakeCount = 0;
            }
            shakeCount++;
            lastShakeMs = now;
            if (shakeCount >= SHAKES_REQUIRED) {
                shakeCount = 0;
                notifyListeners("shakeReport", new JSObject());
            }
        }
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {
        // not needed
    }

    private int cleanupUpdatesDir() {
        File dir = new File(getContext().getFilesDir(), "updates");
        if (!dir.exists() || !dir.isDirectory()) return 0;
        File[] files = dir.listFiles();
        if (files == null) return 0;
        int deleted = 0;
        for (File f : files) {
            if (f.getName().toLowerCase().endsWith(".apk") && f.delete()) {
                deleted++;
            }
        }
        return deleted;
    }

    @PluginMethod
    public void cleanupOldApks(PluginCall call) {
        int deleted = cleanupUpdatesDir();
        JSObject ret = new JSObject();
        ret.put("deleted", deleted);
        call.resolve(ret);
    }

    @PluginMethod
    public void downloadAndInstallApk(PluginCall call) {
        String apkUrl = call.getString("url");
        String fileName = call.getString("fileName", "FahmNotes-update.apk");
        if (apkUrl == null || apkUrl.trim().isEmpty()) {
            call.reject("Missing APK download URL");
            return;
        }

        // Check install unknown apps permission on Android 8+
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            if (!getContext().getPackageManager().canRequestPackageInstalls()) {
                Intent permIntent = new Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getContext().getPackageName())
                );
                permIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(permIntent);
                call.reject("Please allow 'Install unknown apps' for FahmNotes, then tap Install again.");
                return;
            }
        }

        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                cleanupUpdatesDir();
                File dir = new File(getContext().getFilesDir(), "updates");
                if (!dir.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    dir.mkdirs();
                }
                String safeName = fileName.replaceAll("[^a-zA-Z0-9._-]", "_");
                if (!safeName.toLowerCase().endsWith(".apk")) safeName += ".apk";
                File outFile = new File(dir, safeName);

                URL url = new URL(apkUrl);
                conn = (HttpURLConnection) url.openConnection();
                conn.setInstanceFollowRedirects(true);
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(30000);
                conn.connect();

                int total = conn.getContentLength();
                int downloaded = 0;
                int lastPct = -1;

                try (InputStream in = conn.getInputStream();
                     FileOutputStream out = new FileOutputStream(outFile)) {
                    byte[] buf = new byte[8192];
                    int len;
                    while ((len = in.read(buf)) != -1) {
                        out.write(buf, 0, len);
                        downloaded += len;
                        if (total > 0) {
                            int pct = (int) ((downloaded * 100L) / total);
                            if (pct != lastPct && (pct % 2 == 0 || pct == 100)) {
                                lastPct = pct;
                                JSObject prog = new JSObject();
                                prog.put("percent", pct);
                                prog.put("status", "Downloading update... " + pct + "%");
                                notifyListeners("updateProgress", prog);
                            }
                        }
                    }
                    out.flush();
                }

                JSObject doneProg = new JSObject();
                doneProg.put("percent", 100);
                doneProg.put("status", "Opening installer...");
                notifyListeners("updateProgress", doneProg);

                Uri apkUri = FileProvider.getUriForFile(
                        getContext(),
                        getContext().getPackageName() + ".fileprovider",
                        outFile
                );
                Intent installIntent = new Intent(Intent.ACTION_VIEW);
                installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(installIntent);

                JSObject ret = new JSObject();
                ret.put("started", true);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Download failed: " + e.getMessage());
            } finally {
                if (conn != null) conn.disconnect();
            }
        }).start();
    }

    @PluginMethod
    public void openExternalUrl(PluginCall call) {
        String url = call.getString("url");
        if (url == null || url.isEmpty()) {
            call.reject("Missing URL");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve();
    }
}
