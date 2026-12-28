package io.github.mpenn114.betterscroll.reader;

import java.net.MalformedURLException;
import java.net.URL;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Pure URL rules for the reader (no Android types, so they run in plain unit tests). */
final class Urls {
    private static final List<String> TRACKING = Arrays.asList(
        "fbclid", "gclid", "guccounter", "cmp", "ref", "at_medium", "at_campaign", "at_format", "at_link_id", "at_link_type", "at_ptr_name");

    private Urls() {}

    /** The https form of a web URL, or null for anything that is not http(s). */
    static String toHttps(String url) {
        if (url == null) return null;
        String u = url.trim();
        if (u.regionMatches(true, 0, "https://", 0, 8)) return "https://" + u.substring(8);
        if (u.regionMatches(true, 0, "http://", 0, 7)) return "https://" + u.substring(7);
        return null;
    }

    static String host(String url) {
        try {
            String h = new URL(url).getHost().toLowerCase(Locale.ROOT);
            return h.startsWith("www.") ? h.substring(4) : h;
        } catch (MalformedURLException e) {
            return "";
        }
    }

    /** Comparison key: ignores scheme, "www.", fragment, trailing slash and tracking parameters. */
    static String key(String url) {
        String https = toHttps(url);
        if (https == null) return "";
        try {
            URL u = new URL(https);
            String path = u.getPath().replaceAll("/+$", "");
            List<String> query = new ArrayList<>();
            if (u.getQuery() != null) {
                for (String part : u.getQuery().split("&")) {
                    String name = part.split("=", 2)[0].toLowerCase(Locale.ROOT);
                    if (!part.isEmpty() && !name.startsWith("utm_") && !TRACKING.contains(name)) query.add(part);
                }
            }
            return host(https) + path + (query.isEmpty() ? "" : "?" + String.join("&", query));
        } catch (MalformedURLException e) {
            return "";
        }
    }

    /** By address only; other PDFs are recognised from their content type when WebView offers them for download. */
    static boolean looksLikePdf(String url) {
        try {
            URL u = new URL(url);
            String path = u.getPath().toLowerCase(Locale.ROOT);
            return path.endsWith(".pdf") || (host(url).equals("arxiv.org") && path.startsWith("/pdf/"));
        } catch (MalformedURLException e) {
            return false;
        }
    }

    private static final Pattern ARXIV = Pattern.compile("^arxiv\\.org/(abs|pdf)/(.+?)(v\\d+)?(\\.pdf)?(\\?.*)?$");

    /** True when {@code pdf} is the PDF of the arXiv abstract page {@code abs} (any version). */
    static boolean isPdfOfAbstract(String abs, String pdf) {
        Matcher a = ARXIV.matcher(key(abs));
        Matcher p = ARXIV.matcher(key(pdf));
        return a.matches() && p.matches() && a.group(1).equals("abs") && p.group(1).equals("pdf") && a.group(2).equals(p.group(2));
    }

    static boolean looksLikeConsent(String url) {
        try {
            String h = host(url);
            String path = new URL(url).getPath().toLowerCase(Locale.ROOT);
            return h.startsWith("consent.") || h.startsWith("guce.") || path.contains("consent");
        } catch (MalformedURLException e) {
            return false;
        }
    }
}
