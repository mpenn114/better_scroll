package io.github.mpenn114.betterscroll.reader;

import android.content.Context;
import android.view.View;
import android.webkit.CookieManager;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import javax.net.ssl.HttpsURLConnection;

/** Downloads a PDF over https into the cache, shows it, and deletes it on close. */
final class PdfScreen {

    interface Listener {
        void progress(int percent);
        void ready(int pageCount);
        void failed(String message);
    }

    private static final long MAX_BYTES = 50L * 1024 * 1024;

    private final PdfPagesView view;
    private final String url;
    private final File file;
    private volatile boolean closed = false;

    PdfScreen(Context context, String url, String userAgent, Listener listener) {
        this.url = url;
        this.view = new PdfPagesView(context);
        File dir = new File(context.getCacheDir(), "reader-pdf");
        dir.mkdirs();
        this.file = new File(dir, System.nanoTime() + ".pdf");
        listener.progress(1);
        new Thread(() -> {
            try {
                download(userAgent, listener);
                view.post(() -> {
                    if (closed) return;
                    view.open(file, listener::ready, () -> listener.failed("This PDF could not be displayed"));
                });
            } catch (IOException e) {
                file.delete();
                view.post(() -> {
                    if (!closed) listener.failed(e.getMessage() == null ? "Download failed" : e.getMessage());
                });
            }
        }, "pdf-download").start();
    }

    private void download(String userAgent, Listener listener) throws IOException {
        String current = url;
        for (int hop = 0; hop < 6; hop++) {
            HttpsURLConnection c = (HttpsURLConnection) new URL(current).openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(20_000);
            c.setReadTimeout(30_000);
            c.setRequestProperty("User-Agent", userAgent);
            String cookie = CookieManager.getInstance().getCookie(current);
            if (cookie != null) c.setRequestProperty("Cookie", cookie);
            try {
                int code = c.getResponseCode();
                if (code >= 300 && code < 400 && c.getHeaderField("Location") != null) {
                    current = Urls.toHttps(new URL(new URL(current), c.getHeaderField("Location")).toString());
                    if (current == null) throw new IOException("Unsupported redirect");
                    continue;
                }
                if (code != HttpURLConnection.HTTP_OK) throw new IOException("Download failed (" + code + ")");
                long length = c.getContentLengthLong();
                if (length > MAX_BYTES) throw new IOException("PDF is over 50 MB. Use Open in browser.");
                copy(c, length, listener);
                return;
            } finally {
                c.disconnect();
            }
        }
        throw new IOException("Too many redirects");
    }

    private void copy(HttpsURLConnection c, long length, Listener listener) throws IOException {
        try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(file)) {
            byte[] buffer = new byte[64 * 1024];
            long total = 0;
            int shown = 0;
            for (int n; (n = in.read(buffer)) > 0; ) {
                if (closed) throw new IOException("Cancelled");
                total += n;
                if (total > MAX_BYTES) throw new IOException("PDF is over 50 MB. Use Open in browser.");
                out.write(buffer, 0, n);
                int percent = length > 0 ? (int) Math.min(95, 100 * total / length) : 50;
                if (percent != shown) {
                    shown = percent;
                    view.post(() -> {
                        if (!closed) listener.progress(percent);
                    });
                }
            }
        }
    }

    View view() {
        return view;
    }

    String url() {
        return url;
    }

    boolean isReady() {
        return view.isReady();
    }

    double depth() {
        return view.depth();
    }

    void close() {
        closed = true;
        view.close();
        file.delete(); // an open descriptor keeps the data readable until the renderer closes
    }

    /** Removes files left behind if the process was killed. */
    static void sweep(File dir) {
        File[] files = dir.listFiles();
        if (files != null) for (File f : files) f.delete();
    }
}
