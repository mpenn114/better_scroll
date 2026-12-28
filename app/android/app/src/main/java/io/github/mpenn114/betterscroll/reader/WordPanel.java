package io.github.mpenn114.betterscroll.reader;

import android.app.AlertDialog;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageButton;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import com.google.mlkit.common.model.DownloadConditions;
import com.google.mlkit.common.model.RemoteModelManager;
import com.google.mlkit.nl.translate.TranslateLanguage;
import com.google.mlkit.nl.translate.TranslateRemoteModel;
import com.google.mlkit.nl.translate.Translation;
import com.google.mlkit.nl.translate.Translator;
import com.google.mlkit.nl.translate.TranslatorOptions;
import io.github.mpenn114.betterscroll.R;
import java.util.List;

/**
 * The panel over the bottom of a Spanish article: the tapped word, its meanings, a star to save it
 * and a translation of its sentence. Translation is ML Kit's on-device model: the text stays on the
 * phone, and only the model is downloaded, once, after asking.
 */
final class WordPanel {
    interface Listener {
        boolean isSaved(String id);

        void save(String id, String word, SpanishDictionary.Entry entry, String sentence, boolean on);

        void openLink(String link);
    }

    private final Context context;
    private final Listener listener;
    private final SpanishDictionary dictionary;
    private final int surface, ink, ink2, line, accent;

    private final LinearLayout root;
    private final LinearLayout body;
    private final ScrollView scroll;
    private final TextView wordView;
    private final ImageButton star;
    private Translator translator;
    private int shown; // which word is up, so that a late translation is dropped

    WordPanel(Context context, FrameLayout parent, boolean dark, Listener listener) {
        this.context = context;
        this.listener = listener;
        dictionary = new SpanishDictionary(context.getAssets());
        // Same tokens as app/src/styles.css
        surface = Color.parseColor(dark ? "#1f1d1a" : "#fffdf8");
        ink = Color.parseColor(dark ? "#eee9df" : "#1d1b18");
        ink2 = Color.parseColor(dark ? "#aaa294" : "#5f5a51");
        line = Color.parseColor(dark ? "#37332d" : "#ded8cb");
        accent = Color.parseColor(dark ? "#7cc4ae" : "#1f5c4d");

        root = new LinearLayout(context);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(surface);
        root.setClickable(true); // taps on the panel never reach the page
        root.setElevation(dp(8));
        root.setContentDescription("Word panel");

        View rule = new View(context);
        rule.setBackgroundColor(ink);
        root.addView(rule, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(1)));

