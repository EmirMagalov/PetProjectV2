import {ref, computed} from "vue";
import axios from "axios";
import {API_URL, tgId} from "@/scripts/api.js";
import {gameData} from "@/scripts/useGameStore.js";
import i18n from "@/scripts/locales/i18n.js";

const WEATHER_TTL_MS = 10 * 60 * 1000; // 10 минут для погоды
const COORDS_TTL_MS = 12 * 60 * 60 * 1000; // 12 часов для локального кэша координат
const OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast";

const WEATHER_STORAGE_KEY = "pet_weather_cache_v1";
const COORDS_STORAGE_KEY = "pet_geo_coords_cache_v1";
const PLACE_STORAGE_KEY = "pet_weather_place_v1";

export const weatherData = ref(null);
export const weatherLoading = ref(false);
export const weatherError = ref("");
export const geoPermissionState = ref("unknown");
export const geoSkipped = ref(false);

let memoryWeatherCache = null;
let memoryCoordsCache = null;
let inflightPromise = null;
let permissionStatusRef = null;
const WIND_DIRS = {
    ru: ["С", "СВ", "В", "ЮВ", "Ю", "ЮЗ", "З", "СЗ"],
    en: ["N", "NE", "E", "SE", "S", "SW", "W", "NW"],
};

export function getWindDirectionLabel(degrees, lang = getActiveLang()) {
    const num = Number(degrees);
    if (!Number.isFinite(num)) return null;
    const normalized = ((num % 360) + 360) % 360;
    const index = Math.round(normalized / 45) % 8;
    const list = normalizeLangCode(lang) === "ru" ? WIND_DIRS.ru : WIND_DIRS.en;
    return list[index];
}

export function formatWindWithDirection(speed, degrees, isRu = true) {
    const speedStr = formatWindSpeed(speed, isRu);
    if (!speedStr) return null;
    const dir = getWindDirectionLabel(degrees, isRu ? "ru" : "en");
    return dir ? `${speedStr} (${dir})` : speedStr;
}

function normalizeLangCode(raw) {
    if (!raw || typeof raw !== "string") return null;
    if (raw === "ru" || raw.startsWith("ru")) return "ru";
    if (raw === "en" || raw.startsWith("en")) return "en";
    return null;
}

function getActiveLang() {
    try {
        const i18nLang = normalizeLangCode(i18n?.global?.locale?.value);
        if (i18nLang) return i18nLang;
    } catch {
        // игнорируем при раннем импорте
    }

    try {
        if (typeof gameData !== "undefined" && gameData?.language) {
            const storeLang = normalizeLangCode(gameData.language);
            if (storeLang) return storeLang;
        }
    } catch {
        // игнорируем TDZ при раннем импорте
    }

    try {
        const saved = localStorage.getItem("user_language");
        return normalizeLangCode(saved) || "en";
    } catch {
        return "en";
    }
}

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
        const status = await navigator.permissions.query({name: "geolocation"});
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

function getPrecipBreakdown(data) {
    const code = Number(data?.weather_code);
    const hasCode = Number.isFinite(code);

    const rainMm = Math.max(0, Number(data?.rain) || 0);
    const showersMm = Math.max(0, Number(data?.showers) || 0);
    const liquidMm = rainMm + showersMm;
    const snowfallCm = Math.max(0, Number(data?.snowfall) || 0);
    const hailMm = Math.max(0, Number(data?.hail) || 0);

    const isRainCode = hasCode && ((code >= 51 && code <= 65) || (code >= 80 && code <= 82));
    const isFreezingRainCode = hasCode && (code === 56 || code === 57 || code === 66 || code === 67);
    const isSnowCode = hasCode && ((code >= 71 && code <= 77) || code === 85 || code === 86);
    const isHailCode = hasCode && (code === 96 || code === 99);
    const isThunder = hasCode && code >= 95;
    const isFog = hasCode && (code === 45 || code === 48);

    // Град: коды WMO 96/99 или прямое значение hail > 0 от модели
    const isHail = isHailCode || hailMm > 0;

    // Мокрый снег: одновременно идут жидкие осадки и снег, либо коды ледяного дождя/мороси (56, 57, 66, 67)
    const hasMixedPrecip = liquidMm > 0 && snowfallCm > 0;
    const isSleet =
        !isHail &&
        (hasMixedPrecip || isFreezingRainCode);

    const isSnow =
        !isHail &&
        !isSleet &&
        (snowfallCm > 0 || isSnowCode);

    const isRain =
        !isHail &&
        !isSleet &&
        !isSnow &&
        (liquidMm > 0 || isRainCode);

    const isCloudy =
        (hasCode && (code === 2 || code === 3)) ||
        isHail ||
        isSleet ||
        isRain ||
        isSnow ||
        isThunder;

    const isClear = !isCloudy && !isFog;

    return {
        isClear,
        isCloudy,
        isFog,
        isHail,
        isSleet,
        isRain,
        isSnow,
        isThunder,
    };
}

