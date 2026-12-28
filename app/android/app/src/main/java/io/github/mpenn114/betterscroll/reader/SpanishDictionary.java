package io.github.mpenn114.betterscroll.reader;

import android.content.res.AssetManager;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** The bundled Spanish to English dictionary: one JSON file per first two letters. */
final class SpanishDictionary {
    static final class Entry {
        final String lemma, pos, gloss, form;

        Entry(String lemma, String pos, String gloss, String form) {
            this.lemma = lemma;
            this.pos = pos;
            this.gloss = gloss;
            this.form = form;
        }
    }

    private final AssetManager assets;
    private final Map<String, JSONObject> shards = new HashMap<>();

    SpanishDictionary(AssetManager assets) {
        this.assets = assets;
    }

    /** Empty when the word, and every fallback for it, is missing. */
    List<Entry> lookup(String word) {
        String key = SpanishWords.normalise(word);
        List<Entry> found = get(key);
        if (!found.isEmpty()) return found;
        for (String stem : SpanishWords.withoutClitics(key)) {
            List<Entry> verbs = new ArrayList<>();
            for (Entry e : get(stem)) if (e.pos.startsWith("v")) verbs.add(e);
            if (!verbs.isEmpty()) return verbs;
        }
        if (key.contains("-")) {
            for (String part : key.split("-")) {
                found = get(part);
                if (!found.isEmpty()) return found;
            }
        }
        return new ArrayList<>();
    }

    private List<Entry> get(String key) {
        List<Entry> out = new ArrayList<>();
        if (key.isEmpty()) return out;
        String name = SpanishWords.shard(key);
        JSONObject shard = shards.get(name);
        if (shard == null) {
            shard = load(name);
            shards.put(name, shard);
        }
        JSONArray list = shard.optJSONArray(key);
        for (int i = 0; list != null && i < Math.min(list.length(), 4); i++) {
            JSONArray e = list.optJSONArray(i);
            if (e != null) out.add(new Entry(e.optString(0), e.optString(1), e.optString(2), e.optString(3)));
        }
        return out;
    }

    private JSONObject load(String name) {
        try (InputStream in = assets.open("public/dict/es/" + name + ".json")) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[16384];
            for (int n; (n = in.read(buffer)) > 0; ) out.write(buffer, 0, n);
            return new JSONObject(new String(out.toByteArray(), StandardCharsets.UTF_8));
        } catch (IOException | JSONException e) {
            return new JSONObject(); // no words start like this
        }
    }
}
