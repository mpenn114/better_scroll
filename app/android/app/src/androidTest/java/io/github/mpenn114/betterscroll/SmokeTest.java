package io.github.mpenn114.betterscroll;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Rect;
import android.os.Build;
import android.os.ParcelFileDescriptor;
import android.os.SystemClock;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;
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
import java.io.InputStream;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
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
        // The emulator's launcher can freeze, and the system's box about it covers our app.
        if (device.hasObject(By.textContains("Launcher isn"))) {
            UiObject2 closeApp = device.findObject(By.text("Close app"));
            if (closeApp != null) closeApp.click();
            SystemClock.sleep(2000);
        }
    }

    private static final int DARK = 0xff151412;
    private static final int LIGHT = 0xfff6f3ec;

    @Test
    public void mainApp() throws Exception {
        shell("cmd uimode night yes");
        SystemClock.sleep(4000); // let the system finish its own theme transition
        launch();
        UiObject2 start = find("Start reading");
        assertBars("1-first-launch", DARK, true);
        assertInside(find("Better Scroll").getVisibleBounds());
        start.click();

        UiObject2 gate = find("Gate settings"); // the reading gate is on by default
        SystemClock.sleep(4000);
        assertBars("2-bible", DARK, false); // the gate strip, not the page colour, is under the status bar
        assertInside(find("Bible").getVisibleBounds());
        gate.click();
        tap("Read a chapter first");
        SystemClock.sleep(1500);
        find("Feed").click();
        SystemClock.sleep(5000);
        assertBars("3-feed", DARK, true);
        assertInside(find("Feed").getVisibleBounds());

        // Live scores: the strip (or its quiet link), the page, and a match on the BBC in the reader.
        UiObject2 all = device.wait(Until.findObject(By.text(Pattern.compile("(?is)(all\\s*scores|.*cricket scores)"))), WAIT);
        assertNotNull("no way into the scores", all);
        all.click();
        containing("Yesterday");
        SystemClock.sleep(5000);
        shot("4-scores");
        back();
        SystemClock.sleep(1500);

        find("Learn").click();
        tap("Neural networks for the mathematical");
        tap("Networks as function classes");
        SystemClock.sleep(3000);
        shot("7-lesson");
        back();
        containing("Contents"); // hardware back: lesson to course
        back();
        containing("Short courses, theory first");

        find("Play").click();
        tap("Team Sheet");
        UiObject2 input = device.wait(Until.findObject(By.clazz("android.widget.EditText")), WAIT);
        assertNotNull("no name input", input);
        shot("8-team-sheet");
        input.click();
        SystemClock.sleep(4000);
        shot("9-team-sheet-keyboard");
        int keyboard = insets(WindowInsets.Type.ime()).bottom;
        assertTrue("the soft keyboard did not open", keyboard > 0);
        Rect field = device.findObject(By.clazz("android.widget.EditText")).getVisibleBounds();
        assertTrue("input " + field + " is under the keyboard", field.bottom <= screen().bottom - keyboard + dp(1) && field.height() > 0);
        // Type through the input connection, not setText: the box must take real keystrokes and keep the keyboard.
        device.executeShellCommand("input text zzzz");
        SystemClock.sleep(2000);
        if (Build.VERSION.SDK_INT >= 34) instrumentation.getUiAutomation().clearCache();
        String typed = device.findObject(By.clazz("android.widget.EditText")).getText();
        shot("9b-team-sheet-typed");
        assertTrue("typed text did not arrive: " + typed, typed != null && typed.toLowerCase().contains("zzzz"));
        assertTrue("the keyboard closed while typing", insets(WindowInsets.Type.ime()).bottom > 0);
        device.pressEnter();
        assertNotNull("no answer to the guess", poll(Pattern.compile(".*No zzzz on this team sheet.*", Pattern.CASE_INSENSITIVE | Pattern.DOTALL), 15_000));
        SystemClock.sleep(1000);
        shot("9c-team-sheet-guessed");
        assertTrue("the keyboard closed after the guess", insets(WindowInsets.Type.ime()).bottom > 0);
        back(); // closes the keyboard
        SystemClock.sleep(1500);
        back(); // game to the list of puzzles
        containing("Puzzles");

        find("You").click();
        containing("Everything here stays on this phone");
        assertBars("10-you", DARK, true);
        tap("Your model");
        SystemClock.sleep(1500);
        shot("11-you-model");
        back();
        containing("Everything here stays on this phone");

        // The in-app theme, while the system stays dark.
        UiObject2 light = null;
        for (int i = 0; i < 8 && light == null; i++) {
            UiObject2 found = device.findObject(By.text("Light"));
            if (found != null && found.getVisibleBounds().bottom < screen().bottom * 4 / 5) light = found;
            else scroll();
        }
        assertNotNull("no theme control", light);
        light.click();
        SystemClock.sleep(2000);
        assertBars("12-light-appearance", LIGHT, false);
        find("Feed").click();
        SystemClock.sleep(2000);
        assertBars("13-light-feed", LIGHT, false);
        find("Learn").click();
        SystemClock.sleep(1500);
        assertBars("14-light-learn", LIGHT, true);
        find("Bible").click();
        SystemClock.sleep(3000);
        assertBars("15-light-bible", LIGHT, false);

        launch(); // onboarding and the chosen theme are remembered
        find("Feed");
        SystemClock.sleep(3000);
        assertTrue("onboarding shown again", device.findObject(By.text("Start reading")) == null);
        assertBars("16-relaunch", LIGHT, true);
    }

    private void launch() {
        app.startActivity(app.getPackageManager().getLaunchIntentForPackage(app.getPackageName())
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK));
        SystemClock.sleep(4000);
    }

    private void shell(String command) throws Exception {
        try (InputStream out = new ParcelFileDescriptor.AutoCloseInputStream(
            instrumentation.getUiAutomation().executeShellCommand(command))) {
            while (out.read() >= 0) {
                // wait for the command to finish
            }
        }
    }

    private void back() {
        device.pressBack();
        SystemClock.sleep(1500);
    }

    private void scroll() {
        swipe(3, 1);
    }

    /** Drags up or down the middle of the screen, between quarters of its height. */
    private void swipe(int from, int to) {
        int w = device.getDisplayWidth();
        int h = device.getDisplayHeight();
        device.swipe(w / 2, h * from / 4, w / 2, h * to / 4, 30);
        SystemClock.sleep(1000);
    }

    private UiObject2 poll(Pattern pattern, long wait) {
        long end = SystemClock.uptimeMillis() + wait;
        while (true) {
            if (Build.VERSION.SDK_INT >= 34) instrumentation.getUiAutomation().clearCache();
            UiObject2 found = device.findObject(By.text(pattern));
            if (found == null) found = device.findObject(By.desc(pattern));
            if (found != null || SystemClock.uptimeMillis() > end) return found;
            SystemClock.sleep(500);
        }
    }

    /** Scrolls until the element is clear of the tab bar, then taps it. */
    private void tap(String text) throws Exception {
        for (int i = 0; ; i++) {
            SystemClock.sleep(1000); // let the page settle, so that the position is current
            UiObject2 found = containing(text);
            if (i == 6 || found.getVisibleBounds().bottom < screen().bottom * 85 / 100) {
                found.click();
                return;
            }
            scroll();
        }
    }

    private UiObject2 containing(String text) throws Exception {
        return require(text, Pattern.compile(".*" + Pattern.quote(text) + ".*", Pattern.CASE_INSENSITIVE | Pattern.DOTALL));
    }

    /**
     * Polls afresh, as a WebView label that changed can stay in the accessibility cache under its old
     * text. What is out of view is not reported at all, so after a while it also looks up and down the page.
     */
    private UiObject2 require(String text, Pattern pattern) throws Exception {
        UiObject2 found = poll(pattern, 15_000);
        for (int i = 0; i < 4 && found == null; i++) {
            swipe(1, 3);
            found = poll(pattern, 1000);
        }
        for (int i = 0; i < 10 && found == null; i++) {
            swipe(3, 1);
            found = poll(pattern, 1000);
        }
        if (found == null) found = poll(pattern, 10_000);
        if (found == null) shot("missing-" + text.replaceAll("[^A-Za-z]+", "-"));
        assertNotNull("not on screen: " + text, found);
        return found;
    }

    /** Both system bars (and optionally the strip just below the status bar) are the page colour. */
    private void assertBars(String name, int colour, boolean pageTop) throws Exception {
        Bitmap b = shot(name);
        android.graphics.Insets bars = insets(WindowInsets.Type.systemBars());
        assertColour(name + " status bar", colour, b.getPixel(b.getWidth() / 3, bars.top / 2));
        assertColour(name + " navigation bar", colour, b.getPixel(10, b.getHeight() - bars.bottom / 2));
        if (pageTop) assertColour(name + " below the status bar", colour, b.getPixel(4, bars.top + 3));
    }

    private void assertColour(String where, int expected, int actual) {
        boolean close = Math.abs(Color.red(expected) - Color.red(actual)) <= 3
            && Math.abs(Color.green(expected) - Color.green(actual)) <= 3
            && Math.abs(Color.blue(expected) - Color.blue(actual)) <= 3;
        assertTrue(where + " is " + Integer.toHexString(actual) + ", not " + Integer.toHexString(expected), close);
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

    /** Tap a word in a Spanish article, save it, and find it in the reader's result. */
    @Test
    public void spanishWord() throws Exception {
        app.getSharedPreferences("article_reader", Context.MODE_PRIVATE).edit().clear().commit();
        app.startActivity(new Intent().setClassName(app, READER)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK)
            .putExtra("url", "https://es.wikipedia.org/wiki/Madrid")
            .putExtra("title", "Smoke test")
            .putExtra("spanish", true)
            .putExtra("openedAt", System.currentTimeMillis()));
        assertNotNull("reader did not open", device.wait(Until.findObject(By.desc("Close")), WAIT));
        SystemClock.sleep(15_000);

        // A common word in a plain (not linked) part of a paragraph, scrolled to the middle.
        String locate = "(function(){var words=/(^|[^\\p{L}])(ciudad|también|entre|desde|sobre|como|para)(?![\\p{L}])/u;"
            + "var ps=document.querySelectorAll('#mw-content-text p');"
            + "for(var i=0;i<ps.length;i++){var w=document.createTreeWalker(ps[i],NodeFilter.SHOW_TEXT),n;"
            + "while((n=w.nextNode())){if(n.parentElement.closest('a,sup'))continue;var m=words.exec(n.data);if(!m)continue;"
            + "var r=document.createRange();r.setStart(n,m.index+m[1].length);r.setEnd(n,m.index+m[0].length);"
            + "if(!r.getClientRects().length)continue;scrollBy(0,r.getBoundingClientRect().top-innerHeight/3);"
            + "var q=r.getClientRects()[0];var v=visualViewport;"
            + "return {word:m[2],x:(q.left+q.width/2-v.offsetLeft)/v.width,y:(q.top+q.height/2-v.offsetTop)/v.height};}}"
            + "return null;})()";
        UiObject2 star = null;
        String word = null;
        for (int attempt = 0; attempt < 3 && star == null; attempt++) {
            JSONObject at = new JSONObject(evaluate(locate));
            SystemClock.sleep(1500);
            Rect web = webViewBounds();
            word = at.getString("word");
            device.click(web.left + (int) (at.getDouble("x") * web.width()), web.top + (int) (at.getDouble("y") * web.height()));
            star = device.wait(Until.findObject(By.desc("Save word")), 5000);
        }
        shot("17-spanish-word");
        assertNotNull("no word panel", star);
        star.click();
        assertNotNull("not saved", device.wait(Until.findObject(By.desc("Remove saved word")), 5000));
        back(); // closes the panel, not the reader
        assertTrue("panel still open", device.wait(Until.gone(By.desc("Close word")), 5000));
        assertNotNull("reader closed too soon", device.findObject(By.desc("Close")));
        device.pressBack();
        assertTrue("back did not close the reader", device.wait(Until.gone(By.desc("Close")), 10_000));
        SystemClock.sleep(1000);
        Map<String, ?> saved = app.getSharedPreferences("article_reader", Context.MODE_PRIVATE).getAll();
        assertEquals(1, saved.size());
        JSONObject result = new JSONObject((String) saved.values().iterator().next());
        JSONObject entry = result.getJSONArray("savedWords").getJSONObject(0);
        assertEquals(result.toString(), word, entry.getString("word"));
        assertTrue(result.toString(), entry.getString("sentence").contains(word));
    }

    private WebView findWebView(View view) {
        if (view instanceof WebView) return (WebView) view;
        if (view instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) view;
            for (int i = 0; i < group.getChildCount(); i++) {
                WebView found = findWebView(group.getChildAt(i));
                if (found != null) return found;
            }
        }
        return null;
    }

    private String evaluate(String script) throws Exception {
        CountDownLatch done = new CountDownLatch(1);
        String[] out = new String[1];
        instrumentation.runOnMainSync(() -> findWebView(activity().getWindow().getDecorView()).evaluateJavascript(script, value -> {
            out[0] = value;
            done.countDown();
        }));
        assertTrue("script did not answer", done.await(10, TimeUnit.SECONDS));
        return out[0];
    }

    private Rect webViewBounds() {
        Rect out = new Rect();
        instrumentation.runOnMainSync(() -> {
            WebView web = findWebView(activity().getWindow().getDecorView());
            int[] at = new int[2];
            web.getLocationOnScreen(at);
            out.set(at[0], at[1], at[0] + web.getWidth(), at[1] + web.getHeight());
        });
        return out;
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
        if (close == null) shot(name + "-failed");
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

    private UiObject2 find(String text) throws Exception {
        return require(text, Pattern.compile(Pattern.quote(text), Pattern.CASE_INSENSITIVE));
    }

    private Activity activity() {
        return ActivityLifecycleMonitorRegistry.getInstance().getActivitiesInStage(Stage.RESUMED).iterator().next();
    }

    private android.graphics.Insets insets(int type) {
        android.graphics.Insets[] out = new android.graphics.Insets[1];
        instrumentation.runOnMainSync(() ->
            out[0] = activity().getWindow().getDecorView().getRootWindowInsets().getInsets(type));
        return out[0];
    }

    private Rect screen() {
        Rect out = new Rect();
        instrumentation.runOnMainSync(() -> {
            View decor = activity().getWindow().getDecorView();
            out.set(0, 0, decor.getWidth(), decor.getHeight());
        });
        return out;
    }

    private int dp(int value) {
        return (int) Math.ceil(value * app.getResources().getDisplayMetrics().density);
    }

    /** The element must be clear of the system bars; 1dp allows for CSS pixel rounding. */
    private void assertInside(Rect element) {
        android.graphics.Insets bars = insets(WindowInsets.Type.systemBars());
        Rect screen = screen();
        Rect safe = new Rect(0, bars.top, screen.right, screen.bottom - bars.bottom);
        assertTrue(element + " overlaps the system bars; safe area " + safe,
            element.top >= safe.top - dp(1) && element.bottom <= safe.bottom + dp(1));
    }

    private Bitmap shot(String name) throws Exception {
        File dir = new File(app.getExternalFilesDir(null), "screens");
        dir.mkdirs();
        Bitmap bitmap = instrumentation.getUiAutomation().takeScreenshot();
        try (FileOutputStream out = new FileOutputStream(new File(dir, name + ".png"))) {
            bitmap.compress(Bitmap.CompressFormat.PNG, 100, out);
        }
        return bitmap.copy(Bitmap.Config.ARGB_8888, false);
    }
}
