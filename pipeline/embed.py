"""Sentence embeddings, fixed PCA projection and int8 packing."""
import base64
import hashlib
import os
from pathlib import Path

import numpy as np

MODEL = "BAAI/bge-small-en-v1.5"
DIM = 48
PCA_PATH = Path(__file__).with_name("pca.npz")
# The model and projection are English. Spanish text lands in roughly the right place once the average
# Spanish-minus-English difference of translated headlines (es_pairs.tsv) is taken off.
ES_PAIRS_PATH = Path(__file__).with_name("es_pairs.tsv")


def emb_version(path: Path = PCA_PATH) -> str:
    return f"bge-small-en-v1.5-pca{DIM}-{hashlib.sha1(path.read_bytes()).hexdigest()[:8]}"


def embed_text(item: dict) -> str:
    return f"{item['title']}. {item['summary'][:600]}"


def raw_embed(texts: list[str]) -> np.ndarray:
    from fastembed import TextEmbedding

    model = TextEmbedding(MODEL, cache_dir=os.environ.get("FASTEMBED_CACHE_PATH"))
    return np.array(list(model.embed(texts, batch_size=64)), dtype=np.float32)


# Anchor descriptions for the topic filter, compared in the full (unprojected) embedding space.
ON_TOPIC = [
    "artificial intelligence and large language models", "software programming and open source developer tools",
    "computer security, hacking and data breaches", "computer hardware, chips, electronics and networking",
    "science research in physics, biology, space and mathematics", "statistics, probability and machine learning",
    "technology companies, internet and apps",
    "programming languages, databases, operating systems and video games software",
    "retro computing and hobby engineering projects",
]
OFF_TOPIC = [
    "war, military strikes and foreign policy", "elections, government and politics",
    "crime, courts, police and immigration", "health, diet and lifestyle", "sport",
    "economy, taxes, housing and jobs", "death of a public figure, obituary", "history, art, culture and travel",
]


# Current affairs: key headlines and analysis versus soft news.
NEWS_ON = [
    "government policy and parliament", "elections and political parties", "economy, inflation, jobs, taxes and markets",
    "war, military strikes and international conflict", "diplomacy and foreign relations",
    "public services: health service, schools, housing and transport policy", "climate change and energy policy",
    "major disaster with many casualties",
]
NEWS_OFF = [
    "celebrity and entertainment gossip", "royal family", "an individual crime or court case",
    "lifestyle, shopping, travel and consumer advice", "sport", "weather forecast",
    "heartwarming human interest story", "television, film, music and arts", "personal tragedy or accident",
]


def on_topic(titles: list[str], on: list[str] = ON_TOPIC, off: list[str] = OFF_TOPIC) -> list[bool]:
    """True where a title is closer to some tech/science anchor than to every off-topic one."""
    def unit(v):
        return v / np.linalg.norm(v, axis=1, keepdims=True)

    v = unit(raw_embed(on + off + titles))
    a, b, t = np.split(v, [len(on), len(on) + len(off)])
    return [bool(x) for x in (t @ a.T).max(axis=1) > (t @ b.T).max(axis=1)]


def project(x: np.ndarray, mean: np.ndarray, matrix: np.ndarray) -> np.ndarray:
    y = (x - mean) @ matrix.T
    return y / np.maximum(np.linalg.norm(y, axis=1, keepdims=True), 1e-12)


def pack(v: np.ndarray) -> str:
    return base64.b64encode(np.clip(np.rint(v * 127), -127, 127).astype(np.int8).tobytes()).decode()


def unpack(s: str) -> np.ndarray:
    v = np.frombuffer(base64.b64decode(s), dtype=np.int8).astype(np.float32)
    return v / max(float(np.linalg.norm(v)), 1e-12)


def unit_rows(v: np.ndarray) -> np.ndarray:
    return v / np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-12)


def spanish_offset() -> np.ndarray:
    pairs = [line.split("\t") for line in ES_PAIRS_PATH.read_text(encoding="utf-8").splitlines() if line]
    english, spanish = (unit_rows(raw_embed([p[i] for p in pairs])) for i in (0, 1))
    return (spanish - english).mean(axis=0)


def add_embeddings(items: list[dict]) -> int:
    """Embed every item lacking `emb`; returns how many were computed."""
    todo = [it for it in items if not it.get("emb")]
    if todo:
        raw = raw_embed([embed_text(it) for it in todo])
        spanish = [i for i, it in enumerate(todo) if it.get("lang") == "es"]
        if spanish:
            raw[spanish] = unit_rows(unit_rows(raw[spanish]) - spanish_offset())
        with np.load(PCA_PATH) as z:
            vecs = project(raw, z["mean"], z["matrix"])
        for it, v in zip(todo, vecs):
            it["emb"] = pack(v)
    return len(todo)
