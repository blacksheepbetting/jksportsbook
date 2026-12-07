#!/usr/bin/env python3
"""Refresh the public NHL schedule snapshot used by the static site."""

import json
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

SOURCE_URL = "https://api-web.nhle.com/v1/score"
SCHEDULE_PAGE = "https://www.nhl.com/schedule"
ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "data" / "nhl-schedule.json"
EASTERN = ZoneInfo("America/New_York")
FINAL_STATES = {"OFF", "FINAL"}
LIVE_STATES = {"LIVE", "CRIT"}


def parse_start(value):
    if not value:
        return None
    parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def score(team, completed):
    value = team.get("score")
    if not completed or value is None:
        return None
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def fetch_day(day):
    url = SOURCE_URL + "/" + day.isoformat()
    request = urllib.request.Request(
        url,
        headers={
            "Accept": "application/json",
            "Referer": "https://www.nhl.com/",
            "User-Agent": "Mozilla/5.0 (compatible; JKSPORTSBOOK schedule refresh)",
        },
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        payload = json.load(response)
    games = payload.get("games")
    if not isinstance(games, list):
        raise ValueError("NHL scoreboard response did not contain a games list for " + day.isoformat())
    return games


def main():
    today = datetime.now(EASTERN).date()
    games = []
    seen = set()
    for offset in range(8):
        game_day = today + timedelta(days=offset)
        for raw_game in fetch_day(game_day):
            game_id = str(raw_game.get("id") or raw_game.get("gameId") or "")
            if game_id and game_id in seen:
                continue
            start = parse_start(raw_game.get("startTimeUTC"))
            if not start:
                continue
            local_start = start.astimezone(EASTERN)
            if local_start.date() < today or local_start.date() >= today + timedelta(days=8):
                continue
            away = raw_game.get("awayTeam") or {}
            home = raw_game.get("homeTeam") or {}
            away_team = away.get("abbrev")
            home_team = home.get("abbrev")
            if not away_team or not home_team:
                continue
            state = str(raw_game.get("gameState") or "FUT").upper()
            completed = state in FINAL_STATES
            if game_id:
                seen.add(game_id)
            games.append({
                "id": game_id,
                "season": raw_game.get("season"),
                "week": local_start.date().isoformat(),
                "date": local_start.date().isoformat(),
                "weekday": local_start.strftime("%A"),
                "time": local_start.strftime("%H:%M"),
                "commenceAt": start.isoformat().replace("+00:00", "Z"),
                "awayTeam": away_team,
                "homeTeam": home_team,
                "awayScore": score(away, completed),
                "homeScore": score(home, completed),
                "live": state in LIVE_STATES,
                "completed": completed,
            })
    games.sort(key=lambda game: game["commenceAt"])
    payload = {
        "source": "NHL public scoreboard feed",
        "sourceUrl": SCHEDULE_PAGE,
        "updatedAt": datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
        "games": games,
    }
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    print("Wrote " + str(len(games)) + " NHL games for the next eight days to " + str(OUTPUT))


if __name__ == "__main__":
    main()
