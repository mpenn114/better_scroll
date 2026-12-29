"""Which interest an item is about, when its `topic` does not say: Spanish articles and football analytics papers.

Keyword rules rather than embeddings: the model is English, and its idea of "about football" is too loose.
"""
import re

# ---- Spanish ------------------------------------------------------------------------------

# Order breaks ties: the narrower subject first.
ES_RULES = {
    "chess": r"\bajedrez|ajedrecista",
    "football": r"\bf[uú]tbol|futbolista|\bchampions\b|\blaliga\b|premier league|bal[oó]n de oro",
    "stats": r"matem[aá]tic|estad[ií]stic|probabilidad|teorema|conjetura|[aá]lgebra|geometr[ií]a|bayesian|n[uú]meros? primos?",
    "ml": r"aprendizaje (autom[aá]tico|profundo|por refuerzo)|redes? neuronal",
    "ai": r"inteligencia artificial|\bIA\b|(?i:chatgpt|openai|anthropic|chatbot)|modelos? de lenguaje",
    "tech": r"(?i:ciber|hacke|software|semiconductor|computaci[oó]n cu[aá]ntica|ordenador(es)? cu[aá]ntico|redes sociales|smartphone)",
    "politics": r"Reino Unido|brit[aá]nic|Starmer|(?i:parlamento|elecciones|electoral|gobierno|presidente|primer ministro"
                r"|uni[oó]n europea|diplom[aá]|arancel|brexit|congreso de los diputados)|\bUE\b|\bONU\b|\bOTAN\b|Trump|Putin|Ucrania",
}
_CASE = {"ai", "politics"}  # acronyms and proper names: matched with their capitals


def classify_es(item: dict, src: dict) -> str | None:
    """The source's fixed subject, else the best keyword match among `about_from`; None: no interest."""
    if src.get("about"):
        return src["about"]
    best, best_score = None, 1
    for about, pattern in ES_RULES.items():
        if about not in src.get("about_from", ES_RULES):
            continue
        flags = 0 if about in _CASE else re.I
        title = len(re.findall(pattern, item["title"], flags))
        body = len(re.findall(pattern, item["summary"], flags))
        score = 3 * title + body  # one title hit, or two in the summary
        if score > best_score:
            best, best_score = about, score
    return best


# Story-level names that do not identify a story.
_COMMON_NAMES = set("el la los las un una por qué cómo quién cuál así tras es en de del al a y o no si con para sobre "
                    "españa europa estados unidos ee uu eeuu ue onu gobierno presidente".split())


def story_names(title: str) -> set[str]:
    """Capitalised words that tie two headlines to one story ('Cuba')."""
    return {w.lower() for w in re.findall(r"\b[A-ZÁÉÍÓÚÑ][\wáéíóúñü]{2,}", title)} - _COMMON_NAMES


# ---- Football analytics papers ------------------------------------------------------------

_NOT_ASSOCIATION = re.compile(
    r"american football|gridiron|\bNFL\b|national football league|australian (rules )?football|\bAFL\b|quarterback"
    r"|college football|\bNCAA\b|gaelic|robocup|robot|humanoid|quadruped|isometric immersion|footballs\b"
    r"|football chess|chat room", re.I)
_SUBJECT = re.compile(
    r"\bsoccer|\bfootball|expected goals|premier league|\bla liga\b|serie a\b|bundesliga|\bUEFA\b|\bFIFA\b", re.I)
_CONTEXT = re.compile(r"\b(match(es)?|players?|teams?|leagues?|goals?|shots?|pass(es|ing)?|pitch|tournaments?)\b", re.I)
_ANALYTIC = [re.compile(p, re.I) for p in (
    r"bayes|posterior|hierarchical|\bprior\b", r"forecast|predict", r"\brating|ranking|\belo\b|glicko|bradley.terry",
    r"tracking data|event data|spatio.?temporal|trajector|positional data", r"expected (goals|threat)|\bxG\b|action valu",
    r"tactic|\bpass(es|ing)?\b|possession|pressing|set.?piece|corner kick|penalt", r"player (evaluation|performance|valuation|value)|transfer|scout|injur",
    r"statistic|regression|\bmodel(s|ling)?\b|estimat|causal|poisson|simulation|network", r"\bdata\b|empirical|evidence",
)]
_OTHER_SPORT = re.compile(r"handball|basketball|cricket|tennis|lacrosse|volleyball|hockey|baseball|rugby", re.I)
# Video, rendering and dialogue systems that use football footage as a test bed rather than study the game.
_MEDIA = re.compile(r"commentary|broadcast video|video (understanding|retrieval|generat|question)|mesh|pose estimation"
                    r"|novel view|reconstruction|multi-object tracking|vision.language|moment retrieval|video (LLM|MLLM)"
                    r"|football management", re.I)


def football_paper(title: str, abstract: str, category: str = "") -> bool:
    """About association football data: football in the title, or repeatedly in the abstract (not a passing
    example), with something analytic in it."""
    text = f"{title} {abstract}"
    if _NOT_ASSOCIATION.search(text) or (_OTHER_SPORT.search(title) and not _SUBJECT.search(title)):
        return False
    in_title = bool(_SUBJECT.search(title))
    if not in_title and len(_SUBJECT.findall(abstract)) < 3:
        return False
    if not _CONTEXT.search(text):
        return False
    hits = sum(bool(p.search(text)) for p in _ANALYTIC)
    if _MEDIA.search(title):
        return False
    if category.startswith(("cs.CV", "cs.MM", "cs.GR", "cs.CL", "cs.HC", "cs.IR", "cs.RO", "cs.DB")):
        return category == "cs.CV" and hits >= 4 and not _MEDIA.search(text)
    return hits >= 2


def tag(items: list[dict], sources: dict[str, dict]) -> list[dict]:
    """Set `about`, dropping Spanish items that fit no interest. Items of removed sources pass through."""
    out = []
    for it in items:
        src = sources.get(it["source"])
        if src is None:
            out.append(it)
            continue
        it.pop("about", None)
        if src.get("lang") == "es":
            about = classify_es(it, src)
            if not about:
                continue
            it["about"] = about
        elif it["kind"] == "paper":
            if it["source"] == "arxiv-football" or football_paper(it["title"], it["summary"]):
                it["about"] = "football"
                # Kept for months and backfilled, so they age from publication and never look new.
                it["firstSeen"] = it["publishedAt"]
            elif src.get("football_only"):
                continue
        out.append(it)
    return out
