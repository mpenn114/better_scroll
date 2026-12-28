package io.github.mpenn114.betterscroll.reader;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.json.JSONException;

/** Reading results, one per opened reader, kept until the web app has received them. */
final class ResultStore {
    private ResultStore() {}

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("article_reader", Context.MODE_PRIVATE);
    }

    static void save(Context c, long openedAt, JSObject result) {
        prefs(c).edit().putString(Long.toString(openedAt), result.toString()).apply();
    }

    static JSObject take(Context c, long openedAt) {
        String json = prefs(c).getString(Long.toString(openedAt), null);
        prefs(c).edit().remove(Long.toString(openedAt)).apply();
        try {
            return json == null ? null : new JSObject(json);
        } catch (JSONException e) {
            return null;
        }
    }

    /** Everything except the reader that is still open. */
    static List<JSObject> takeAll(Context c, long liveId) {
        List<JSObject> out = new ArrayList<>();
        for (Map.Entry<String, ?> entry : prefs(c).getAll().entrySet()) {
            if (entry.getKey().equals(Long.toString(liveId))) continue;
            JSObject result = take(c, Long.parseLong(entry.getKey()));
            if (result != null) out.add(result);
        }
        return out;
    }
}
