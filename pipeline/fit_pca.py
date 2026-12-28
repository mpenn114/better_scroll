"""One-off: fit the committed PCA projection on a corpus from the configured feeds.

Run from the repo root: python -m pipeline.fit_pca
Refitting changes embVersion and resets the on-device meaning of learned embedding weights.
"""
import logging
from datetime import datetime, timezone

import numpy as np

from . import parse
from .__main__ import load_config
from .embed import DIM, PCA_PATH, embed_text, raw_embed
from .fetch import fetch_all


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    config = load_config()
    # Widen the corpus: ignore age limits, per-source caps and relevance thresholds.
    parse.LIFETIME_DAYS.update({k: 400 for k in parse.LIFETIME_DAYS})
    config["relevance"]["min_score"] = 0
    for s in config["sources"]:
        s["max_items"] = 100
    results = fetch_all(config, datetime.now(timezone.utc))
    corpus = sorted({embed_text(it) for r in results.values() for it in r["items"]})
    x = raw_embed(corpus).astype(np.float64)
    mean = x.mean(axis=0)
    _, s, vt = np.linalg.svd(x - mean, full_matrices=False)
    matrix = vt[:DIM]
    matrix *= np.sign(matrix[np.arange(DIM), np.abs(matrix).argmax(axis=1)])[:, None]
    np.savez_compressed(PCA_PATH, mean=mean.astype(np.float32), matrix=matrix.astype(np.float32))
    print(f"corpus={len(corpus)} explained={(s[:DIM] ** 2).sum() / (s ** 2).sum():.3f} bytes={PCA_PATH.stat().st_size}")


if __name__ == "__main__":
    main()