        LinearLayout head = new LinearLayout(context);
        head.setGravity(Gravity.CENTER_VERTICAL);
        head.setPadding(dp(20), dp(6), dp(6), 0);
        wordView = text(22, ink);
        wordView.setTypeface(Typeface.SERIF, Typeface.BOLD);
        head.addView(wordView, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        star = icon(R.drawable.ic_reader_star, "Save word");
        head.addView(star);
        ImageButton close = icon(R.drawable.ic_reader_close, "Close word");
        close.setOnClickListener(v -> hide());
        head.addView(close);
        root.addView(head);

        body = new LinearLayout(context);
        body.setOrientation(LinearLayout.VERTICAL);
        body.setPadding(dp(20), 0, dp(20), dp(12));
        scroll = new ScrollView(context) {
            @Override
            protected void onMeasure(int width, int height) {
                int limit = Math.round(parent.getHeight() * 0.42f);
                super.onMeasure(width, MeasureSpec.makeMeasureSpec(limit, MeasureSpec.AT_MOST));
            }
        };
        scroll.addView(body);
        root.addView(scroll);
        root.setVisibility(View.GONE);
        parent.addView(root, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM));
    }

    boolean isShowing() {
        return root.getVisibility() == View.VISIBLE;
    }

    int height() {
        return root.getHeight();
    }

    void hide() {
        if (!isShowing()) return;
        shown++;
        root.setVisibility(View.GONE);
        if (onHidden != null) onHidden.run();
    }

    Runnable onHidden;

    void show(String word, String sentence, String link) {
        int current = ++shown;
        List<SpanishDictionary.Entry> entries = dictionary.lookup(word);
        wordView.setText(word);
        body.removeAllViews();
        scroll.scrollTo(0, 0);

        if (entries.isEmpty()) {
            star.setVisibility(View.GONE);
            body.addView(paragraph("Not in the dictionary.", 15, ink2));
        } else {
            SpanishDictionary.Entry first = entries.get(0);
            String id = SpanishWords.normalise(first.lemma) + "|" + first.pos;
            star.setVisibility(View.VISIBLE);
            drawStar(listener.isSaved(id));
            star.setOnClickListener(v -> {
                boolean on = !listener.isSaved(id);
                listener.save(id, word, first, sentence, on);
                drawStar(on);
            });
            for (SpanishDictionary.Entry e : entries) {
                String about = e.lemma + " · " + e.pos + (e.form.isEmpty() ? "" : " · " + e.form);
                body.addView(paragraph(about, 13, ink2));
                body.addView(paragraph(e.gloss, 17, ink));
            }
        }

        if (!link.isEmpty()) {
            Button open = action("Open link");
            open.setOnClickListener(v -> {
                hide();
                listener.openLink(link);
            });
            body.addView(open);
        }
        if (!sentence.isEmpty()) {
            Button translate = action("Translate sentence");
            TextView out = paragraph("", 16, ink);
            out.setVisibility(View.GONE);
            translate.setOnClickListener(v -> translate(current, sentence, translate, out));
            body.addView(translate);
            body.addView(out);
        }
        root.setVisibility(View.VISIBLE);
    }

    private SharedPreferences prefs() {
        return context.getSharedPreferences("spanish", Context.MODE_PRIVATE);
    }

    private void translate(int current, String sentence, Button button, TextView out) {
        button.setEnabled(false);
        TranslateRemoteModel model = new TranslateRemoteModel.Builder(TranslateLanguage.SPANISH).build();
        RemoteModelManager.getInstance().isModelDownloaded(model)
            .addOnSuccessListener(present -> {
                if (current != shown) return;
                if (present || prefs().getBoolean("download_ok", false)) {
                    run(current, sentence, button, out, present);
                    return;
                }
                new AlertDialog.Builder(context)
                    .setMessage("Translating sentences needs a one-off download of about 30 MB from Google. It then works offline.")
                    .setPositiveButton("Download", (d, w) -> {
                        prefs().edit().putBoolean("download_ok", true).apply();
                        if (current == shown) run(current, sentence, button, out, false);
                    })
                    .setNegativeButton("Not now", null)
                    .setOnDismissListener(d -> button.setEnabled(true))
                    .show();
            })
            .addOnFailureListener(e -> failed(current, button, out));
    }

    private void run(int current, String sentence, Button button, TextView out, boolean present) {
        button.setEnabled(false);
        say(out, present ? "Translating…" : "Downloading…");
        if (translator == null) {
            translator = Translation.getClient(new TranslatorOptions.Builder()
                .setSourceLanguage(TranslateLanguage.SPANISH)
                .setTargetLanguage(TranslateLanguage.ENGLISH)
                .build());
        }
        translator.downloadModelIfNeeded(new DownloadConditions.Builder().build())
            .onSuccessTask(done -> translator.translate(sentence))
            .addOnSuccessListener(english -> {
                if (current != shown) return;
                button.setVisibility(View.GONE);
                say(out, english + "\n\nTranslated on this phone by Google Translate.");
            })
            .addOnFailureListener(e -> failed(current, button, out));
    }

    private void failed(int current, Button button, TextView out) {
        if (current != shown) return;
        button.setEnabled(true);
        say(out, "Couldn’t translate. The first download needs a connection.");
    }

    private void say(TextView out, String message) {
        out.setText(message);
        out.setVisibility(View.VISIBLE);
    }

    void close() {
        if (translator != null) translator.close();
        translator = null;
    }

    private void drawStar(boolean on) {
        star.setImageResource(on ? R.drawable.ic_reader_star_filled : R.drawable.ic_reader_star);
        star.setImageTintList(ColorStateList.valueOf(on ? accent : ink));
        star.setContentDescription(on ? "Remove saved word" : "Save word");
    }

    private int dp(int value) {
        return Math.round(value * context.getResources().getDisplayMetrics().density);
    }

    private TextView text(int sp, int colour) {
        TextView t = new TextView(context);
        t.setTextSize(sp);
        t.setTextColor(colour);
        return t;
    }

    private TextView paragraph(String value, int sp, int colour) {
        TextView t = text(sp, colour);
        t.setText(value);
        t.setPadding(0, dp(2), 0, dp(4));
        return t;
    }

    private Button action(String label) {
        Button b = new Button(context, null, android.R.attr.borderlessButtonStyle);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(15);
        b.setTextColor(accent);
        b.setMinHeight(dp(48));
        b.setMinimumHeight(dp(48));
        GradientDrawable box = new GradientDrawable();
        box.setStroke(dp(1), line);
        box.setCornerRadius(dp(10));
        b.setBackground(box);
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        p.topMargin = dp(8);
        b.setLayoutParams(p);
        return b;
    }

    private ImageButton icon(int drawable, String description) {
        ImageButton b = new ImageButton(context);
        b.setImageResource(drawable);
        b.setImageTintList(ColorStateList.valueOf(ink));
        b.setContentDescription(description);
        TypedValue ripple = new TypedValue();
        context.getTheme().resolveAttribute(android.R.attr.selectableItemBackgroundBorderless, ripple, true);
        b.setBackgroundResource(ripple.resourceId);
        b.setLayoutParams(new LinearLayout.LayoutParams(dp(48), dp(48)));
        return b;
    }
}
