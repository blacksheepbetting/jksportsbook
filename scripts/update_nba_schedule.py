#!/usr/bin/env python3
"""Refresh the public NBA schedule snapshot used by the static site."""

import json
import urllib.request
from datetime import date, datetime, time, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

SOURCE_URL = "https://cdn.nba.com/static/json/staticData/scheduleLeagueV2_1.json"
SCHEDULE_PAGE = "https://www.nba.com/schedule"
ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "data" / "nba-schedule.json"
EASTERN = ZoneInfo("America/New_York")


def parse_datetime(value, assumed_zone):
    if not value:
        return None
    parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=assumed_zone)
    return parsed.astimezone(timezone.utc)


def game_start(game):
    for key, zone in (("gameDateTimeUTC", timezone.utc), ("gameDateTimeEst", EASTERN)):
        parsed = parse_datetime(game.get(key), zone)
        if parsed:
            return parsed
    raw_date = game.get("gameDateEst") or game.get("gameDate")
    raw_time = game.get("gameTimeEst")
    if raw_date and raw_time:
        date_part = str(raw_date)[:10]
        parsed_day = date.fromisoformat(date_part)
        parsed_time = datetime.strptime(str(raw_time).replace(" ET", "").strip(), "%I:%M %p").time()
        return datetime.combine(parsed_day, parsed_time, EASTERN).astimezone(timezone.utc)
    return None


def main():
    request = urllib.request.Request(
        SOURCE_URL,
        headers={
            "Accept": "application/json",
            "Referer": "https://www.nba.com/",
            "User-Agent": "Mozilla/5.0 (compatible; JKSPORTSBOOK schedule refresh)",
        },
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        payload = json.load(response)

    league_schedule = payload.get("leagueSchedule") or {}
    if str(league_schedule.get("leagueId", "00")) != "00":
        raise ValueError("NBA CDN returned a schedule for a different league")
    game_dates = league_schedule.get("gameDates")
    if not isinstance(game_dates, list):
        raise ValueError("NBA CDN response did not contain game dates")

    today = datetime.now(EASTERN).date()
    start_limit = datetime.combine(today, time.min, EASTERN).astimezone(timezone.utc)
    end_limit = datetime.combine(today + timedelta(days=8), time.min, EASTERN).astimezone(timezone.utc)
    games = []
    seen = set()
    for game_date in game_dates:
        for raw_game in game_date.get("games", []):
            start = game_start(raw_game)
            if not start or start < start_limit or start >= end_limit:
                continue
            game_id = str(raw_game.get("gameId") or "")
            if game_id and game_id in seen:
                continue
            if game_id:
                seen.add(game_id)
            local_start = start.astimezone(EASTERN)
            home = raw_game.get("homeTeam") or {}
            away = raw_game.get("awayTeam") or {}
            home_team = home.get("teamTricode")
            away_team = away.get("teamTricode")
            if not home_team or not away_team:
                continue
            status_code = int(raw_game.get("gameStatus") or 1)
            completed = status_code == 3
            games.append({
                "id": game_id,
                "season": league_schedule.get("seasonYear") or today.year,
                "date": local_start.date().isoformat(),
                "weekday": local_start.strftime("%A"),
                "time": local_start.strftime("%H:%M"),
                "commenceAt": start.isoformat().replace("+00:00", "Z"),
                "awayTeam": away_team,
                "homeTeam": home_team,
                "awayScore": int(away["score"]) if completed and str(away.get("score", "")).isdigit() else None,
                "homeScore": int(home["score"]) if completed and str(home.get("score", "")).isdigit() else None,
                "live": status_code == 2,
                "completed": completed,
            })
    games.sort(key=lambda game: game["commenceAt"])
    result = {
        "source": "NBA public schedule CDN",
        "sourceUrl": SCHEDULE_PAGE,
        "season": league_schedule.get("seasonYear") or today.year,
        "updatedAt": datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
        "games": games,
    }
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print("Wrote " + str(len(games)) + " NBA games for the next eight days to " + str(OUTPUT))


if __name__ == "__main__":
    main()
