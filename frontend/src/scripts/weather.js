import { ref, computed } from "vue";
import axios from "axios";
import { API_URL, tgId } from "@/scripts/api.js";

const WEATHER_TTL_MS = 10 * 60 * 1000; // 10 минут для погоды
const COORDS_TTL_MS = 12 * 60 * 60 * 1000; // 12 часов для локального кэша координат
const OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast";

const WEATHER_STORAGE_KEY = "pet_weather_cache_v1";
const COORDS_STORAGE_KEY = "pet_geo_coords_cache_v1";

export const weatherData = ref(null);
export const weatherLoading = ref(false);
export const weatherError = ref("");
export const geoPermissionState = ref("unknown");
export const geoSkipped = ref(false);

let memoryWeatherCache = null;
let memoryCoordsCache = null;
let inflightPromise = null;
let permissionStatusRef = null;

function getTgId() {
    const rawId =
        window.Telegram?.WebApp?.initDataUnsafe?.user?.id ??
        (typeof tgId !== "undefined" ? tgId : null);

    const num = Number(rawId);
    return Number.isSafeInteger(num) && num > 0 ? num : null;
}

export function skipGeo() {
    geoSkipped.value = true;
}

export function resetGeoSkip() {
    geoSkipped.value = false;
}

async function syncGeoPermission() {
    if (!navigator?.permissions?.query) {
        geoPermissionState.value = "unknown";
        return null;
    }

    try {
        const status = await navigator.permissions.query({ name: "geolocation" });
        geoPermissionState.value = status.state;

        if (permissionStatusRef !== status) {
            permissionStatusRef = status;
            status.onchange = () => {
                geoPermissionState.value = status.state;
            };
        }
        return status;
    } catch {
        geoPermissionState.value = "unknown";
        return null;
    }
}

export function mapWeatherCode(code) {
    const c = Number(code);
    if (c === 0 || c === 1) return "clear";
    if (c === 2 || c === 3) return "cloudy";
    if (c === 45 || c === 48) return "fog";
    if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82)) return "rain";
    if ((c >= 71 && c <= 77) || code === 85 || code === 86) return "snow";
    if (c >= 95) return "thunder";
    return "clear";
}

export function getWeatherFlags(data) {
    if (!data) {
        return {
            tags: [],
            isClear: false,
            isCloudy: false,
            isFog: false,
            isRain: false,
            isSnow: false,
            isThunder: false,
            isNight: false,
        };
    }

    const code = Number(data.weather_code);
    const isRain = (code >= 51 && code <= 67) || (code >= 80 && code <= 82);
    const isSnow = (code >= 71 && code <= 77) || code === 85 || code === 86;
    const isThunder = code >= 95;
    const isFog = code === 45 || code === 48;
    const isCloudy = code === 2 || code === 3 || isRain || isSnow || isThunder;
    const isClear = !isCloudy && !isFog;

    const tags = [];
    if (isClear) tags.push("clear");
    if (isCloudy) tags.push("cloudy");
    if (isFog) tags.push("fog");
    if (isRain) tags.push("rain");
    if (isSnow) tags.push("snow");
    if (isThunder) tags.push("thunder");

    return {
        tags,
        isClear,
        isCloudy,
        isFog,
        isRain,
        isSnow,
        isThunder,
        isNight: data.is_day === 0,
    };
}

export const weatherFlags = computed(() => getWeatherFlags(weatherData.value));

function roundCoord(val) {
    return Math.round(Number(val) * 10) / 10;
}

function readCachedWeather() {
    if (memoryWeatherCache?.payload) {
        return memoryWeatherCache;
    }

    try {
        const raw = localStorage.getItem(WEATHER_STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.savedAt === "number" && parsed.payload) {
            memoryWeatherCache = parsed;
            return parsed;
        }
    } catch {
        // игнорируем ошибки чтения localStorage
    }

    return null;
}

function writeCachedWeather(payload) {
    const entry = { savedAt: Date.now(), payload };
    memoryWeatherCache = entry;
    try {
        localStorage.setItem(WEATHER_STORAGE_KEY, JSON.stringify(entry));
    } catch {
        // игнорируем ошибки записи localStorage
    }
}

