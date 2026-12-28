package io.github.mpenn114.betterscroll.reader;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Dictionary keys, shard names and the fallbacks for words that are not listed. Keep in step with
 * app/src/spanish/dict.ts, which does the same for the web app.
 */
final class SpanishWords {
    private SpanishWords() {}

    private static final String[] CLITICS = {"nos", "los", "las", "les", "me", "te", "se", "lo", "la", "le", "os"};

    static String normalise(String word) {
        String s = Normalizer.normalize(word, Normalizer.Form.NFC).toLowerCase(Locale.forLanguageTag("es"));
        return s.replace('’', '\'').replace('‐', '-').replace('‑', '-').replaceAll("^[^\\p{L}]+|[^\\p{L}\\p{M}]+$", "");
    }

    static String shard(String key) {
        String s = Normalizer.normalize(key, Normalizer.Form.NFD).replaceAll("\\p{M}", "");
        if (s.isEmpty() || !az(s.charAt(0))) return "__";
        return "" + s.charAt(0) + (s.length() > 1 && az(s.charAt(1)) ? s.charAt(1) : '_');
    }

    private static boolean az(char c) {
        return c >= 'a' && c <= 'z';
    }

    /** Removes acute accents only: ñ and ü are letters in their own right. */
    static String unaccent(String s) {
        return Normalizer.normalize(Normalizer.normalize(s, Normalizer.Form.NFD).replace("\u0301", ""), Normalizer.Form.NFC);
    }

    /** Verb forms that may be left after taking one or two attached pronouns off, likeliest first. */
    static List<String> withoutClitics(String key) {
        Set<String> out = new LinkedHashSet<>();
        strip(key, 2, out);
        return new ArrayList<>(out);
    }

    private static void strip(String s, int depth, Set<String> out) {
        for (String c : CLITICS) {
            if (!s.endsWith(c) || s.length() - c.length() < 2) continue;
            String stem = s.substring(0, s.length() - c.length());
            out.add(stem);
            out.add(unaccent(stem));
            if (c.equals("nos") && stem.endsWith("mo")) out.add(unaccent(stem) + "s"); // vámonos
            if (depth > 1) strip(stem, depth - 1, out);
        }
    }
}
