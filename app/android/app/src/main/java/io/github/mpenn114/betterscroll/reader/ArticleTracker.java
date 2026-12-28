package io.github.mpenn114.betterscroll.reader;

import java.util.HashSet;
import java.util.Set;

/** Decides whether what is on screen is still the article that was originally opened. */
final class ArticleTracker {
    private final Set<String> accepted = new HashSet<>();
    private boolean userNavigated = false;

    ArticleTracker(String url) {
        accepted.add(Urls.key(url));
    }

    /** A link or form navigation. {@code from} is the page on screen when it started. */
    void navigation(String from, String to, boolean gesture, boolean redirect) {
        if (gesture && !redirect) {
            // Leaving a consent wall leads back to the article; any other tap leads somewhere else.
            if (!userNavigated && Urls.looksLikeConsent(from)) accept(to);
            else userNavigated = true;
        } else if (!userNavigated) {
            accept(to);
        }
    }

    /** A page finished, or the address changed, without the user having just touched the screen. */
    void settled(String url) {
        if (!userNavigated) accept(url);
    }

    boolean isArticle(String url) {
        return !Urls.looksLikeConsent(url) && accepted.contains(Urls.key(url));
    }

    private void accept(String url) {
        String k = Urls.key(url);
        if (!k.isEmpty()) accepted.add(k);
    }
}
