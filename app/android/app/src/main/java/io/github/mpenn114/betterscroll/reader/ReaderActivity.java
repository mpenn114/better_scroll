package io.github.mpenn114.betterscroll.reader;

import android.annotation.SuppressLint;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.Menu;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.GeolocationPermissions;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.SslErrorHandler;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ImageButton;
import android.widget.LinearLayout;
import android.widget.PopupMenu;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.appcompat.app.AppCompatActivity;
import androidx.appcompat.app.AppCompatDelegate;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.WebSettingsCompat;
import androidx.webkit.WebViewFeature;
import com.getcapacitor.JSObject;
import io.github.mpenn114.betterscroll.R;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * In-app reader: a plain WebView (never the Capacitor bridge one, and with no JavaScript interface)
 * or a PDF view, plus measurement of how much of the opened article was read.
 */
public class ReaderActivity extends AppCompatActivity {

    static final String EXTRA_URL = "url";
    static final String EXTRA_FALLBACK_URL = "fallbackUrl";
    static final String EXTRA_TITLE = "title";
    static final String EXTRA_DARK = "dark";
    static final String EXTRA_MEASURE = "measure";
    static final String EXTRA_OPENED_AT = "openedAt";

    private static final long IDLE_AFTER_MS = 60_000;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable tick = this::tick;

    private String url;
    private String title;
    private boolean dark;
    private boolean measure;
    private long openedAt;

    private ArticleTracker tracker;
    private double maxDepth = 0;
    private double activeSeconds = 0;
    private int words = 0;
    private Integer pages;
    private String status = "ok";

    private long lastTouch;
    private long lastTick;

    private WebView web;
    private FrameLayout content;
    private ProgressBar progress;
    private TextView titleView;
    private TextView hostView;
    private PdfScreen pdf;
    private boolean pdfIsArticle;
    private boolean pdfIsRoot; // nothing to go back to: it was opened, or fallen back to, directly
    private String extractScript;

    private int bg, ink, ink2, line, accent;

