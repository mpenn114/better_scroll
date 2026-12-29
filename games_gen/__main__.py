import argparse
import datetime as dt
import json
from pathlib import Path
from zoneinfo import ZoneInfo

from . import challenge, chess_daily, code, lineup, posterior, target

GAMES = {"challenge": challenge.generate, "code": code.generate, "target": target.generate,
         "lineup": lineup.generate, "chess": chess_daily.generate, "posterior": posterior.generate}


def day(date: str) -> dict:
    return {"date": date, **{name: fn(date) for name, fn in GAMES.items()}}


def main(argv=None):
    ap = argparse.ArgumentParser(prog="games_gen")
    ap.add_argument("--out", required=True)
    ap.add_argument("--date", help="YYYY-MM-DD (default: today, Europe/London)")
    ap.add_argument("--days", type=int, default=7, help="days up to and including --date")
    args = ap.parse_args(argv)
    today = dt.date.fromisoformat(args.date) if args.date else dt.datetime.now(ZoneInfo("Europe/London")).date()
    dates = [(today - dt.timedelta(days=i)).isoformat() for i in range(-1, args.days)]
    games = {"version": 1,
             "generatedAt": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z"),
             "days": [day(d) for d in dates]}
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(games, separators=(",", ":"), ensure_ascii=False, allow_nan=False))
    print(f"wrote {len(dates)} days ({dates[-1]} to {dates[0]}) to {out}")


if __name__ == "__main__":
    main()
