import time
from typing import Optional
import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from backend.models.pet import Pet  # замени на свой путь импорта модели Pet

weather_router = APIRouter(prefix="/api", tags=["api"])

WEATHER_CACHE: dict[tuple[float, float], tuple[float, dict]] = {}
WEATHER_TTL_SECONDS = 1800  # 30 минут


class LocationIn(BaseModel):
    tg_id: int
    lat: float = Field(..., ge=-90.0, le=90.0)
    lon: float = Field(..., ge=-180.0, le=180.0)


async def save_pet_coords(tg_id: int, lat: float, lon: float) -> None:
    pet = await Pet.get_or_none(tg_id=tg_id)
    if pet and (pet.lat != lat or pet.lon != lon):
        pet.lat = lat
        pet.lon = lon
        await pet.save(update_fields=["lat", "lon"])


@weather_router.get("/user/location")
async def get_user_location(tg_id: int):
    pet = await Pet.get_or_none(tg_id=tg_id)
    if not pet or pet.lat is None or pet.lon is None:
        return {"lat": None, "lon": None}
    return {"lat": pet.lat, "lon": pet.lon}


@weather_router.post("/user/location")
async def set_user_location(payload: LocationIn):
    await save_pet_coords(payload.tg_id, payload.lat, payload.lon)
    return {"ok": True, "lat": payload.lat, "lon": payload.lon}


# @weather_router.get("/weather")
# async def get_weather(lat: float, lon: float, tg_id: Optional[int] = None):
#     if not (-90.0 <= lat <= 90.0 and -180.0 <= lon <= 180.0):
#         raise HTTPException(status_code=400, detail="Invalid coordinates")
#
#     if tg_id is not None:
#         await save_pet_coords(tg_id, lat, lon)
#
#     # Объединяем пользователей из одной области (~11 км)
#     grid_lat = round(lat, 1)
#     grid_lon = round(lon, 1)
#     cache_key = (grid_lat, grid_lon)
#
#     now = time.time()
#     cached = WEATHER_CACHE.get(cache_key)
#     if cached and (now - cached[0]) < WEATHER_TTL_SECONDS:
#         return {**cached[1], "cached": True}
#
#     url = "https://api.open-meteo.com/v1/forecast"
#     params = {
#         "latitude": grid_lat,
#         "longitude": grid_lon,
#         "current": "temperature_2m,weather_code,is_day,wind_speed_10m",
#         "timezone": "auto",
#     }
#
#     async with httpx.AsyncClient(timeout=5.0) as client:
#         resp = await client.get(url, params=params)
#
#     if resp.status_code != 200:
#         raise HTTPException(status_code=502, detail="Weather provider error")
#
#     raw = resp.json()
#     current = raw.get("current") or {}
#
#     payload = {
#         "region": {"lat": grid_lat, "lon": grid_lon},
#         "temperature": current.get("temperature_2m"),
#         "weather_code": current.get("weather_code"),
#         "is_day": current.get("is_day"),
#         "wind_speed": current.get("wind_speed_10m"),
#         "updated_at": int(now),
#     }
#
#     WEATHER_CACHE[cache_key] = (now, payload)
#     return {**payload, "cached": False}