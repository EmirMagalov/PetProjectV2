import { ref } from "vue";
import axios from "axios";
import { API_URL } from "@/scripts/api.js";

const WEATHER_TTL_MS = 20 * 60 * 1000; // 20 минут
const STORAGE_KEY = "pet_weather_cache_v1";

export const weatherData = ref(null);
export const weatherLoading = ref(false);
export const weatherError = ref("");

let memoryCache = null;
let inflightPromise = null;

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

function readCachedWeather() {
    const now = Date.now();
    if (memoryCache && now - memoryCache.savedAt < WEATHER_TTL_MS) {
        return memoryCache.payload;
    }

    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed && now - parsed.savedAt < WEATHER_TTL_MS && parsed.payload) {
            memoryCache = parsed;
            return parsed.payload;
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

async function resolveGeoPermission() {
    if (!navigator?.permissions?.query) return null;
    try {
        return await navigator.permissions.query({ name: "geolocation" });
    } catch {
        return null;
    }
}

function requestPositionOnce(timeoutMs = 10000) {
    return new Promise((resolve) => {
        let settled = false;
        const timer = setTimeout(() => {
            if (!settled) {
                settled = true;
                resolve(null);
            }
        }, timeoutMs);

        navigator.geolocation.getCurrentPosition(
            (pos) => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                resolve({
                    lat: pos.coords.latitude,
                    lon: pos.coords.longitude,
                });
            },
            (err) => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                console.warn("Geolocation error:", err?.code, err?.message);
                resolve(null);
            },
            {
                enableHighAccuracy: false,
                timeout: timeoutMs,
                maximumAge: 10 * 60 * 1000,
            }
        );
    });
}

async function getBrowserCoords(timeoutMs = 10000) {
    if (!navigator?.geolocation) {
        return null;
    }

    const perm = await resolveGeoPermission();
    if (perm?.state === "denied") {
        return null;
    }

    if (perm?.state === "prompt") {
        return new Promise((resolve) => {
            let done = false;
            const finish = (coords) => {
                if (done) return;
                done = true;
                if (perm) perm.onchange = null;
                resolve(coords);
            };

            perm.onchange = async () => {
                if (perm.state === "granted") {
                    const coords = await requestPositionOnce(timeoutMs);
                    finish(coords);
                } else if (perm.state === "denied") {
                    finish(null);
                }
            };

            requestPositionOnce(timeoutMs).then((coords) => {
                if (coords) {
                    finish(coords);
                } else if (perm.state !== "granted") {
                    finish(null);
                }
            });
        });
    }

    return requestPositionOnce(timeoutMs);
}

async function runWeatherFetch() {
    weatherLoading.value = true;
    weatherError.value = "";

    try {
        const coords = await getBrowserCoords();
        if (!coords) {
            return null;
        }

        const { data } = await axios.get(`${API_URL}/weather`, {
            params: {
                lat: coords.lat,
                lon: coords.lon,
            },
            timeout: 6000,
        });

        const normalized = {
            ...data,
            condition: mapWeatherCode(data?.weather_code),
        };

        weatherData.value = normalized;
        writeCachedWeather(normalized);
        return normalized;
    } catch (err) {
        const msg =
            err?.response?.data?.detail || err?.message || "Failed to load weather";
        weatherError.value = msg;
        return null;
    } finally {
        weatherLoading.value = false;
    }
}

export async function fetchWeather({ force = false } = {}) {
    if (!force) {
        const cached = readCachedWeather();
        if (cached) {
            weatherData.value = cached;
            weatherError.value = "";
            return cached;
        }
    }

    if (inflightPromise) {
        return inflightPromise;
    }

    inflightPromise = runWeatherFetch().finally(() => {
        inflightPromise = null;
    });

    return inflightPromise;
}
