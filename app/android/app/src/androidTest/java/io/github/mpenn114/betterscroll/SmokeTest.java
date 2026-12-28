package io.github.mpenn114.betterscroll;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Rect;
import android.os.SystemClock;
import android.view.View;
import android.view.WindowInsets;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import androidx.test.runner.lifecycle.ActivityLifecycleMonitorRegistry;
import androidx.test.runner.lifecycle.Stage;
import androidx.test.uiautomator.By;
import androidx.test.uiautomator.UiDevice;
import androidx.test.uiautomator.UiObject2;
import androidx.test.uiautomator.Until;
import java.io.File;
import java.io.FileOutputStream;
import java.util.Collection;
import java.util.Map;
import java.util.regex.Pattern;
import org.json.JSONObject;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Runs inside the app process, so it can start the unexported reader without any hook in the app. */
@RunWith(AndroidJUnit4.class)
public class SmokeTest {
    private static final long WAIT = 40_000;
    private static final String READER = "io.github.mpenn114.betterscroll.reader.ReaderActivity";

    private final Instrumentation instrumentation = InstrumentationRegistry.getInstrumentation();
    private Context app;
    private UiDevice device;

    @Before
    public void setUp() {
        app = instrumentation.getTargetContext();
        device = UiDevice.getInstance(instrumentation);
    }

    @Test
    public void mainApp() throws Exception {
        app.startActivity(app.getPackageManager().getLaunchIntentForPackage(app.getPackageName())
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK));
        UiObject2 start = find("Start reading");
        shot("1-first-launch");
        assertInside(find("Better Scroll").getVisibleBounds());
        start.click();

        UiObject2 gate = find("Gate settings"); // the reading gate is on by default
        SystemClock.sleep(4000);
        shot("2-bible");
        assertInside(find("Bible").getVisibleBounds());
        gate.click();
        find("Read a chapter first").click();
        SystemClock.sleep(1500);
        find("Feed").click();
        SystemClock.sleep(5000);
        shot("3-feed");
        assertInside(find("Feed").getVisibleBounds());
    }

    @Test
    public void webArticle() throws Exception {
        JSONObject result = read("https://en.wikipedia.org/wiki/Bayesian_inference", null, "4-reader-article");
        assertEquals("ok", result.getString("status"));
        assertTrue(result.toString(), result.getInt("words") > 200);
        assertTrue(result.toString(), result.getDouble("maxDepth") > 0);
    }

    @Test
    public void pdf() throws Exception {
        JSONObject result = read("https://arxiv.org/pdf/1706.03762", null, "5-reader-pdf");
        assertEquals("ok", result.getString("status"));
        assertTrue(result.toString(), result.optInt("pages") > 1);
    }

    @Test
    public void fallbackToPdf() throws Exception {
        JSONObject result = read("https://arxiv.org/html/0000.00000", "https://arxiv.org/pdf/1706.03762", "6-reader-fallback");
        assertEquals("ok", result.getString("status"));
        assertTrue(result.toString(), result.optInt("pages") > 1);
    }

    /** Opens the reader, scrolls, screenshots, presses back and returns what was recorded. */
    private JSONObject read(String url, String fallbackUrl, String name) throws Exception {
        app.getSharedPreferences("article_reader", Context.MODE_PRIVATE).edit().clear().commit();
        app.startActivity(new Intent().setClassName(app, READER)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK)
            .putExtra("url", url)
            .putExtra("fallbackUrl", fallbackUrl)
            .putExtra("title", "Smoke test")
            .putExtra("openedAt", System.currentTimeMillis()));
        UiObject2 close = device.wait(Until.findObject(By.desc("Close")), WAIT);
        assertNotNull("reader did not open", close);
        SystemClock.sleep(15_000);
        assertInside(close.getVisibleBounds());
        int w = device.getDisplayWidth();
        int h = device.getDisplayHeight();
        device.swipe(w / 2, h * 3 / 4, w / 2, h / 4, 20);
        SystemClock.sleep(4000);
        shot(name);
        device.pressBack();
        assertTrue("back did not close the reader", device.wait(Until.gone(By.desc("Close")), 10_000));
        SystemClock.sleep(1000);
        Map<String, ?> saved = app.getSharedPreferences("article_reader", Context.MODE_PRIVATE).getAll();
        assertEquals(1, saved.size());
        return new JSONObject((String) saved.values().iterator().next());
    }

    private UiObject2 find(String text) {
        Pattern exact = Pattern.compile(Pattern.quote(text), Pattern.CASE_INSENSITIVE);
        UiObject2 found = device.wait(Until.findObject(By.text(exact)), WAIT);
        if (found == null) found = device.wait(Until.findObject(By.desc(exact)), 2000);
        assertNotNull("not on screen: " + text, found);
        return found;
    }

    /** The element must be clear of the status and navigation bars. */
    private void assertInside(Rect element) {
        Rect safe = new Rect();
        instrumentation.runOnMainSync(() -> {
            Collection<Activity> resumed = ActivityLifecycleMonitorRegistry.getInstance().getActivitiesInStage(Stage.RESUMED);
            View decor = resumed.iterator().next().getWindow().getDecorView();
            android.graphics.Insets bars = decor.getRootWindowInsets().getInsets(WindowInsets.Type.systemBars());
            safe.set(0, bars.top, decor.getWidth(), decor.getHeight() - bars.bottom);
        });
        assertTrue(element + " overlaps the system bars; safe area " + safe,
            element.top >= safe.top && element.bottom <= safe.bottom);
    }

    private void shot(String name) throws Exception {
        File dir = new File(app.getExternalFilesDir(null), "screens");
        dir.mkdirs();
        Bitmap bitmap = instrumentation.getUiAutomation().takeScreenshot();
        try (FileOutputStream out = new FileOutputStream(new File(dir, name + ".png"))) {
            bitmap.compress(Bitmap.CompressFormat.PNG, 100, out);
        }
    }
}