function clearCachedWeather() {
    memoryWeatherCache = null;
    try {
        localStorage.removeItem(WEATHER_STORAGE_KEY);
    } catch {
        // игнорируем ошибки очистки localStorage
    }
}

function isSameCoords(a, b) {
    if (!a || !b) return false;
    return Math.abs(a.lat - b.lat) < 0.0001 && Math.abs(a.lon - b.lon) < 0.0001;
}

function readCachedCoords({ allowExpired = false } = {}) {
    let entry = memoryCoordsCache;

    if (!entry?.coords) {
        try {
            const raw = localStorage.getItem(COORDS_STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (
                    parsed &&
                    typeof parsed.savedAt === "number" &&
                    typeof parsed.coords?.lat === "number" &&
                    typeof parsed.coords?.lon === "number"
                ) {
                    memoryCoordsCache = parsed;
                    entry = parsed;
                }
            }
        } catch {
            // игнорируем ошибки чтения localStorage
        }
    }

    if (!entry?.coords) return null;

    const isFresh = Date.now() - entry.savedAt < COORDS_TTL_MS;
    if (isFresh || allowExpired) {
        return entry.coords;
    }

    return null;
}

function writeCachedCoords(coords) {
    const prev = readCachedCoords({ allowExpired: true });
    const changed = !isSameCoords(prev, coords);

    const entry = {
        savedAt: Date.now(),
        coords: { lat: coords.lat, lon: coords.lon },
    };
    memoryCoordsCache = entry;
    try {
        localStorage.setItem(COORDS_STORAGE_KEY, JSON.stringify(entry));
    } catch {
        // игнорируем ошибки записи localStorage
    }

    if (changed) {
        clearCachedWeather();
    }
}

export function applyCoordsFromServer(lat, lon) {
    if (typeof lat !== "number" || typeof lon !== "number") return false;
    if (Number.isNaN(lat) || Number.isNaN(lon)) return false;
    writeCachedCoords({ lat, lon });
    return true;
}

async function saveCoordsToServer(coords) {
    const tgId = getTgId();
    if (!tgId) return;

    try {
        await axios.post(`${API_URL}/user/location`, {
            tg_id: tgId,
            lat: coords.lat,
            lon: coords.lon,
        });
    } catch {
        // не блокируем работу игры при сетевой ошибке
    }
}

export async function syncCoordsFromBackend() {
    const tgId = getTgId();
    if (!tgId) return false;

    try {
        const { data } = await axios.get(`${API_URL}/user/location`, {
            params: { tg_id: tgId },
            timeout: 5000,
        });
        if (typeof data?.lat === "number" && typeof data?.lon === "number") {
            return applyCoordsFromServer(data.lat, data.lon);
        }
    } catch {
        // игнорируем ошибку сети и опираемся на локальный кэш
    }

    return false;
}

function normalizeWeather(data) {
    return {
        ...data,
        condition: mapWeatherCode(data?.weather_code),
        flags: getWeatherFlags(data),
    };
}

async function requestOpenMeteo(lat, lon) {
    if (
        typeof lat !== "number" ||
        typeof lon !== "number" ||
        Number.isNaN(lat) ||
        Number.isNaN(lon) ||
        lat < -90 ||
        lat > 90 ||
        lon < -180 ||
        lon > 180
    ) {
        throw new Error("Invalid coordinates");
    }

    const gridLat = roundCoord(lat);
    const gridLon = roundCoord(lon);

    const { data: raw } = await axios.get(OPEN_METEO_URL, {
        params: {
            latitude: gridLat,
            longitude: gridLon,
            current: "temperature_2m,weather_code,is_day,wind_speed_10m",
            timezone: "auto",
        },
        timeout: 8000,
    });

    const current = raw?.current || {};
    const nowSec = Math.floor(Date.now() / 1000);

    return {
        region: { lat: gridLat, lon: gridLon },
        temperature: current.temperature_2m ?? null,
        weather_code: current.weather_code ?? null,
        is_day: current.is_day ?? null,
        wind_speed: current.wind_speed_10m ?? null,
        updated_at: nowSec,
        cached: false,
    };
}

