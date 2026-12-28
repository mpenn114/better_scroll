package io.github.mpenn114.betterscroll.reader;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class ReaderRulesTest {
    private static final String ARTICLE = "https://www.example.com/news/story";

    @Test
    public void httpsOnly() {
        assertEquals("https://a.b/c", Urls.toHttps("http://a.b/c"));
        assertEquals("https://a.b/c", Urls.toHttps("HTTPS://a.b/c"));
        for (String bad : new String[] {"mailto:x@y.z", "intent://x", "market://x", "file:///etc/hosts", "javascript:1", null}) {
            assertNull(Urls.toHttps(bad));
        }
    }

    @Test
    public void keysIgnoreFragmentsAndTracking() {
        assertEquals(Urls.key(ARTICLE), Urls.key("http://example.com/news/story/?utm_source=x&at_medium=RSS#top"));
        assertFalse(Urls.key("https://x.com/item?id=1").equals(Urls.key("https://x.com/item?id=2")));
    }

    @Test
    public void pdfAddresses() {
        assertTrue(Urls.looksLikePdf("https://x.org/a/Paper.PDF?x=1"));
        assertTrue(Urls.looksLikePdf("https://arxiv.org/pdf/2501.00001"));
        assertFalse(Urls.looksLikePdf("https://arxiv.org/abs/2501.00001"));
    }

    @Test
    public void followsRedirectsButNotTaps() {
        ArticleTracker t = new ArticleTracker(ARTICLE);
        t.navigation(ARTICLE, "https://example.com/news/story-moved", false, true);
        assertTrue(t.isArticle("https://example.com/news/story-moved"));
        t.navigation(ARTICLE, "https://example.com/other", true, false);
        t.navigation(ARTICLE, "https://example.com/other-final", false, true);
        t.settled("https://example.com/other-final");
        assertFalse(t.isArticle("https://example.com/other"));
        assertFalse(t.isArticle("https://example.com/other-final"));
        assertTrue(t.isArticle(ARTICLE)); // after going back
    }

    @Test
    public void fallbackIsUsedOnceAndCountsAsTheArticle() {
        ArticleTracker t = new ArticleTracker("https://arxiv.org/html/2501.00001", "http://arxiv.org/pdf/2501.00001");
        assertNull(t.takeFallback("https://example.com/unrelated"));
        assertEquals("https://arxiv.org/pdf/2501.00001", t.takeFallback("https://arxiv.org/html/2501.00001"));
        assertTrue(t.isArticle("https://arxiv.org/pdf/2501.00001"));
        assertNull(t.takeFallback("https://arxiv.org/pdf/2501.00001"));
    }

    @Test
    public void noFallbackAfterTappingElsewhere() {
        ArticleTracker t = new ArticleTracker(ARTICLE, "https://example.com/copy");
        t.navigation(ARTICLE, "https://example.com/other", true, false);
        assertNull(t.takeFallback(ARTICLE));
    }

    @Test
    public void thePdfOfTheSameAbstractCounts() {
        ArticleTracker t = new ArticleTracker("https://arxiv.org/abs/2501.00001v2");
        t.navigation("https://arxiv.org/abs/2501.00001v2", "https://arxiv.org/pdf/2501.00001", true, false);
        assertTrue(t.isArticle("https://arxiv.org/pdf/2501.00001"));
        assertTrue(t.isArticle("https://arxiv.org/pdf/2501.00001v2.pdf"));
        assertFalse(t.isArticle("https://arxiv.org/pdf/2501.00002"));
        assertFalse(new ArticleTracker(ARTICLE).isArticle("https://arxiv.org/pdf/2501.00001"));
        assertTrue(Urls.isPdfOfAbstract("https://arxiv.org/abs/math/0309136", "https://arxiv.org/pdf/math/0309136v1"));
    }

    @Test
    public void passesThroughConsentWalls() {
        ArticleTracker t = new ArticleTracker(ARTICLE);
        String wall = "https://consent.example.net/collect";
        t.navigation(ARTICLE, wall, false, true);
        assertFalse(t.isArticle(wall));
        t.navigation(wall, "https://example.com/news/story?accepted=1", true, false);
        assertTrue(t.isArticle("https://example.com/news/story?accepted=1"));
    }
}