export function mapWeatherCode(code, extra = null) {
    const c = Number(code);
    if (extra) {
        const p = getPrecipBreakdown({weather_code: c, ...extra});
        if (p.isHail) return "hail";
        if (p.isThunder) return "thunder";
        if (p.isSleet) return "sleet";
        if (p.isSnow) return "snow";
        if (p.isRain) return "rain";
        if (p.isFog) return "fog";
        if (p.isCloudy) return "cloudy";
        return "clear";
    }

    if (c === 0 || c === 1) return "clear";
    if (c === 2 || c === 3) return "cloudy";
    if (c === 45 || c === 48) return "fog";
    if (c === 96 || c === 99) return "hail";
    if (c === 56 || c === 57 || c === 66 || c === 67) return "sleet";
    if ((c >= 51 && c <= 65) || (c >= 80 && c <= 82)) return "rain";
    if ((c >= 71 && c <= 77) || c === 85 || c === 86) return "snow";
    if (c >= 95) return "thunder";
    return "clear";
}

export function getSnowLevel(data) {
    if (!data) return "none";

    const depth = Number(data.snow_depth);
    const hasDepth = Number.isFinite(depth) && depth > 0;
    const temp = Number(data.temperature);
    const isFreezing = Number.isFinite(temp) && temp <= 0;
    const {isSnow, isSleet} = getPrecipBreakdown(data);

    if (hasDepth && depth >= 0.03) {
        return "snow";
    }

    if ((hasDepth && depth >= 0.005) || ((isSnow || isSleet) && isFreezing)) {
        return "frost";
    }

    return "none";
}

function buildDayConditions({
                                weather_code,
                                wind_speed,
                                temperature,
                                temperature_min,
                                snow_depth = 0,
                                rain = 0,
                                showers = 0,
                                snowfall = 0,
                                hail = 0,
                            }) {
    const wind = Number(wind_speed);
    const hasWind = Number.isFinite(wind) && wind >= 0;
    const depth = Number(snow_depth) || 0;
    const temp = Number(temperature);
    const tempMin = Number(temperature_min);
    const isFreezing =
        (Number.isFinite(temp) && temp <= 0) ||
        (Number.isFinite(tempMin) && tempMin <= 0);

    const {isClear, isCloudy, isFog, isHail, isSleet, isRain, isSnow, isThunder} = getPrecipBreakdown({
        weather_code,
        temperature: temp,
        temperature_min: tempMin,
        rain,
        showers,
        snowfall,
        hail,
    });

    const conditions = [];
    if (isClear) conditions.push("clear");
    if (isCloudy) conditions.push("cloudy");
    if (isFog) conditions.push("fog");
    if (isHail) conditions.push("hail");
    if (isSleet) conditions.push("sleet");
    if (isRain) conditions.push("rain");
    if (isSnow) conditions.push("snow");
    if (isThunder) conditions.push("thunder");
    if (hasWind && wind > 5) conditions.push("wind");
    if (hasWind && wind >= 30) conditions.push("strong_wind");
    if (depth >= 0.03) {
        conditions.push("snow_cover");
    } else if (depth >= 0.005 || ((isSnow || isSleet) && isFreezing)) {
        conditions.push("frost");
    }

    return conditions;
}

function getRainIntensity(data) {
    const code = Number(data?.weather_code);
    const liquidMm = Math.max(0, Number(data?.rain) || 0) + Math.max(0, Number(data?.showers) || 0);

    if (code === 65 || code === 82 || liquidMm >= 4) return "heavy";
    if (code === 51 || code === 56 || code === 61 || code === 66 || code === 80 || (liquidMm > 0 && liquidMm < 0.5)) {
        return "light";
    }
    return "normal";
}

function getSnowIntensity(data) {
    const code = Number(data?.weather_code);
    const snowCm = Math.max(0, Number(data?.snowfall) || 0);

    if (code === 75 || code === 86 || snowCm >= 1.5) return "heavy";
    if (code === 71 || code === 77 || code === 85 || (snowCm > 0 && snowCm < 0.2)) {
        return "light";
    }
    return "normal";
}

