package io.github.mpenn114.betterscroll.reader;

import android.content.Intent;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;

@CapacitorPlugin(name = "ArticleReader")
public class ArticleReaderPlugin extends Plugin {

    /** openedAt of the reader this process is waiting for; 0 after process death, so its result stays pending. */
    private long liveId = 0;

    @PluginMethod
    public void open(PluginCall call) {
        String url = Urls.toHttps(call.getString("url"));
        if (url == null) {
            call.reject("Only http(s) URLs can be opened");
            return;
        }
        if (liveId != 0) {
            call.reject("The reader is already open");
            return;
        }
        liveId = System.currentTimeMillis();
        Intent intent = new Intent(getContext(), ReaderActivity.class)
            .putExtra(ReaderActivity.EXTRA_URL, url)
            .putExtra(ReaderActivity.EXTRA_FALLBACK_URL, call.getString("fallbackUrl"))
            .putExtra(ReaderActivity.EXTRA_TITLE, call.getString("title", ""))
            .putExtra(ReaderActivity.EXTRA_DARK, "dark".equals(call.getString("theme")))
            .putExtra(ReaderActivity.EXTRA_MEASURE, call.getBoolean("measure", true))
            .putExtra(ReaderActivity.EXTRA_OPENED_AT, liveId)
            .putExtra(ReaderActivity.EXTRA_CAN_DOWNVOTE, call.getBoolean("downvote", false))
            .putExtra(ReaderActivity.EXTRA_SPANISH, call.getBoolean("spanish", false))
            .putStringArrayListExtra(ReaderActivity.EXTRA_SAVED_WORDS, strings(call.getArray("savedWordIds")));
        startActivityForResult(call, intent, "closed");
    }

    private static ArrayList<String> strings(JSArray array) {
        ArrayList<String> out = new ArrayList<>();
        for (int i = 0; array != null && i < Math.min(array.length(), 5000); i++) out.add(array.optString(i));
        return out;
    }

    @ActivityCallback
    private void closed(PluginCall call, ActivityResult ignored) {
        if (call == null || liveId == 0) return;
        JSObject result = ResultStore.take(getContext(), liveId);
        liveId = 0;
        if (result != null) call.resolve(result);
        else call.reject("The reader closed without a result");
    }

    @PluginMethod
    public void takePending(PluginCall call) {
        JSArray results = new JSArray();
        for (JSObject result : ResultStore.takeAll(getContext(), liveId)) results.put(result);
        call.resolve(new JSObject().put("results", results));
    }
}
