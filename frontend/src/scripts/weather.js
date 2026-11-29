import { ref, computed } from "vue";
import axios from "axios";
import { API_URL } from "@/scripts/api.js";

const WEATHER_TTL_MS = 20 * 60 * 1000; // 20 минут
const STORAGE_KEY = "pet_weather_cache_v1";

export const weatherData = ref(null);
export const weatherLoading = ref(false);
export const weatherError = ref("");
export const geoPermissionState = ref("unknown");
export const geoSkipped = ref(false);

let memoryCache = null;
let inflightPromise = null;
let permissionStatusRef = null;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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
    if ((c >= 71 && c <= 77) || c === 85 || c === 86) return "snow";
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

function readCachedEntry() {
    if (memoryCache?.payload) {
        return memoryCache;
    }

    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.savedAt === "number" && parsed.payload) {
            memoryCache = parsed;
            return parsed;
        }
    } catch {
        // игнорируем ошибки чтения localStorage
    }

    return null;
}

function writeCachedWeather(payload) {
    const entry = { savedAt: Date.now(), payload };
    memoryCache = entry;
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(entry));
    } catch {
        // игнорируем ошибки записи localStorage
    }
}

function normalizeWeather(data) {
    return {
        ...data,
        condition: mapWeatherCode(data?.weather_code),
        flags: getWeatherFlags(data),
    };
}

function requestPositionOnce(timeoutMs = 8000) {
    return new Promise((resolve) => {
        if (geoSkipped.value) {
            resolve({ coords: null, denied: false });
            return;
        }

        let settled = false;
        const timer = setTimeout(() => {
            if (!settled) {
                settled = true;
                resolve({ coords: null, denied: false });
            }
        }, timeoutMs);

        navigator.geolocation.getCurrentPosition(
            (pos) => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                resolve({
                    coords: {
                        lat: pos.coords.latitude,
                        lon: pos.coords.longitude,
                    },
                    denied: false,
                });
            },
            (err) => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                const denied = err?.code === 1;
                if (denied) {
                    geoPermissionState.value = "denied";
                }
                console.warn("Geolocation error:", err?.code, err?.message);
                resolve({ coords: null, denied });
            },
            {
                enableHighAccuracy: false,
                timeout: timeoutMs,
                maximumAge: 30000,
            }
        );
    });
}

async function getBrowserCoords(timeoutMs = 8000, maxAttempts = 3) {
    if (!navigator?.geolocation) {
        geoPermissionState.value = "unsupported";
        return null;
    }

    const perm = await syncGeoPermission();
    if (perm?.state === "denied" || geoSkipped.value) {
        return null;
    }

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        if (geoSkipped.value) {
            return null;
        }

        const { coords, denied } = await requestPositionOnce(timeoutMs);
        if (coords) {
            syncGeoPermission();
            return coords;
        }

        if (denied || geoSkipped.value) {
            return null;
        }

        const latestPerm = await syncGeoPermission();
        if (latestPerm?.state === "denied" || geoSkipped.value) {
            return null;
        }

        if (attempt < maxAttempts) {
            await sleep(600);
        }
    }

    return null;
}

async function runWeatherFetch() {
    weatherLoading.value = true;
    weatherError.value = "";

    try {
        const coords = await getBrowserCoords();
        if (!coords) {
            if (!weatherData.value && !geoSkipped.value) {
                weatherError.value = "Geolocation unavailable or denied";
            }
            return weatherData.value;
        }

        if (geoSkipped.value) {
            return weatherData.value;
        }

        const { data } = await axios.get(`${API_URL}/weather`, {
            params: {
                lat: coords.lat,
                lon: coords.lon,
            },
            timeout: 8000,
        });

        const normalized = normalizeWeather(data);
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

function startBackgroundRefresh() {
    if (inflightPromise) {
        return inflightPromise;
    }

    inflightPromise = runWeatherFetch().finally(() => {
        inflightPromise = null;
    });

    return inflightPromise;
}

export async function fetchWeather({ force = false } = {}) {
    await syncGeoPermission();

    const entry = readCachedEntry();
    const isFresh = entry ? Date.now() - entry.savedAt < WEATHER_TTL_MS : false;

    if (!force && entry?.payload) {
        weatherData.value = normalizeWeather(entry.payload);
        weatherError.value = "";

        if (isFresh) {
            return weatherData.value;
        }

        startBackgroundRefresh();
        return weatherData.value;
    }

    return startBackgroundRefresh();
}