export function getWeatherFlags(data) {
    if (!data) {
        return {
            tags: [],
            isClear: false,
            isCloudy: false,
            isFog: false,
            isHail: false,
            isSleet: false,
            isRain: false,
            isSnow: false,
            isThunder: false,
            isNight: false,
            snowLevel: "none",
            isNoSnow: true,
            isFrost: false,
            isSnowCover: false,
            windLevel: 0,
            isWindy: false,
            isStrongWind: false,
            windDirection: null,
            windFlowAngle: null,
        };
    }

    const rawWind = Number(data.wind_speed);
    const hasWindSpeed = Number.isFinite(rawWind) && rawWind >= 0;
    const windLevel = hasWindSpeed ? rawWind : 0;
    const isWindy = hasWindSpeed && windLevel > 5;
    const isStrongWind = hasWindSpeed && windLevel >= 30;
    const rawWindDir = Number(data.wind_direction);
    const windDirection = Number.isFinite(rawWindDir) ? ((rawWindDir % 360) + 360) % 360 : null;
    const windFlowAngle = windDirection !== null ? (windDirection + 180) % 360 : null;

    const {isClear, isCloudy, isFog, isHail, isSleet, isRain, isSnow, isThunder} = getPrecipBreakdown(data);

    const snowLevel = getSnowLevel(data);
    const isNoSnow = snowLevel === "none";
    const isFrost = snowLevel === "frost";
    const isSnowCover = snowLevel === "snow";

    const tags = [];
    if (isClear) tags.push("clear");
    if (isCloudy) tags.push("cloudy");
    if (isFog) tags.push("fog");
    if (isHail) tags.push("hail");
    if (isSleet) tags.push("sleet");
    if (isRain) tags.push("rain");
    if (isSnow) tags.push("snow");
    if (isThunder) tags.push("thunder");
    if (isFrost) tags.push("frost");
    if (isSnowCover) tags.push("snow_cover");
    if (isWindy) tags.push("wind");
    if (isStrongWind) tags.push("strong_wind");

    return {
        tags,
        isClear,
        isCloudy,
        isFog,
        isHail,
        isSleet,
        isRain,
        isSnow,
        isThunder,
        isNight: data.is_day === 0,
        snowLevel,
        isNoSnow,
        isFrost,
        isSnowCover,
        windLevel,
        isWindy,
        isStrongWind,
        windDirection,
        windFlowAngle,
        rainIntensity: getRainIntensity(data),
        snowIntensity: getSnowIntensity(data),
    };
}


const WEATHER_LABELS = {
    ru: {
        clear: "Ясно",
        mostlyClear: "Преимущественно ясно",
        partlyCloudy: "Переменная облачность",
        overcast: "Пасмурно",
        fog: "Туман",
        rimeFog: "Изморозь",
        drizzleLight: "Слабая морось",
        drizzle: "Морось",
        drizzleHeavy: "Сильная морось",
        freezingDrizzleLight: "Слабая ледяная морось",
        freezingDrizzle: "Ледяная морось",
        rainLight: "Небольшой дождь",
        rain: "Дождь",
        rainHeavy: "Сильный дождь",
        freezingRainLight: "Слабый ледяной дождь",
        freezingRain: "Ледяной дождь",
        snowLight: "Небольшой снег",
        snow: "Снег",
        snowHeavy: "Сильный снег",
        snowGrains: "Снежная крупа",
        showersLight: "Небольшой ливень",
        showers: "Ливень",
        showersHeavy: "Сильный ливень",
        snowShowersLight: "Небольшой снежный заряд",
        snowShowersHeavy: "Сильный снежный заряд",
        thunder: "Гроза",
        thunderHailLight: "Гроза с небольшим градом",
        thunderHail: "Гроза с градом",
        hail: "Град",
        sleet: "Мокрый снег",
        thunderSleet: "Гроза с мокрым снегом",
        thunderSnow: "Гроза со снегом",
        cloudy: "Облачно",
    },
    en: {
        clear: "Clear sky",
        mostlyClear: "Mainly clear",
        partlyCloudy: "Partly cloudy",
        overcast: "Overcast",
        fog: "Fog",
        rimeFog: "Depositing rime fog",
        drizzleLight: "Light drizzle",
        drizzle: "Moderate drizzle",
        drizzleHeavy: "Dense drizzle",
        freezingDrizzleLight: "Light freezing drizzle",
        freezingDrizzle: "Dense freezing drizzle",
        rainLight: "Slight rain",
        rain: "Moderate rain",
        rainHeavy: "Heavy rain",
        freezingRainLight: "Light freezing rain",
        freezingRain: "Heavy freezing rain",
        snowLight: "Slight snow",
        snow: "Moderate snow",
        snowHeavy: "Heavy snow",
        snowGrains: "Snow grains",
        showersLight: "Slight rain showers",
        showers: "Moderate rain showers",
        showersHeavy: "Violent rain showers",
        snowShowersLight: "Slight snow showers",
        snowShowersHeavy: "Heavy snow showers",
        thunder: "Thunderstorm",
        thunderHailLight: "Thunderstorm with slight hail",
        thunderHail: "Thunderstorm with heavy hail",
        hail: "Hail",
        sleet: "Sleet",
        thunderSleet: "Thunderstorm with sleet",
        thunderSnow: "Thunderstorm with snow",
        cloudy: "Cloudy",
    },
};

