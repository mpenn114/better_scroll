package io.github.mpenn114.betterscroll.reader;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** The same cases as app/src/spanish/spanish.test.ts. */
public class SpanishWordsTest {
    @Test
    public void normalises() {
        assertEquals("ñandú", SpanishWords.normalise("¿Ñandú?"));
        assertEquals("café", SpanishWords.normalise("Cafe\u0301,"));
    }

    @Test
    public void shards() {
        assertEquals("nu", SpanishWords.shard("ñu"));
        assertEquals("ar", SpanishWords.shard("árbol"));
        assertEquals("a_", SpanishWords.shard("a"));
        assertEquals("a_", SpanishWords.shard("a-b"));
        assertEquals("__", SpanishWords.shard("2x"));
    }

    @Test
    public void attachedPronouns() {
        assertTrue(SpanishWords.withoutClitics("dámelo").contains("da"));
        assertTrue(SpanishWords.withoutClitics("hablarle").contains("hablar"));
        assertTrue(SpanishWords.withoutClitics("diciéndole").contains("diciendo"));
        assertTrue(SpanishWords.withoutClitics("vámonos").contains("vamos"));
    }
}