    @Override
    protected void onCreate(Bundle state) {
        dark = getIntent().getBooleanExtra(EXTRA_DARK, false);
        getDelegate().setLocalNightMode(dark ? AppCompatDelegate.MODE_NIGHT_YES : AppCompatDelegate.MODE_NIGHT_NO);
        super.onCreate(state);
        EdgeToEdge.enable(this);

        url = getIntent().getStringExtra(EXTRA_URL);
        title = getIntent().getStringExtra(EXTRA_TITLE);
        measure = getIntent().getBooleanExtra(EXTRA_MEASURE, true);
        openedAt = getIntent().getLongExtra(EXTRA_OPENED_AT, System.currentTimeMillis());
        if (url == null) {
            finish();
            return;
        }
        restore(state);
        tracker = new ArticleTracker(url, getIntent().getStringExtra(EXTRA_FALLBACK_URL));
        lastTouch = SystemClock.elapsedRealtime();
        extractScript = readAsset("reader/extract.js");
        PdfScreen.sweep(new File(getCacheDir(), "reader-pdf"));

        // Same tokens as app/src/styles.css
        bg = Color.parseColor(dark ? "#151412" : "#f6f3ec");
        ink = Color.parseColor(dark ? "#eee9df" : "#1d1b18");
        ink2 = Color.parseColor(dark ? "#aaa294" : "#5f5a51");
        line = Color.parseColor(dark ? "#37332d" : "#ded8cb");
        accent = Color.parseColor(dark ? "#7cc4ae" : "#1f5c4d");

        setContentView(buildLayout());
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                back();
            }
        });

        if (Urls.looksLikePdf(url)) {
            showPdf(url, true);
            pdfIsRoot = true;
        } else {
            web.loadUrl(url);
        }
    }

    private void restore(Bundle state) {
        if (state == null) return;
        maxDepth = state.getDouble("maxDepth");
        activeSeconds = state.getDouble("activeSeconds");
        words = state.getInt("words");
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        state.putDouble("maxDepth", maxDepth);
        state.putDouble("activeSeconds", activeSeconds);
        state.putInt("words", words);
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private ImageButton button(int icon, String description, View.OnClickListener onClick) {
        ImageButton b = new ImageButton(this);
        b.setImageResource(icon);
        b.setImageTintList(ColorStateList.valueOf(ink));
        b.setContentDescription(description);
        TypedValue ripple = new TypedValue();
        getTheme().resolveAttribute(android.R.attr.selectableItemBackgroundBorderless, ripple, true);
        b.setBackgroundResource(ripple.resourceId);
        b.setOnClickListener(onClick);
        b.setLayoutParams(new LinearLayout.LayoutParams(dp(48), dp(48)));
        return b;
    }

    private TextView label(int sp, int colour) {
        TextView t = new TextView(this);
        t.setTextSize(sp);
        t.setTextColor(colour);
        t.setSingleLine(true);
        t.setEllipsize(TextUtils.TruncateAt.END);
        return t;
    }

    @SuppressLint("SetJavaScriptEnabled")
    private View buildLayout() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(bg);
        getWindow().setBackgroundDrawable(new ColorDrawable(bg));

        LinearLayout bar = new LinearLayout(this);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(dp(4), dp(2), dp(4), dp(2));
        bar.addView(button(R.drawable.ic_reader_close, "Close", v -> finish()));
        LinearLayout titles = new LinearLayout(this);
        titles.setOrientation(LinearLayout.VERTICAL);
        titles.setPadding(dp(8), 0, dp(8), 0);
        titleView = label(14, ink);
        hostView = label(12, ink2);
        titles.addView(titleView);
        titles.addView(hostView);
        bar.addView(titles, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        bar.addView(button(R.drawable.ic_reader_share, "Share", v -> share()));
        bar.addView(button(R.drawable.ic_reader_more, "More options", this::menu));
        root.addView(bar);

        FrameLayout divider = new FrameLayout(this);
        divider.setBackgroundColor(line);
        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);
        progress.setProgressTintList(ColorStateList.valueOf(accent));
        progress.setProgressBackgroundTintList(ColorStateList.valueOf(line));
        root.addView(progress, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(2)));

        content = new FrameLayout(this);
        web = new WebView(this);
        configure(web);
        content.addView(web);
        root.addView(content, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));

        ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
            Insets i = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime());
            v.setPadding(i.left, i.top, i.right, i.bottom);
            return WindowInsetsCompat.CONSUMED;
        });
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        bars.setAppearanceLightStatusBars(!dark);
        bars.setAppearanceLightNavigationBars(!dark);
        showAddress(url);
        return root;
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void configure(WebView view) {
        view.setBackgroundColor(bg);
        WebSettings s = view.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setSafeBrowsingEnabled(true);
        s.setGeolocationEnabled(false);
        s.setSupportMultipleWindows(false); // target=_blank stays in this view
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setBuiltInZoomControls(true);
        s.setDisplayZoomControls(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        if (dark && WebViewFeature.isFeatureSupported(WebViewFeature.ALGORITHMIC_DARKENING)) {
            WebSettingsCompat.setAlgorithmicDarkeningAllowed(s, true);
        }
        CookieManager.getInstance().setAcceptThirdPartyCookies(view, false);

        view.setDownloadListener((target, agent, disposition, mime, length) -> {
            String https = Urls.toHttps(target);
            if (https != null && ("application/pdf".equalsIgnoreCase(mime) || Urls.looksLikePdf(https))) {
                showPdf(https, tracker.isArticle(https));
            } else {
                notice("Downloads are off here. Use Open in browser.");
            }
        });

        view.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView v, int value) {
                showProgress(value);
            }

            @Override
            public void onPermissionRequest(PermissionRequest request) {
                request.deny();
            }

            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                callback.invoke(origin, false, false);
            }
        });

        view.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                String target = request.getUrl().toString();
                String https = Urls.toHttps(target);
                if (https == null) {
                    if (request.isForMainFrame()) notice("This kind of link cannot be opened here");
                    return true;
                }
                if (!request.isForMainFrame()) return false;
                String from = v.getUrl() == null ? url : v.getUrl();
                tracker.navigation(from, https, request.hasGesture(), request.isRedirect());
                if (Urls.looksLikePdf(https)) {
                    showPdf(https, tracker.isArticle(https));
                    return true;
                }
                if (!https.equals(target)) {
                    v.loadUrl(https);
                    return true;
                }
                return false;
            }

            @Override
            public void doUpdateVisitedHistory(WebView v, String target, boolean reload) {
                showAddress(target);
                if (SystemClock.elapsedRealtime() - lastTouch > 1500) tracker.settled(target);
            }

            @Override
            public void onPageFinished(WebView v, String target) {
                tracker.settled(target);
                showAddress(target);
            }

            @Override
            public void onReceivedSslError(WebView v, SslErrorHandler h, SslError error) {
                h.cancel();
                String failed = error.getUrl();
                if (failed != null && tracker.isArticle(failed)) {
                    if (fallBack(failed)) return;
                    status = "failed";
                }
                notice("Secure connection failed");
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) articleFailed(request.getUrl().toString());
            }

            @Override
            public void onReceivedHttpError(WebView v, WebResourceRequest request, WebResourceResponse response) {
                if (request.isForMainFrame()) articleFailed(request.getUrl().toString());
            }

            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail detail) {
                status = "failed";
                finish();
                return true;
            }
        });
    }

    private void showPdf(String target, boolean isArticle) {
        closePdf();
        pdfIsArticle = isArticle;
        showAddress(target);
        PdfScreen screen = new PdfScreen(this, target, web.getSettings().getUserAgentString(), new PdfScreen.Listener() {
            @Override
            public void progress(int value) {
                showProgress(value);
            }

            @Override
            public void ready(int count) {
                if (pdfIsArticle && measure) pages = count;
                showProgress(100);
            }

            @Override
            public void failed(String message) {
                showProgress(100);
                if (pdfIsArticle && fallBack(target)) return;
                if (pdfIsArticle) status = "failed";
                notice(message);
            }
        });
        pdf = screen;
        web.setVisibility(View.GONE);
        content.addView(screen.view());
    }

    /** The article did not load: silently switch to the fallback address, if there is one. */
    private boolean fallBack(String failed) {
        String next = tracker.takeFallback(failed);
        if (next == null) return false;
        status = "ok";
        maxDepth = 0;
        words = 0;
        // Posted: WebView is still in the middle of reporting the failure.
        handler.post(() -> {
            if (web == null) return;
            web.stopLoading();
            if (Urls.looksLikePdf(next)) {
                showPdf(next, true);
                pdfIsRoot = true;
            } else {
                closePdf();
                web.loadUrl(next);
            }
        });
        return true;
    }

    private void articleFailed(String failed) {
        if (tracker.isArticle(failed) && !fallBack(failed)) status = "failed";
    }

    private void closePdf() {
        if (pdf == null) return;
        content.removeView(pdf.view());
        pdf.close();
        pdf = null;
        pdfIsRoot = false;
        web.setVisibility(View.VISIBLE);
    }

    private void back() {
        if (pdf != null && !pdfIsRoot && web.getUrl() != null) {
            closePdf();
            showProgress(100);
            showAddress(web.getUrl());
        } else if (pdf == null && web.canGoBack()) {
            web.goBack();
        } else {
            finish();
        }
    }

    private String currentUrl() {
        if (pdf != null) return pdf.url();
        return web.getUrl() == null ? url : web.getUrl();
    }

    private void showAddress(String current) {
        boolean original = Urls.key(current).equals(Urls.key(url));
        String page = pdf == null && web != null ? web.getTitle() : null;
        String shown = original && title != null && !title.isEmpty() ? title : page;
        titleView.setText(shown == null || shown.isEmpty() ? Urls.host(current) : shown);
        hostView.setText(Urls.host(current));
    }

    private void showProgress(int value) {
        progress.setProgress(value);
        progress.setVisibility(value >= 100 ? View.INVISIBLE : View.VISIBLE);
    }

    private void notice(String message) {
        Toast.makeText(this, message, Toast.LENGTH_SHORT).show();
    }

    private void share() {
        Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, currentUrl());
        startActivity(Intent.createChooser(send, null));
    }

    private void menu(View anchor) {
        PopupMenu popup = new PopupMenu(this, anchor);
        popup.getMenu().add(Menu.NONE, 1, Menu.NONE, "Open in browser");
        popup.setOnMenuItemClickListener(item -> {
            String target = Urls.toHttps(currentUrl());
            if (target == null) return true;
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(target)).addCategory(Intent.CATEGORY_BROWSABLE));
                status = "external";
                finish();
            } catch (ActivityNotFoundException e) {
                notice("No browser found");
            }
            return true;
        });
        popup.show();
    }

    @Override
    public boolean dispatchTouchEvent(MotionEvent event) {
        lastTouch = SystemClock.elapsedRealtime();
        return super.dispatchTouchEvent(event);
    }

    private void tick() {
        long now = SystemClock.elapsedRealtime();
        double elapsed = Math.min(now - lastTick, 2000) / 1000.0;
        lastTick = now;
        handler.postDelayed(tick, 1000);

        boolean onArticle = !measure || (pdf != null ? pdfIsArticle : web.getUrl() != null && tracker.isArticle(web.getUrl()));
        boolean loaded = pdf != null ? pdf.isReady() : web.getProgress() >= 80;
        boolean active = now - lastTouch <= IDLE_AFTER_MS && ((PowerManager) getSystemService(POWER_SERVICE)).isInteractive();
        if (!onArticle) return;
        if (active && loaded) activeSeconds += elapsed;
        if (!measure || !loaded) return;
        if (pdf != null) {
            maxDepth = Math.max(maxDepth, pdf.depth());
        } else {
            web.evaluateJavascript(extractScript, this::measured);
        }
    }

    private void measured(String json) {
        if (json == null || "null".equals(json)) return;
        try {
            JSONObject m = new JSONObject(json);
            int found = m.getInt("words");
            double depth = Math.max(0, Math.min(1, m.getDouble("depth")));
            // A much longer body than before means the earlier depth was measured on a part-loaded page.
            if (words > 0 && found > words * 1.3) maxDepth = depth;
            else maxDepth = Math.max(maxDepth, depth);
            words = Math.max(words, found);
        } catch (JSONException ignored) {
            // the page interfered with the script; keep what we have
        }
    }

    private void persist() {
        if (url == null) return;
        JSObject result = new JSObject();
        result.put("url", url);
        result.put("maxDepth", Math.round(maxDepth * 1000) / 1000.0);
        result.put("activeSeconds", Math.round(activeSeconds));
        result.put("words", words);
        result.put("openedAt", openedAt);
        result.put("status", status);
        if (pages != null) result.put("pages", (int) pages);
        ResultStore.save(this, openedAt, result);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web == null) return;
        web.onResume();
        lastTick = SystemClock.elapsedRealtime();
        lastTouch = lastTick;
        handler.postDelayed(tick, 1000);
    }

    @Override
    protected void onPause() {
        handler.removeCallbacks(tick);
        if (web != null) {
            web.onPause();
            CookieManager.getInstance().flush();
            persist();
        }
        super.onPause();
    }

    @Override
    public void finish() {
        // Save before the result is delivered to the plugin.
        if (web != null) persist();
        setResult(RESULT_OK);
        super.finish();
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            closePdf();
            content.removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    private String readAsset(String path) {
        try (InputStream in = getAssets().open(path)) {
            java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            for (int n; (n = in.read(buffer)) > 0; ) out.write(buffer, 0, n);
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new IllegalStateException(path + " is missing from the APK", e);
        }
    }
}
