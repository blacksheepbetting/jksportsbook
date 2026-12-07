#!/usr/bin/env python3
"""Refresh the public NBA schedule snapshot used by the static site."""

import json
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

API_URL = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard"
SOURCE_URL = "https://www.espn.com/nba/scoreboard"
ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "data" / "nba-schedule.json"
EASTERN = ZoneInfo("America/New_York")


def numeric_score(value):
    try:
        return int(float(value))
    except (TypeError, ValueError):
        return None


def fetch_day(day):
    query = urllib.parse.urlencode({"dates": day.strftime("%Y%m%d"), "limit": 1000})
    request = urllib.request.Request(
        API_URL + "?" + query,
        headers={
            "Accept": "application/json",
            "User-Agent": "JKSPORTSBOOK schedule refresh (+https://jksportsbook.com)",
        },
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        payload = json.load(response)
    events = payload.get("events")
    if not isinstance(events, list):
        raise ValueError("NBA schedule response did not contain an events list")
    return events


def normalize_event(event):
    raw_date = event.get("date")
    if not raw_date:
        return None
    start = datetime.fromisoformat(raw_date.replace("Z", "+00:00"))
    local_start = start.astimezone(EASTERN)
    competitions = event.get("competitions") or []
    if not competitions:
        return None
    competitors = competitions[0].get("competitors") or []
    away = next((item for item in competitors if item.get("homeAway") == "away"), None)
    home = next((item for item in competitors if item.get("homeAway") == "home"), None)
    if not away or not home:
        return None
    away_team = away.get("team") or {}
    home_team = home.get("team") or {}
    if not away_team.get("abbreviation") or not home_team.get("abbreviation"):
        return None
    status = event.get("status") or competitions[0].get("status") or {}
    status_type = status.get("type") or {}
    completed = bool(status_type.get("completed")) or status_type.get("state") == "post"
    return {
        "id": str(event.get("id") or ""),
        "season": local_start.year,
        "date": local_start.date().isoformat(),
        "weekday": local_start.strftime("%A"),
        "time": local_start.strftime("%H:%M"),
        "commenceAt": start.astimezone(timezone.utc).isoformat().replace("+00:00", "Z"),
        "awayTeam": away_team["abbreviation"],
        "homeTeam": home_team["abbreviation"],
        "awayScore": numeric_score(away.get("score")) if completed else None,
        "homeScore": numeric_score(home.get("score")) if completed else None,
        "completed": completed,
    }


def main():
    today = datetime.now(EASTERN).date()
    event_by_id = {}
    for offset in range(8):
        for event in fetch_day(today + timedelta(days=offset)):
            game = normalize_event(event)
            if game:
                event_by_id[game["id"] or game["commenceAt"]] = game
    games = sorted(event_by_id.values(), key=lambda game: game["commenceAt"])
    payload = {
        "source": "ESPN public scoreboard",
        "sourceUrl": SOURCE_URL,
        "season": today.year,
        "updatedAt": datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
        "games": games,
    }
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    print("Wrote " + str(len(games)) + " NBA games for the next eight days to " + str(OUTPUT))


if __name__ == "__main__":
    main()