export function getWeatherDescription(data, lang = getActiveLang()) {
    if (!data) return "";
    const l = normalizeLangCode(lang) === "ru" ? WEATHER_LABELS.ru : WEATHER_LABELS.en;
    const code = Number(data?.weather_code);
    const flags = getWeatherFlags(data);

    if (flags.isHail) {
        if (flags.isThunder) return code === 96 ? l.thunderHailLight : l.thunderHail;
        return l.hail;
    }
    if (flags.isSleet) {
        return flags.isThunder ? l.thunderSleet : l.sleet;
    }
    if (flags.isThunder) {
        return flags.isSnow ? l.thunderSnow : l.thunder;
    }

    const byCode = {
        0: l.clear,
        1: l.mostlyClear,
        2: l.partlyCloudy,
        3: l.overcast,
        45: l.fog,
        48: l.rimeFog,
        51: l.drizzleLight,
        53: l.drizzle,
        55: l.drizzleHeavy,
        56: l.freezingDrizzleLight,
        57: l.freezingDrizzle,
        61: l.rainLight,
        63: l.rain,
        65: l.rainHeavy,
        66: l.freezingRainLight,
        67: l.freezingRain,
        71: l.snowLight,
        73: l.snow,
        75: l.snowHeavy,
        77: l.snowGrains,
        80: l.showersLight,
        81: l.showers,
        82: l.showersHeavy,
        85: l.snowShowersLight,
        86: l.snowShowersHeavy,
        95: l.thunder,
        96: l.thunderHailLight,
        99: l.thunderHail,
    };

    if (Number.isFinite(code) && byCode[code]) {
        return byCode[code];
    }

    if (flags.isSnow) return l.snow;
    if (flags.isRain) return l.rain;
    if (flags.isFog) return l.fog;
    if (flags.isCloudy) return l.cloudy;
    return l.clear;
}

export const weatherDescription = computed(() =>
    getWeatherDescription(weatherData.value, getActiveLang())
);

export const weatherFlags = computed(() => getWeatherFlags(weatherData.value));

