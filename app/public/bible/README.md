# Bible text

Built by `python3 -I tools/build_bible.py`; do not edit the JSON by hand. Both texts are
unaltered apart from removing footnotes, cross-references and word-level markup.
Licences checked on the publishers' own pages, December 2026.

| Folder | Translation | Source | Licence statement |
|---|---|---|---|
| `bsb/` | Berean Standard Bible | https://bereanbible.com/bsb_usfm.zip | "The Berean Bible and Majority Bible texts are officially placed into the public domain as of April 30, 2023." (https://berean.bible/licensing.htm). "All uses are freely permitted." (https://berean.bible/terms.htm) |
| `web/` | World English Bible, British Edition | https://ebible.org/Scriptures/engwebpb_usfm.zip | "The World English Bible British Edition is not copyrighted. It is in the Public Domain. However \"World English Bible\" is a Trademark." (https://ebible.org/find/details.php?id=engwebpb, and copr.htm in the archive). The name may not be used for a changed text. |

NIV is copyrighted and is not included; the app only links to it on biblegateway.com.
The KJV is also left out (Crown rights in the UK).

Some verses (for example Matthew 17:21) are absent because the translation's source text omits
them; the build lists them and leaves the gap in numbering.
