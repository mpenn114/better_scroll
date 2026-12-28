package io.github.mpenn114.betterscroll.reader;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.pdf.PdfRenderer;
import android.os.ParcelFileDescriptor;
import android.util.LruCache;
import android.view.GestureDetector;
import android.view.MotionEvent;
import android.view.ScaleGestureDetector;
import android.view.View;
import android.widget.OverScroller;
import java.io.File;
import java.io.IOException;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.IntConsumer;

/** A vertically scrolling, pinch-zoomable list of PDF pages. PdfRenderer is only touched on one thread. */
final class PdfPagesView extends View {

    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final Paint paint = new Paint(Paint.FILTER_BITMAP_FLAG);
    private final OverScroller scroller;
    private final GestureDetector gestures;
    private final ScaleGestureDetector pinch;
    private final Set<Long> requested = new HashSet<>();
    private final LruCache<Long, Bitmap> bitmaps = new LruCache<Long, Bitmap>(48 * 1024 * 1024) {
        @Override
        protected int sizeOf(Long key, Bitmap value) {
            return value.getByteCount();
        }
    };

    private volatile PdfRenderer renderer;
    private float[] ratios; // height / width of each page
    private float[] tops; // in unzoomed view pixels
    private float height;
    private float scale = 1, x = 0, y = 0;
    private boolean closed = false;

    PdfPagesView(Context context) {
        super(context);
        scroller = new OverScroller(context);
        gestures = new GestureDetector(context, new GestureDetector.SimpleOnGestureListener() {
            @Override
            public boolean onDown(MotionEvent e) {
                scroller.forceFinished(true);
                return true;
            }

            @Override
            public boolean onScroll(MotionEvent a, MotionEvent b, float dx, float dy) {
                moveTo(x + dx, y + dy);
                return true;
            }

            @Override
            public boolean onFling(MotionEvent a, MotionEvent b, float vx, float vy) {
                scroller.fling((int) x, (int) y, (int) -vx, (int) -vy, 0, (int) maxX(), 0, (int) maxY());
                postInvalidateOnAnimation();
                return true;
            }
        });
        pinch = new ScaleGestureDetector(context, new ScaleGestureDetector.SimpleOnScaleGestureListener() {
            @Override
            public boolean onScale(ScaleGestureDetector d) {
                float next = Math.max(1, Math.min(4, scale * d.getScaleFactor()));
                float k = next / scale;
                scale = next;
                moveTo((x + d.getFocusX()) * k - d.getFocusX(), (y + d.getFocusY()) * k - d.getFocusY());
                return true;
            }
        });
    }

    void open(File file, IntConsumer ready, Runnable failed) {
        worker.execute(() -> {
            try {
                PdfRenderer r = new PdfRenderer(ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY));
                float[] sizes = new float[r.getPageCount()];
                for (int i = 0; i < sizes.length; i++) {
                    try (PdfRenderer.Page page = r.openPage(i)) {
                        sizes[i] = (float) page.getHeight() / page.getWidth();
                    }
                }
                renderer = r;
                post(() -> {
                    if (closed) return;
                    ratios = sizes;
                    layoutPages();
                    invalidate();
                    ready.accept(sizes.length);
                });
                file.delete();
            } catch (IOException | RuntimeException e) {
                post(failed);
            }
        });
    }

    boolean isReady() {
        return tops != null && height > 0;
    }

    /** Share of the document that has passed the bottom of the screen. */
    double depth() {
        if (!isReady()) return 0;
        return Math.min(1, (y + getHeight()) / (height * scale));
    }

    private float gap() {
        return 8 * getResources().getDisplayMetrics().density;
    }

    private void layoutPages() {
        if (ratios == null || getWidth() == 0) return;
        tops = new float[ratios.length];
        float at = 0;
        for (int i = 0; i < ratios.length; i++) {
            tops[i] = at;
            at += ratios[i] * getWidth() + (i + 1 < ratios.length ? gap() : 0);
        }
        height = at;
    }

    @Override
    protected void onSizeChanged(int w, int h, int oldW, int oldH) {
        bitmaps.evictAll();
        layoutPages();
        moveTo(x, y);
    }

    private float maxX() {
        return Math.max(0, getWidth() * scale - getWidth());
    }

    private float maxY() {
        return Math.max(0, height * scale - getHeight());
    }

    private void moveTo(float nx, float ny) {
        x = Math.max(0, Math.min(nx, maxX()));
        y = Math.max(0, Math.min(ny, maxY()));
        invalidate();
    }

    @Override
    public boolean onTouchEvent(MotionEvent event) {
        pinch.onTouchEvent(event);
        if (!pinch.isInProgress()) gestures.onTouchEvent(event);
        return true;
    }

    @Override
    public void computeScroll() {
        if (scroller.computeScrollOffset()) {
            moveTo(scroller.getCurrX(), scroller.getCurrY());
            postInvalidateOnAnimation();
        }
    }

    @Override
    protected void onDraw(Canvas canvas) {
        if (!isReady()) return;
        float width = getWidth() * scale;
        // Render sharper when zoomed, capped to keep memory bounded.
        int level = scale > 1.3f ? 2 : 1;
        for (int i = 0; i < tops.length; i++) {
            float top = tops[i] * scale - y;
            float bottom = top + ratios[i] * width;
            if (bottom < 0 || top > getHeight()) continue;
            RectF at = new RectF(-x, top, width - x, bottom);
            long key = i * 4L + level;
            Bitmap bitmap = bitmaps.get(key);
            if (bitmap == null) {
                request(i, level, key);
                bitmap = bitmaps.get(i * 4L + (level == 1 ? 2 : 1));
            }
            if (bitmap == null) {
                paint.setColor(Color.WHITE);
                canvas.drawRect(at, paint);
            } else {
                canvas.drawBitmap(bitmap, null, at, paint);
            }
        }
    }

    private void request(int index, int level, long key) {
        if (closed || !requested.add(key)) return;
        int w = Math.min(getWidth() * level, 2200);
        int h = Math.max(1, Math.min((int) (w * ratios[index]), 4400));
        worker.execute(() -> {
            Bitmap bitmap = null;
            try (PdfRenderer.Page page = renderer.openPage(index)) {
                bitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
                bitmap.eraseColor(Color.WHITE);
                page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
            } catch (RuntimeException | OutOfMemoryError e) {
                bitmap = null;
            }
            Bitmap done = bitmap;
            post(() -> {
                // A failed page stays requested, so that it is not retried on every frame.
                if (done == null) return;
                requested.remove(key);
                bitmaps.put(key, done);
                invalidate();
            });
        });
    }

    void close() {
        if (closed) return;
        closed = true;
        // Queued after any open() in progress; its posted result is ignored once detached.
        worker.execute(() -> {
            if (renderer != null) renderer.close();
        });
        worker.shutdown();
        bitmaps.evictAll();
    }
}