function roundCoord(val) {
    return Math.round(Number(val) * 100) / 100;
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
    const entry = {savedAt: Date.now(), payload};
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

function readCachedCoords({allowExpired = false} = {}) {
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
    const prev = readCachedCoords({allowExpired: true});
    const changed = !isSameCoords(prev, coords);

    const entry = {
        savedAt: Date.now(),
        coords: {lat: coords.lat, lon: coords.lon},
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
    writeCachedCoords({lat, lon});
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
        const {data} = await axios.get(`${API_URL}/user/location`, {
            params: {tg_id: tgId},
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

function readPlaceMap() {
    try {
        const parsed = JSON.parse(localStorage.getItem(PLACE_STORAGE_KEY) || "{}");
        return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
        return {};
    }
}

async function resolvePlaceName(lat, lon, lang = getActiveLang()) {
    const fallback = `${lat}, ${lon}`;
    if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lon))) {
        return "";
    }

    const localeLang = normalizeLangCode(lang) || "en";
    const key = `${lat},${lon}:${localeLang}`;
    const placeMap = readPlaceMap();

    if (placeMap[key]) {
        return placeMap[key];
    }

    try {
        const {data} = await axios.get(
            "https://api.bigdatacloud.net/data/reverse-geocode-client",
            {
                params: {
                    latitude: lat,
                    longitude: lon,
                    localityLanguage: localeLang,
                },
                timeout: 5000,
            }
        );

        const city = data?.city || data?.locality || data?.principalSubdivision || "";
        const name = [city].filter(Boolean).join(", ") || fallback;

        const nextPlaceMap = {[key]: name};
        try {
            localStorage.setItem(PLACE_STORAGE_KEY, JSON.stringify(nextPlaceMap));
        } catch {
        }

        return name;
    } catch {
        return fallback;
    }
}

function normalizeWeather(data, lang = getActiveLang()) {
    const activeLang = normalizeLangCode(lang) || "en";
    const flags = getWeatherFlags(data);
    const dateInfo = getDayAndMonth(new Date(), activeLang);
    const lat = data?.region?.lat;
    const lon = data?.region?.lon;
    const coordsLabel =
        Number.isFinite(Number(lat)) && Number.isFinite(Number(lon))
            ? `${lat}, ${lon}`
            : "";

    const placeMap = readPlaceMap();
    const cachedForLang =
        Number.isFinite(Number(lat)) && Number.isFinite(Number(lon))
            ? placeMap[`${lat},${lon}:${activeLang}`]
            : "";

    const locationLabel =
        cachedForLang ||
        data?.placesByLang?.[activeLang] ||
        (!data?.placesByLang ? (data?.locationLabel || data?.placeName) : "") ||
        coordsLabel;
    const normalizedForecast = Array.isArray(data?.forecast)
        ? data.forecast.map((item) => {
            const [y, m, d] = String(item.date || "").split("-").map(Number);
            const dateObj = y && m && d ? new Date(y, m - 1, d) : new Date();
            return {
                ...item,
                ...getDayAndMonth(dateObj, activeLang),
            };
        })
        : [];
    return {
        ...data,
        ...dateInfo,
        placesByLang: {
            ...(data?.placesByLang || {}),
            ...(locationLabel ? {[activeLang]: locationLabel} : {}),
        },
        region: data?.region ? {...data.region, name: locationLabel} : null,
        placeName: locationLabel,
        locationLabel,
        snow_depth: Number(data?.snow_depth) || 0,
        rain: Number(data?.rain) || 0,
        showers: Number(data?.showers) || 0,
        snowfall: Number(data?.snowfall) || 0,
        hail: Number(data?.hail) || 0,
        snowLevel: flags.snowLevel,
        condition: mapWeatherCode(data?.weather_code, data),
        flags,
        forecast: normalizedForecast,
    };
}

export async function refreshWeatherLang(rawLang) {
    const lang = normalizeLangCode(rawLang) || getActiveLang();
    if (!weatherData.value?.region) return;

    const instant = normalizeWeather(weatherData.value, lang);
    weatherData.value = instant;
    writeCachedWeather(instant);

    const {lat, lon} = weatherData.value.region;
    const key = `${lat},${lon}:${lang}`;
    if (!readPlaceMap()[key]) {
        const resolved = await resolvePlaceName(lat, lon, lang);
        const updated = normalizeWeather(
            {
                ...weatherData.value,
                locationLabel: resolved,
                placeName: resolved,
            },
            lang
        );
        weatherData.value = updated;
        writeCachedWeather(updated);
    }
}

async function fetchOpenMeteoRaw(gridLat, gridLon, includeHail = true) {
    const currentFields = [
        "temperature_2m",
        "apparent_temperature",
        "relative_humidity_2m",
        "weather_code",
        "is_day",
        "wind_speed_10m",
        "wind_direction_10m",
        "snow_depth",
        "rain",
        "showers",
        "snowfall",
        ...(includeHail ? ["hail"] : []),
    ].join(",");

    const hourlyFields = [
        "temperature_2m",
        "precipitation_probability",
        "wind_speed_10m",
        "relative_humidity_2m",
        "rain",
        "showers",
        "snowfall",
        ...(includeHail ? ["hail"] : []),
    ].join(",");

    const dailyFields = [
        "weather_code",
        "temperature_2m_max",
        "temperature_2m_min",
        "apparent_temperature_max",
        "apparent_temperature_min",
        "precipitation_probability_max",
        "relative_humidity_2m_max",
        "relative_humidity_2m_min",
        "wind_speed_10m_max",
        "wind_direction_10m_dominant",
        "snow_depth_max",
        "rain_sum",
        "showers_sum",
        "snowfall_sum",
    ].join(",");

    const {data} = await axios.get(OPEN_METEO_URL, {
        params: {
            latitude: gridLat,
            longitude: gridLon,
            current: currentFields,
            hourly: hourlyFields,
            daily: dailyFields,
            forecast_days: 10,
            timezone: "auto",
        },
        timeout: 8000,
    });

    return data;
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

    let raw;
    try {
        raw = await fetchOpenMeteoRaw(gridLat, gridLon, true);
    } catch (err) {
        if (err?.response?.status === 400) {
            raw = await fetchOpenMeteoRaw(gridLat, gridLon, false);
        } else {
            throw err;
        }
    }

    const current = raw?.current || {};
    const nowSec = Math.floor(Date.now() / 1000);

    let precipProb = null;
    const times = raw?.hourly?.time;
    const probs = raw?.hourly?.precipitation_probability;
    const hourlyWind = raw?.hourly?.wind_speed_10m;
    const hourlyHumidity = raw?.hourly?.relative_humidity_2m;
    const hourlyTemp = raw?.hourly?.temperature_2m;
    const hourlyRain = raw?.hourly?.rain;
    const hourlyShowers = raw?.hourly?.showers;
    const hourlySnowfall = raw?.hourly?.snowfall;
    const hourlyHail = raw?.hourly?.hail;

    if (Array.isArray(times) && Array.isArray(probs) && times.length === probs.length) {
        const currentHourPrefix = (current.time || "").slice(0, 13);
        const idx = currentHourPrefix
            ? times.findIndex((t) => typeof t === "string" && t.startsWith(currentHourPrefix))
            : -1;
        precipProb = idx >= 0 ? (probs[idx] ?? null) : (probs[0] ?? null);
    }

    const hourlyByDay = new Map();
    const dailyHailMax = new Map();
    if (Array.isArray(times)) {
        times.forEach((isoTime, hIdx) => {
            if (typeof isoTime !== "string" || isoTime.length < 16) return;
            const dayKey = isoTime.slice(0, 10);
            const hourNum = Number(isoTime.slice(11, 13));
            const hHail = Number.isFinite(Number(hourlyHail?.[hIdx])) ? Number(hourlyHail[hIdx]) : 0;

            if (hHail > (dailyHailMax.get(dayKey) || 0)) {
                dailyHailMax.set(dayKey, hHail);
            }

            if (!hourlyByDay.has(dayKey)) {
                hourlyByDay.set(dayKey, []);
            }
            hourlyByDay.get(dayKey).push({
                hour: hourNum,
                label: `${String(hourNum).padStart(2, "0")}:00`,
                temp: Number.isFinite(Number(hourlyTemp?.[hIdx])) ? Number(hourlyTemp[hIdx]) : null,
                wind: Number.isFinite(Number(hourlyWind?.[hIdx])) ? Number(hourlyWind[hIdx]) : null,
                precip: Number.isFinite(Number(probs?.[hIdx])) ? Number(probs[hIdx]) : null,
                humidity: Number.isFinite(Number(hourlyHumidity?.[hIdx])) ? Number(hourlyHumidity[hIdx]) : null,
                rain: Number.isFinite(Number(hourlyRain?.[hIdx])) ? Number(hourlyRain[hIdx]) : 0,
                showers: Number.isFinite(Number(hourlyShowers?.[hIdx])) ? Number(hourlyShowers[hIdx]) : 0,
                snowfall: Number.isFinite(Number(hourlySnowfall?.[hIdx])) ? Number(hourlySnowfall[hIdx]) : 0,
                hail: hHail,
            });
        });
    }

    const dailyRaw = raw?.daily || {};
    const dailyTimes = Array.isArray(dailyRaw.time) ? dailyRaw.time : [];
    const forecast = dailyTimes.map((dateStr, i) => {
        const code = dailyRaw.weather_code?.[i] ?? null;
        const tempMax = dailyRaw.temperature_2m_max?.[i] ?? null;
        const tempMin = dailyRaw.temperature_2m_min?.[i] ?? null;
        const windMax = dailyRaw.wind_speed_10m_max?.[i] ?? null;
        const windDir = dailyRaw.wind_direction_10m_dominant?.[i] ?? null;
        const snowDepth = dailyRaw.snow_depth_max?.[i] ?? 0;
        const rainSum = dailyRaw.rain_sum?.[i] ?? 0;
        const showersSum = dailyRaw.showers_sum?.[i] ?? 0;
        const snowfallSum = dailyRaw.snowfall_sum?.[i] ?? 0;
        const hailMax = dailyHailMax.get(dateStr) || 0;
        const appTempMax = dailyRaw.apparent_temperature_max?.[i] ?? null;
        const appTempMin = dailyRaw.apparent_temperature_min?.[i] ?? null;
        const humidityMax = dailyRaw.relative_humidity_2m_max?.[i] ?? null;
        const humidityMin = dailyRaw.relative_humidity_2m_min?.[i] ?? null;
        const humidity =
            Number.isFinite(Number(humidityMax)) && Number.isFinite(Number(humidityMin))
                ? Math.round((Number(humidityMax) + Number(humidityMin)) / 2)
                : (humidityMax ?? humidityMin ?? null);
        const dayHoursAll = hourlyByDay.get(dateStr) || [];

        const currentHour = Number((current.time || "").slice(11, 13));
        const sliceLength = 24;
        let slice24h;
        if (i === 0 && Number.isFinite(currentHour)) {
            const startIdx = Math.max(0, dayHoursAll.findIndex((h) => h.hour >= currentHour));
            slice24h = dayHoursAll.slice(startIdx, startIdx + sliceLength);
            if (slice24h.length < sliceLength && dailyTimes[1]) {
                const nextDayHours = hourlyByDay.get(dailyTimes[1]) || [];
                slice24h = [...slice24h, ...nextDayHours.slice(0, sliceLength - slice24h.length)];
            }
        } else {
            const dayStart = dayHoursAll.findIndex((h) => h.hour >= 6);
            const fromIdx = dayStart >= 0 ? dayStart : 0;
            slice24h = dayHoursAll.slice(fromIdx, fromIdx + sliceLength);
            if (slice24h.length < sliceLength && dailyTimes[i + 1]) {
                const nextDayHours = hourlyByDay.get(dailyTimes[i + 1]) || [];
                slice24h = [...slice24h, ...nextDayHours.slice(0, sliceLength - slice24h.length)];
            }
        }

        const dayExtra = {
            temperature: null,
            temperature_min: tempMin,
            rain: rainSum,
            showers: showersSum,
            snowfall: snowfallSum,
            hail: hailMax,
        };

        return {
            date: dateStr,
            weather_code: code,
            condition: mapWeatherCode(code, dayExtra),
            conditions: buildDayConditions({
                weather_code: code,
                wind_speed: windMax,
                snow_depth: snowDepth,
                ...dayExtra,
            }),
            temp_max: tempMax,
            temp_min: tempMin,
            apparent_temperature_max: appTempMax,
            apparent_temperature_min: appTempMin,
            precipitation_probability: dailyRaw.precipitation_probability_max?.[i] ?? null,
            wind_speed_max: windMax,
            wind_direction: windDir,
            humidity,
            humidity_max: humidityMax,
            humidity_min: humidityMin,
            rain_sum: rainSum,
            showers_sum: showersSum,
            snowfall_sum: snowfallSum,
            hail_max: hailMax,
            hourly_24h: slice24h,
            hourly_12h: slice24h,
        };
    });

    return {
        region: {lat: gridLat, lon: gridLon},
        temperature: current.temperature_2m ?? null,
        humidity: current.relative_humidity_2m ?? null,
        precipitation_probability: precipProb,
        weather_code: current.weather_code ?? null,
        is_day: current.is_day ?? null,
        wind_speed: current.wind_speed_10m ?? null,
        wind_direction: current.wind_direction_10m ?? null,
        snow_depth: current.snow_depth ?? 0,
        rain: current.rain ?? 0,
        showers: current.showers ?? 0,
        snowfall: current.snowfall ?? 0,
        hail: current.hail ?? 0,
        forecast,
        feels_like: current.apparent_temperature ?? null,
        updated_at: nowSec,
        cached: false,
    };
}

function requestPositionOnce() {
    return new Promise((resolve) => {
        if (geoSkipped.value) {
            resolve({coords: null, denied: false});
            return;
        }

        if (!navigator?.geolocation) {
            resolve({coords: null, denied: false});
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
                resolve({coords: null, denied});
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

    const {coords} = await requestPositionOnce();
    if (coords) {
        writeCachedCoords(coords);
        await saveCoordsToServer(coords);
        await syncGeoPermission();
        return coords;
    }

    return null;
}

async function runWeatherFetch({forceGeo = false} = {}) {
    weatherLoading.value = true;
    weatherError.value = "";

    try {
        let coords = readCachedCoords({allowExpired: true});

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

        const lang = getActiveLang();
        const payload = await requestOpenMeteo(coords.lat, coords.lon);
        const locationLabel = await resolvePlaceName(payload.region.lat, payload.region.lon, lang);
        const normalized = normalizeWeather(
            {
                ...payload,
                placeName: locationLabel,
                locationLabel,
            },
            lang
        );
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

function startBackgroundRefresh({forceGeo = false} = {}) {
    if (inflightPromise) {
        return inflightPromise;
    }

    inflightPromise = runWeatherFetch({forceGeo}).finally(() => {
        inflightPromise = null;
    });

    return inflightPromise;
}

export async function fetchWeather({force = false, forceGeo = false} = {}) {
    await syncGeoPermission();

    const lang = getActiveLang();
    const entry = readCachedWeather();
    const isFresh = entry ? Date.now() - entry.savedAt < WEATHER_TTL_MS : false;

    if (!force && !forceGeo && entry?.payload) {
        const cachedPayload = {...entry.payload, cached: true};
        weatherData.value = normalizeWeather(cachedPayload, lang);
        weatherError.value = "";

        if (isFresh) {
            if (
                weatherData.value?.region &&
                !readPlaceMap()[`${weatherData.value.region.lat},${weatherData.value.region.lon}:${lang}`]
            ) {
                resolvePlaceName(weatherData.value.region.lat, weatherData.value.region.lon, lang).then((name) => {
                    if (weatherData.value && getActiveLang() === lang) {
                        weatherData.value = normalizeWeather(
                            {...weatherData.value, locationLabel: name, placeName: name},
                            lang
                        );
                    }
                });
            }
            return weatherData.value;
        }

        startBackgroundRefresh({forceGeo: false});
        return weatherData.value;
    }

    return startBackgroundRefresh({forceGeo});
}

export function hasSavedCoords() {
    return Boolean(readCachedCoords({allowExpired: true}));
}

export function getSeasonByMonth(month) {
    const m = Number(month);
    if (m === 12 || m === 1 || m === 2) return "winter";
    if (m >= 3 && m <= 5) return "spring";
    if (m >= 6 && m <= 8) return "summer";
    if (m >= 9 && m <= 11) return "autumn";
    return "winter";
}

function resolveDateLocale(localeOrLang) {
    const norm = normalizeLangCode(localeOrLang);
    if (!norm) {
        return getActiveLang() === "ru" ? "ru-RU" : "en-US";
    }
    return norm === "ru" ? "ru-RU" : "en-US";
}

export function getDayAndMonth(date = new Date(), locale = null) {
    const resolvedLocale = resolveDateLocale(locale);
    const isRu = resolvedLocale.startsWith("ru");

    const day = date.getDate();
    const month = date.getMonth() + 1;
    const year = date.getFullYear();
    const yearShort = String(year).slice(-2);

    const dayPadded = String(day).padStart(2, "0");
    const monthPadded = String(month).padStart(2, "0");

    const weekdayShort = date
        .toLocaleString(resolvedLocale, {weekday: "short"})
        .replace(/\.$/, "");

    const monthShort = date
        .toLocaleString(resolvedLocale, {month: "short"})
        .replace(/\.$/, "");

    const monthLong = date.toLocaleString(resolvedLocale, {month: "long"});

    const weekdayDayMonth = isRu
        ? `${weekdayShort}, ${day} ${monthShort}.`
        : `${weekdayShort}, ${monthShort} ${day}`;

    return {
        day,
        month,
        year,
        yearShort,
        dayPadded,
        monthPadded,
        weekdayShort,
        monthShort,
        monthLong,
        weekdayDayMonth,
        shortDate: `${dayPadded}.${monthPadded}`,
        shortDateWithYear: `${dayPadded}.${monthPadded}.${yearShort}`,
        fullNumericDate: `${dayPadded}.${monthPadded}.${year}`,
        readableDate: `${day} ${monthShort}`,
        fullReadableDate: `${day} ${monthShort} ${year}`,
    };
}

export const WEATHER_PHOTOS = {
    fog: {
        id: "fog",
        src: "/weather/fog.webp",
        altRu: "Туман",
        altEn: "Fog",
    },
    hail: {
        id: "hail",
        src: "/weather/hail.webp",
        altRu: "Град",
        altEn: "Hail",
    },
    sleet: {
        id: "sleet",
        src: "/weather/sleet.webp",
        altRu: "Мокрый снег",
        altEn: "Sleet",
    },
    rain: {
        id: "rain",
        src: "/weather/rain.webp",
        altRu: "Дождь",
        altEn: "Rain",
    },
    snow: {
        id: "snow",
        src: "/weather/snow.webp",
        altRu: "Снег",
        altEn: "Snow",
    },
    thunder: {
        id: "thunder",
        src: "/weather/thunder.webp",
        altRu: "Гроза",
        altEn: "Thunderstorm",
    },
    wind: {
        id: "wind",
        src: "/weather/wind.webp",
        altRu: "Ветер",
        altEn: "Wind",
    },
    frost: {
        id: "frost",
        src: "/weather/frost.webp",
        altRu: "Мороз / иней",
        altEn: "Frost",
    },
    snow_cover: {
        id: "snow_cover",
        src: "/weather/snow-cover.webp",
        altRu: "Снежный покров",
        altEn: "Snow cover",
    },
    cloudy: {
        id: "cloudy",
        src: "/weather/cloudy.webp",
        altRu: "Облачно",
        altEn: "Cloudy",
    },
    clear: {
        id: "clear",
        src: "/weather/clear.webp",
        altRu: "Ясно",
        altEn: "Clear",
    },
};

const FALLBACK_PHOTO = {
    id: "default",
    src: "/weather/clear.webp",
    altRu: "Погода",
    altEn: "Weather",
};

export function getDayPhotos(
    day,
    photoMap = WEATHER_PHOTOS,
    {deduplicate = true, fallback = FALLBACK_PHOTO} = {}
) {
    const rawConditions = Array.isArray(day?.conditions) ? day.conditions : [];
    const list = deduplicate ? [...new Set(rawConditions)] : rawConditions;

    const photos = list
        .map((cond) => photoMap[cond] || null)
        .filter(Boolean);

    if (photos.length > 0) {
        return photos;
    }

    return fallback ? [fallback] : [];
}

export const currentTemp = computed(() => {
    const val = Number(weatherData.value?.temperature);
    return Number.isFinite(val) ? formatTemp(val) : null;
});

export const tempUnit = ref(localStorage.getItem("pet_temp_unit") || "c"); // "c" | "f"
export const windUnit = ref(localStorage.getItem("pet_wind_unit") || "kmh"); // "kmh" | "ms"

export function setTempUnit(unit) {
    tempUnit.value = unit === "f" ? "f" : "c";
    try {
        localStorage.setItem("pet_temp_unit", tempUnit.value);
    } catch {
    }
}

export function setWindUnit(unit) {
    windUnit.value = unit === "ms" ? "ms" : "kmh";
    try {
        localStorage.setItem("pet_wind_unit", windUnit.value);
    } catch {
    }
}

export function convertTempValue(val) {
    const num = Number(val);
    if (!Number.isFinite(num)) return null;
    if (tempUnit.value === "f") {
        return (num * 9) / 5 + 32;
    }
    return num;
}

export function formatTemp(val) {
    const converted = convertTempValue(val);
    if (!Number.isFinite(converted)) return "—";
    const rounded = Math.round(converted);
    return `${rounded > 0 ? `+${rounded}` : rounded}°${tempUnit.value === "f" ? "F" : "С"}`;
}

export function formatWindSpeed(val, isRu = true) {
    const num = Number(val);
    if (!Number.isFinite(num)) return null;
    if (windUnit.value === "ms") {
        const ms = Math.round(num / 3.6);
        return `${ms} ${isRu ? "м/с" : "m/s"}`;
    }
    return `${Math.round(num)} ${isRu ? "км/ч" : "km/h"}`;
}