function requestPositionOnce() {
    return new Promise((resolve) => {
        if (geoSkipped.value) {
            resolve({ coords: null, denied: false });
            return;
        }

        if (!navigator?.geolocation) {
            resolve({ coords: null, denied: false });
            return;
        }

        navigator.geolocation.getCurrentPosition(
            (pos) => {
                resolve({
                    coords: {
                        lat: pos.coords.latitude,
                        lon: pos.coords.longitude,
                    },
                    denied: false,
                });
            },
            (err) => {
                const denied = err?.code === 1;
                if (denied) {
                    geoPermissionState.value = "denied";
                }
                console.warn("Geolocation error:", err?.code, err?.message);
                resolve({ coords: null, denied });
            },
            {
                enableHighAccuracy: false,
                timeout: 60000,
                maximumAge: 60000,
            }
        );
    });
}

async function getBrowserCoords() {
    if (geoSkipped.value) {
        return null;
    }

    if (!navigator?.geolocation) {
        geoPermissionState.value = "unsupported";
        return null;
    }

    const perm = await syncGeoPermission();
    if (perm?.state === "denied") {
        return null;
    }

    const { coords } = await requestPositionOnce();
    if (coords) {
        // Сохраняем в кэш и на бэкенд только свежие координаты из браузера
        writeCachedCoords(coords);
        await saveCoordsToServer(coords);
        await syncGeoPermission();
        return coords;
    }

    return null;
}

async function runWeatherFetch({ forceGeo = false } = {}) {
    weatherLoading.value = true;
    weatherError.value = "";

    try {
        // Сначала берём любые уже сохранённые координаты (из БД или локального кэша)
        let coords = readCachedCoords({ allowExpired: true });

        // Запрашиваем браузер только если координат нет вообще, либо при явном forceGeo
        if ((!coords || forceGeo) && !geoSkipped.value) {
            const freshCoords = await getBrowserCoords();
            if (freshCoords) {
                coords = freshCoords;
            }
        }

        if (!coords) {
            if (!weatherData.value && !geoSkipped.value) {
                weatherError.value = "Geolocation unavailable or denied";
            }
            return weatherData.value;
        }

        const payload = await requestOpenMeteo(coords.lat, coords.lon);
        const normalized = normalizeWeather(payload);
        weatherData.value = normalized;
        writeCachedWeather(normalized);
        return normalized;
    } catch (err) {
        const msg =
            err?.response?.data?.detail || err?.message || "Failed to load weather";
        weatherError.value = msg;
        return weatherData.value;
    } finally {
        weatherLoading.value = false;
    }
}

function startBackgroundRefresh({ forceGeo = false } = {}) {
    if (inflightPromise) {
        return inflightPromise;
    }

    inflightPromise = runWeatherFetch({ forceGeo }).finally(() => {
        inflightPromise = null;
    });

    return inflightPromise;
}

export async function fetchWeather({ force = false, forceGeo = false } = {}) {
    await syncGeoPermission();

    const entry = readCachedWeather();
    const isFresh = entry ? Date.now() - entry.savedAt < WEATHER_TTL_MS : false;

    if (!force && !forceGeo && entry?.payload) {
        const cachedPayload = { ...entry.payload, cached: true };
        weatherData.value = normalizeWeather(cachedPayload);
        weatherError.value = "";

        if (isFresh) {
            return weatherData.value;
        }

        startBackgroundRefresh({ forceGeo: false });
        return weatherData.value;
    }

    return startBackgroundRefresh({ forceGeo });
}

export function hasSavedCoords() {
    return Boolean(readCachedCoords({ allowExpired: true }));
}

export function getSeasonByMonth(month) {
    const m = Number(month);
    if (m === 12 || m === 1 || m === 2) return "winter";
    if (m >= 3 && m <= 5) return "spring";
    if (m >= 6 && m <= 8) return "summer";
    if (m >= 9 && m <= 11) return "autumn";
    return "winter";
}

