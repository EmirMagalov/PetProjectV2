import time
import httpx
from fastapi import APIRouter, HTTPException

weather_router = APIRouter(prefix="/api", tags=["api"])

WEATHER_CACHE: dict[tuple[float, float], tuple[float, dict]] = {}
WEATHER_TTL_SECONDS = 2100 # 35 минут


@weather_router.get("/weather")
async def get_weather(lat: float, lon: float):
    if not (-90.0 <= lat <= 90.0 and -180.0 <= lon <= 180.0):
        raise HTTPException(status_code=400, detail="Invalid coordinates")

    # Объединяем пользователей из одной области (~11 км)
    grid_lat = round(lat, 1)
    grid_lon = round(lon, 1)
    cache_key = (grid_lat, grid_lon)

    now = time.time()
    cached = WEATHER_CACHE.get(cache_key)
    if cached and (now - cached[0]) < WEATHER_TTL_SECONDS:
        return {**cached[1], "cached": True}

    url = "https://api.open-meteo.com/v1/forecast"
    params = {
        "latitude": grid_lat,
        "longitude": grid_lon,
        "current": "temperature_2m,weather_code,is_day,wind_speed_10m",
        "timezone": "auto",
    }

    async with httpx.AsyncClient(timeout=5.0) as client:
        resp = await client.get(url, params=params)

    if resp.status_code != 200:
        raise HTTPException(status_code=502, detail="Weather provider error")

    raw = resp.json()
    current = raw.get("current") or {}

    payload = {
        "region": {"lat": grid_lat, "lon": grid_lon},
        "temperature": current.get("temperature_2m"),
        "weather_code": current.get("weather_code"),
        "is_day": current.get("is_day"),
        "wind_speed": current.get("wind_speed_10m"),
        "updated_at": int(now),
    }

    WEATHER_CACHE[cache_key] = (now, payload)
    print({**payload})
    return {**payload, "cached": False}