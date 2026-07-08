/**
 * SKYFLOW - Premium Weather Forecast Web Application (Vanilla JS)
 * Core Logic, API Client, State Sync, and UI Rendering
 */

/* ==========================================================================
   1. CONSTANTS, CONFIG & STATE MANAGEMENT
   ========================================================================== */

const CONFIG = {
  DEFAULT_CITY: "New York",
  AUTO_REFRESH_INTERVAL: 5 * 60 * 1000, // 5 minutes in ms
  LOCAL_STORAGE_KEYS: {
    API_KEY: "skyflow_api_key",
    THEME: "skyflow_theme",
    FAVORITES: "skyflow_favorites",
    HISTORY: "skyflow_history"
  }
};

// Global App State
const state = {
  apiKey: localStorage.getItem(CONFIG.LOCAL_STORAGE_KEYS.API_KEY) || null,
  isDemoMode: false,
  currentCity: CONFIG.DEFAULT_CITY,
  coordinates: { lat: 40.7128, lon: -74.0060 }, // Default NYC
  weatherData: null,
  forecastData: null,
  pollutionData: null,
  // Clean up favorites and history from localStorage to remove any corrupt null/undefined values
  favorites: (JSON.parse(localStorage.getItem(CONFIG.LOCAL_STORAGE_KEYS.FAVORITES)) || []).filter(c => typeof c === 'string'),
  searchHistory: (JSON.parse(localStorage.getItem(CONFIG.LOCAL_STORAGE_KEYS.HISTORY)) || []).filter(c => typeof c === 'string'),
  autoRefreshTimer: null
};

// Mock Data for Demo/Fallback Mode
const MOCK_WEATHER = {
  name: "Paris (Demo)",
  sys: { 
    country: "FR",
    sunrise: Math.floor(Date.now() / 1000) - 14 * 3600, // Sunrise approx 14h ago
    sunset: Math.floor(Date.now() / 1000) - 2 * 3600    // Sunset approx 2h ago
  },
  main: {
    temp: 21.5,
    feels_like: 20.8,
    temp_max: 24,
    temp_min: 16,
    humidity: 62,
    pressure: 1015
  },
  weather: [{ main: "Clouds", description: "scattered clouds", icon: "03d", id: 802 }],
  wind: { speed: 4.2, deg: 210 },
  visibility: 10000,
  dt: Math.floor(Date.now() / 1000),
  coord: { lat: 48.8566, lon: 2.3522 },
  timezone: 3600
};

const MOCK_FORECAST = {
  list: Array.from({ length: 40 }, (_, index) => {
    const timeOffset = index * 3 * 60 * 60; // 3-hour steps
    const date = new Date(Date.now() + timeOffset * 1000);
    const dayOffset = Math.floor(index / 8);
    const hour = date.getHours();
    
    // Simulate cyclic temperature wave
    const baseTemp = 18 - (dayOffset * 0.5);
    const hourlyTemp = Math.round(baseTemp + Math.sin((hour - 6) / 24 * 2 * Math.PI) * 4);
    
    // Simulate rainfall probability
    const pop = (index % 5 === 0) ? 0.6 : (index % 7 === 0) ? 0.35 : 0;
    const weatherCondition = pop > 0.5 ? 
      { main: "Rain", description: "light rain", icon: "10d" } : 
      (index % 3 === 0 ? { main: "Clouds", description: "scattered clouds", icon: "03d" } : { main: "Clear", description: "clear sky", icon: "01d" });

    return {
      dt: Math.floor(date.getTime() / 1000),
      main: {
        temp: hourlyTemp,
        temp_min: hourlyTemp - 2,
        temp_max: hourlyTemp + 2,
        humidity: 60 + (index % 4) * 5
      },
      weather: [weatherCondition],
      pop: pop,
      dt_txt: date.toISOString().replace('T', ' ').substring(0, 19)
    };
  })
};

const MOCK_POLLUTION = {
  list: [{
    main: { aqi: 2 },
    components: { pm2_5: 12.5, pm10: 18.2, no2: 8.4, o3: 42.1 }
  }]
};

/* ==========================================================================
   2. SVG WEATHER ICON GENERATOR (Dynamic & Beautiful)
   ========================================================================== */

/**
 * Returns an inline SVG string for weather icons with embedded CSS classes for animations.
 * @param {string} iconCode OpenWeather Icon Code (e.g. "01d", "10n")
 * @returns {string} SVG HTML string
 */
function getWeatherSVG(iconCode) {
  const isNight = iconCode.endsWith('n');
  const code = iconCode.substring(0, 2);

  // Colors for styling SVGs
  const sunColor = "#f59e0b";
  const cloudColor = "#cbd5e1";
  const rainColor = "#38bdf8";
  const snowColor = "#e2e8f0";
  const lightningColor = "#fbbf24";
  const moonColor = "#94a3b8";

  switch (code) {
    case '01': // Clear Sky
      if (isNight) {
        return `
          <svg viewBox="0 0 100 100" class="animated-float">
            <path d="M75,55 C70,30 45,25 35,30 C50,45 50,65 75,70 C78,70 80,68 75,55 Z" fill="${moonColor}" />
            <circle cx="25" cy="25" r="2" fill="#fff" class="animated-pulse" />
            <circle cx="45" cy="15" r="1.5" fill="#fff" class="animated-pulse" style="animation-delay: 0.5s" />
            <circle cx="30" cy="55" r="2.5" fill="#fff" class="animated-pulse" style="animation-delay: 1s" />
          </svg>`;
      } else {
        return `
          <svg viewBox="0 0 100 100" class="animated-spin">
            <circle cx="50" cy="50" r="20" fill="${sunColor}" />
            <g stroke="${sunColor}" stroke-width="4" stroke-linecap="round">
              <line x1="50" y1="12" x2="50" y2="22" />
              <line x1="50" y1="78" x2="50" y2="88" />
              <line x1="12" y1="50" x2="22" y2="50" />
              <line x1="78" y1="50" x2="88" y2="50" />
              <line x1="23" y1="23" x2="30" y2="30" />
              <line x1="70" y1="70" x2="77" y2="77" />
              <line x1="70" y1="30" x2="77" y2="23" />
              <line x1="23" y1="77" x2="30" y2="70" />
            </g>
          </svg>`;
      }

    case '02': // Few Clouds (Sun/Moon + Cloud)
      if (isNight) {
        return `
          <svg viewBox="0 0 100 100">
            <path d="M65,40 C60,20 40,15 30,20 C42,32 42,48 65,52 Z" fill="${moonColor}" class="animated-float" />
            <path d="M25,65 C25,55 35,45 48,45 C55,35 70,35 75,45 C85,45 90,55 90,65 C90,75 80,80 70,80 L35,80 C25,80 25,75 25,65 Z" fill="${cloudColor}" class="animated-float" style="animation-delay: 0.5s" />
          </svg>`;
      } else {
        return `
          <svg viewBox="0 0 100 100">
            <circle cx="35" cy="35" r="16" fill="${sunColor}" class="animated-spin" style="animation-duration: 40s" />
            <path d="M25,65 C25,55 35,45 48,45 C55,35 70,35 75,45 C85,45 90,55 90,65 C90,75 80,80 70,80 L35,80 C25,80 25,75 25,65 Z" fill="${cloudColor}" class="animated-float" />
          </svg>`;
      }

    case '03': // Scattered Clouds
    case '04': // Broken Clouds
      return `
        <svg viewBox="0 0 100 100" class="animated-float">
          <path d="M20,65 C20,55 30,48 42,48 C48,38 62,38 68,48 C78,48 83,55 83,65 C83,75 73,78 65,78 L35,78 C25,78 20,75 20,65 Z" fill="${cloudColor}" />
          <path d="M42,50 C42,43 50,38 58,38 C62,30 72,30 76,38 C83,38 88,43 88,50 C88,57 80,60 74,60 L54,60 C46,60 42,57 42,50 Z" fill="#94a3b8" style="opacity: 0.7; transform: translate(-10px, -12px) scale(0.85);" />
        </svg>`;

    case '09': // Shower Rain
    case '10': // Rain (Cloud + Rain drops)
      return `
        <svg viewBox="0 0 100 100">
          <path d="M25,55 C25,45 35,38 48,38 C55,28 70,28 75,38 C85,38 90,45 90,55 C90,65 80,70 70,70 L35,70 C25,70 25,65 25,55 Z" fill="${cloudColor}" class="animated-float" />
          <g stroke="${rainColor}" stroke-width="3" stroke-linecap="round" class="rain-drops">
            <line x1="38" y1="78" x2="34" y2="88" stroke-dasharray="8 8" style="animation: rain-fall 1s linear infinite" />
            <line x1="50" y1="78" x2="46" y2="88" stroke-dasharray="8 8" style="animation: rain-fall 1s linear infinite; animation-delay: 0.3s" />
            <line x1="62" y1="78" x2="58" y2="88" stroke-dasharray="8 8" style="animation: rain-fall 1s linear infinite; animation-delay: 0.6s" />
            <line x1="74" y1="78" x2="70" y2="88" stroke-dasharray="8 8" style="animation: rain-fall 1s linear infinite; animation-delay: 0.1s" />
          </g>
        </svg>`;

    case '11': // Thunderstorm (Cloud + Lightning)
      return `
        <svg viewBox="0 0 100 100">
          <path d="M25,55 C25,45 35,38 48,38 C55,28 70,28 75,38 C85,38 90,45 90,55 C90,65 80,70 70,70 L35,70 C25,70 25,65 25,55 Z" fill="#475569" class="animated-float" />
          <polygon points="50,68 40,82 48,82 42,95 58,78 50,78" fill="${lightningColor}" style="animation: lightning-flash 2.5s infinite" />
        </svg>`;

    case '13': // Snow
      return `
        <svg viewBox="0 0 100 100">
          <path d="M25,55 C25,45 35,38 48,38 C55,28 70,28 75,38 C85,38 90,45 90,55 C90,65 80,70 70,70 L35,70 C25,70 25,65 25,55 Z" fill="${cloudColor}" class="animated-float" />
          <g fill="${snowColor}">
            <circle cx="38" cy="78" r="3" style="animation: snow-fall 2.2s linear infinite" />
            <circle cx="50" cy="82" r="2.5" style="animation: snow-fall 1.8s linear infinite; animation-delay: 0.5s" />
            <circle cx="62" cy="76" r="3" style="animation: snow-fall 2.5s linear infinite; animation-delay: 1.1s" />
            <circle cx="72" cy="80" r="2" style="animation: snow-fall 2s linear infinite; animation-delay: 0.2s" />
          </g>
        </svg>`;

    case '50': // Atmosphere (Mist/Fog/Haze)
      return `
        <svg viewBox="0 0 100 100" class="animated-float" style="animation-duration: 6s">
          <g stroke="${cloudColor}" stroke-width="4" stroke-linecap="round" opacity="0.8">
            <line x1="25" y1="35" x2="75" y2="35" stroke-dasharray="10 6" style="animation: float 6s ease-in-out infinite" />
            <line x1="20" y1="47" x2="80" y2="47" stroke-dasharray="15 8" style="animation: float 6s ease-in-out infinite; animation-delay: 1s" />
            <line x1="28" y1="59" x2="72" y2="59" stroke-dasharray="8 5" style="animation: float 6s ease-in-out infinite; animation-delay: 2s" />
            <line x1="22" y1="71" x2="78" y2="71" stroke-dasharray="12 7" style="animation: float 6s ease-in-out infinite; animation-delay: 1.5s" />
          </g>
        </svg>`;

    default:
      return `<i class="fa-solid fa-cloud-sun placeholder-icon animated-pulse"></i>`;
  }
}

/**
 * Returns weather condition class corresponding to API weather conditions.
 * Used for dynamic background changes.
 * @param {string} weatherMain Core weather description from OpenWeather API
 * @param {string} iconCode Icon code to check night/day
 * @returns {string} Class name
 */
function getBgClassByWeather(weatherMain, iconCode) {
  const isNight = iconCode ? iconCode.endsWith('n') : false;
  
  if (isNight && (weatherMain === 'Clear' || weatherMain === 'Clouds' && iconCode === '02n')) {
    return 'clear-night';
  }
  
  switch (weatherMain) {
    case 'Clear': return 'clear-day';
    case 'Rain':
    case 'Drizzle': return 'rain';
    case 'Thunderstorm': return 'thunderstorm';
    case 'Snow': return 'snow';
    case 'Clouds': return 'clouds';
    case 'Mist':
    case 'Smoke':
    case 'Haze':
    case 'Dust':
    case 'Fog':
    case 'Sand':
    case 'Ash':
    case 'Squall':
    case 'Tornado': return 'mist';
    default: return 'clear-day';
  }
}

/**
 * Converts weather icon codes to simple emojis for display hacks
 */
function getWeatherEmoji(iconCode) {
  const code = iconCode.substring(0, 2);
  const isNight = iconCode.endsWith('n');
  
  const emojis = {
    '01': isNight ? '🌙' : '☀️',
    '02': isNight ? '☁️' : '⛅',
    '03': '☁️',
    '04': '☁️',
    '09': '🌧️',
    '10': isNight ? '🌧️' : '🌦️',
    '11': '⛈️',
    '13': '❄️',
    '50': '🌫️'
  };
  
  return emojis[code] || '🌡️';
}

/* ==========================================================================
   3. TOAST NOTIFICATION SYSTEM
   ========================================================================== */

const toastManager = {
  container: document.getElementById("toast-container"),

  /**
   * Spawns a custom toast notification.
   * @param {string} message Text message to display
   * @param {string} type Style type: 'success', 'error', 'info', 'warning'
   * @param {number} duration Expiry time in ms
   */
  show(message, type = "info", duration = 4000) {
    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;
    
    // Choose icon
    let iconClass = "fa-circle-info";
    if (type === "success") iconClass = "fa-circle-check";
    if (type === "error") iconClass = "fa-circle-xmark";
    if (type === "warning") iconClass = "fa-circle-exclamation";
    
    toast.innerHTML = `
      <i class="fa-solid ${iconClass}"></i>
      <span>${message}</span>
    `;
    
    this.container.appendChild(toast);
    
    // Force reflow and add class to slide in
    setTimeout(() => toast.classList.add("show"), 10);
    
    // Auto dismiss
    setTimeout(() => {
      toast.classList.remove("show");
      toast.addEventListener("transitionend", () => {
        toast.remove();
      });
    }, duration);
  }
};

/* ==========================================================================
   4. API CLIENT (OpenWeather Integration)
   ========================================================================== */

const apiClient = {
  
  /**
   * Fetches weather coordinates for a city query.
   * Uses Geocoding API.
   * @param {string} city Query city name
   */
  async getCoords(city) {
    if (state.isDemoMode) {
      return { lat: 48.8566, lon: 2.3522, name: "Paris (Demo)", country: "FR" }; // Coordinates for Paris in Demo mode
    }

    if (!state.apiKey) throw new Error("API Key missing");

    const response = await fetch(
      `https://api.openweathermap.org/geo/1.0/direct?q=${encodeURIComponent(city)}&limit=1&appid=${state.apiKey}`
    );
    
    if (!response.ok) {
      throw new Error(`HTTP Error: ${response.status}`);
    }
    
    const data = await response.json();
    if (data.length === 0) {
      throw new Error("City not found. Please check spelling.");
    }
    
    return { 
      lat: data[0].lat, 
      lon: data[0].lon,
      name: data[0].name,
      country: data[0].country
    };
  },

  /**
   * Fetches atmospheric parameters for coordinates.
   */
  async getWeather(lat, lon) {
    if (state.isDemoMode) return MOCK_WEATHER;
    if (!state.apiKey) throw new Error("API Key missing");

    const response = await fetch(
      `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&units=metric&appid=${state.apiKey}`
    );
    if (!response.ok) throw new Error(`HTTP Error: ${response.status}`);
    return await response.json();
  },

  /**
   * Fetches weather forecast data for coordinates.
   */
  async getForecast(lat, lon) {
    if (state.isDemoMode) return MOCK_FORECAST;
    if (!state.apiKey) throw new Error("API Key missing");

    const response = await fetch(
      `https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lon}&units=metric&appid=${state.apiKey}`
    );
    if (!response.ok) throw new Error(`HTTP Error: ${response.status}`);
    return await response.json();
  },

  /**
   * Fetches air pollution parameters for coordinates.
   */
  async getAirPollution(lat, lon) {
    if (state.isDemoMode) return MOCK_POLLUTION;
    if (!state.apiKey) throw new Error("API Key missing");

    const response = await fetch(
      `https://api.openweathermap.org/data/2.5/air_pollution?lat=${lat}&lon=${lon}&appid=${state.apiKey}`
    );
    if (!response.ok) throw new Error(`HTTP Error: ${response.status}`);
    return await response.json();
  }
};

/* ==========================================================================
   5. UV INDEX ESTIMATION ENGINE (Dynamic & Free)
   ========================================================================== */

/**
 * Estimates UV Index dynamically based on Coordinates, local time, and cloudiness.
 * (This is because the free tier OpenWeather API key doesn't include the One Call UV endpoint).
 * @param {number} lat Latitude
 * @param {number} clouds Cloudiness percentage (0-100)
 * @returns {object} { value: number, status: string, pct: number }
 */
function estimateUVIndex(lat, clouds) {
  const now = new Date();
  const hours = now.getHours();
  
  // UV peaks at midday (12:00 - 13:00)
  let timeFactor = 0;
  if (hours >= 6 && hours <= 18) {
    timeFactor = Math.sin((hours - 6) / 12 * Math.PI); // Bell curve peaking at 12:00
  }
  
  // Latitude factor (UV is higher near the equator, lat = 0)
  const absLat = Math.abs(lat);
  const latFactor = Math.max(0.1, 1 - (absLat / 70)); // Diminishes towards poles
  
  // Cloudiness factor (clouds block UV, but not completely)
  const cloudFactor = 1 - (clouds * 0.75 / 100);
  
  // Maximum possible UV index is 12 (approx)
  const estimatedValue = parseFloat((12 * timeFactor * latFactor * cloudFactor).toFixed(1));
  
  let status = "Low";
  let statusClass = "uv-low";
  
  if (estimatedValue >= 11) {
    status = "Extreme";
    statusClass = "uv-extreme";
  } else if (estimatedValue >= 8) {
    status = "Very High";
    statusClass = "uv-veryhigh";
  } else if (estimatedValue >= 6) {
    status = "High";
    statusClass = "uv-high";
  } else if (estimatedValue >= 3) {
    status = "Moderate";
    statusClass = "uv-mod";
  }
  
  // Percentage for UI progress bar (max index is 12 for UI calculation)
  const pct = Math.min(100, Math.round((estimatedValue / 12) * 100));

  return { value: estimatedValue, status, statusClass, pct };
}

/* ==========================================================================
   6. UI RENDER ENGINE
   ========================================================================== */

const uiRenderer = {
  // Cache DOM Queries
  loader: document.getElementById("loading-overlay"),
  dynamicBg: document.getElementById("dynamic-bg"),
  cityName: document.getElementById("city-name"),
  currentDate: document.getElementById("current-date"),
  addFavBtn: document.getElementById("add-favorite-btn"),
  currentTemp: document.getElementById("current-temp"),
  weatherDesc: document.getElementById("weather-description"),
  tempMax: document.getElementById("temp-max"),
  tempMin: document.getElementById("temp-min"),
  weatherSvg: document.getElementById("weather-svg"),
  feelsLike: document.getElementById("feels-like"),
  lastUpdated: document.getElementById("last-updated"),
  
  // Details Metrics
  aqiValue: document.getElementById("aqi-value"),
  aqiStatus: document.getElementById("aqi-status"),
  aqiPm: document.getElementById("aqi-pm"),
  uvValue: document.getElementById("uv-value"),
  uvStatus: document.getElementById("uv-status"),
  uvBar: document.getElementById("uv-bar"),
  windSpeed: document.getElementById("wind-speed"),
  windDir: document.getElementById("wind-dir"),
  humidity: document.getElementById("humidity"),
  humidityDesc: document.getElementById("humidity-desc"),
  pressure: document.getElementById("pressure"),
  visibility: document.getElementById("visibility"),
  sunriseTime: document.getElementById("sunrise-time"),
  sunsetTime: document.getElementById("sunset-time"),
  
  // Forecasts
  hourlyContainer: document.getElementById("hourly-forecast-list"),
  dailyContainer: document.getElementById("daily-forecast-list"),
  
  // Panels
  favoritesList: document.getElementById("favorites-list"),
  favCount: document.getElementById("fav-count"),
  historyList: document.getElementById("history-list"),

  showLoader() {
    this.loader.classList.add("active");
  },

  hideLoader() {
    // Add brief animation buffer for aesthetic smoothness
    setTimeout(() => {
      this.loader.classList.remove("active");
    }, 400);
  },

  /**
   * Renders the complete application layout using current loaded state data.
   */
  renderAll() {
    if (!state.weatherData) return;

    this.renderCurrentWeather();
    this.renderDetailedMetrics();
    this.renderHourlyForecast();
    this.renderDailyForecast();
    this.renderFavorites();
    this.renderSearchHistory();
    
    // Set dynamic background
    const mainCondition = state.weatherData.weather[0].main;
    const iconCode = state.weatherData.weather[0].icon;
    const bgClass = getBgClassByWeather(mainCondition, iconCode);
    
    this.dynamicBg.className = `dynamic-bg ${bgClass}`;
  },

  renderCurrentWeather() {
    const w = state.weatherData;
    
    this.cityName.innerText = `${w.name}, ${w.sys.country}`;
    
    // Localized formatted date and time
    const localDate = new Date(w.dt * 1000);
    const options = { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true };
    this.currentDate.innerText = localDate.toLocaleString('en-US', options);

    this.currentTemp.innerText = Math.round(w.main.temp);
    this.weatherDesc.innerText = w.weather[0].description;
    
    this.tempMax.innerText = `${Math.round(w.main.temp_max)}°`;
    this.tempMin.innerText = `${Math.round(w.main.temp_min)}°`;
    
    // Load SVG Icon
    this.weatherSvg.innerHTML = getWeatherSVG(w.weather[0].icon);

    this.feelsLike.innerText = `${Math.round(w.main.feels_like)}°C`;
    
    // Add check to see if city is favorited
    if (state.favorites.includes(state.currentCity)) {
      this.addFavBtn.innerHTML = '<i class="fa-solid fa-star text-yellow"></i>';
      this.addFavBtn.classList.add("active");
    } else {
      this.addFavBtn.innerHTML = '<i class="fa-regular fa-star"></i>';
      this.addFavBtn.classList.remove("active");
    }

    // Refresh Time
    const now = new Date();
    this.lastUpdated.innerText = `Last updated: ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  },

  renderDetailedMetrics() {
    const w = state.weatherData;
    const p = state.pollutionData;

    // 1. Air Quality Rendering
    if (p && p.list && p.list[0]) {
      const aqi = p.list[0].main.aqi; // 1 = Good, 2 = Fair, 3 = Moderate, 4 = Poor, 5 = Very Poor
      const statuses = ["", "Good", "Fair", "Moderate", "Poor", "Very Poor"];
      this.aqiValue.innerText = aqi;
      this.aqiStatus.innerText = statuses[aqi];
      this.aqiStatus.className = `badge-status aqi-${aqi}`;
      this.aqiPm.innerText = `PM2.5: ${p.list[0].components.pm2_5.toFixed(1)} | PM10: ${p.list[0].components.pm10.toFixed(1)}`;
    } else {
      this.aqiValue.innerText = "--";
      this.aqiStatus.innerText = "N/A";
    }

    // 2. UV Index Estimation
    const uvInfo = estimateUVIndex(w.coord.lat, w.clouds ? w.clouds.all : 30);
    this.uvValue.innerText = uvInfo.value;
    this.uvStatus.innerText = uvInfo.status;
    this.uvStatus.className = `badge-status ${uvInfo.statusClass}`;
    this.uvBar.style.width = `${uvInfo.pct}%`;

    // 3. Wind Flow
    this.windSpeed.innerHTML = `${Math.round(w.wind.speed * 3.6)} <span class="unit">km/h</span>`; // convert m/s to km/h
    this.windDir.innerHTML = `<i class="fa-solid fa-arrow-up-long direction-arrow" style="transform: rotate(${w.wind.deg}deg)"></i> Direction: ${w.wind.deg}°`;

    // 4. Humidity
    this.humidity.innerHTML = `${w.main.humidity}<span class="unit">%</span>`;
    const dewPoint = Math.round(w.main.temp - ((100 - w.main.humidity) / 5));
    this.humidityDesc.innerText = `Dew point is approx ${dewPoint}°C.`;

    // 5. Pressure & Visibility
    this.pressure.innerHTML = `${w.main.pressure} <span class="unit">hPa</span>`;
    this.visibility.innerHTML = `${(w.visibility / 1000).toFixed(0)} <span class="unit">km</span>`;

    // 6. Sunrise / Sunset
    const timezoneOffset = w.timezone; // offset in seconds
    
    // Function to format time considering timezone offset
    const formatLocalTime = (unixTimestamp) => {
      const utcDate = new Date(unixTimestamp * 1000);
      const localTime = new Date(utcDate.getTime() + (timezoneOffset * 1000) + (utcDate.getTimezoneOffset() * 60 * 1000));
      return localTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
    };

    this.sunriseTime.innerText = formatLocalTime(w.sys.sunrise);
    this.sunsetTime.innerText = formatLocalTime(w.sys.sunset);
  },

  renderHourlyForecast() {
    const f = state.forecastData;
    this.hourlyContainer.innerHTML = "";

    if (!f || !f.list) {
      this.hourlyContainer.innerHTML = `<div class="forecast-placeholder">Hourly data not available.</div>`;
      return;
    }

    const hourlyItems = f.list.slice(0, 8);
    
    hourlyItems.forEach(item => {
      const time = new Date(item.dt * 1000);
      const hoursStr = time.toLocaleTimeString([], { hour: '2-digit', hour12: true });
      const tempVal = Math.round(item.main.temp);
      const rainChance = Math.round((item.pop || 0) * 100);
      const icon = item.weather[0].icon;

      const card = document.createElement("div");
      card.className = "hourly-item glass";
      
      let rainDisplay = "";
      if (rainChance > 10) {
        rainDisplay = `<span class="hourly-rain"><i class="fa-solid fa-droplet"></i> ${rainChance}%</span>`;
      } else {
        rainDisplay = `<span class="hourly-rain" style="opacity: 0"><i class="fa-solid fa-droplet"></i> 0%</span>`;
      }

      card.innerHTML = `
        <span class="hourly-time">${hoursStr}</span>
        <div class="hourly-icon">${getWeatherSVG(icon)}</div>
        <span class="hourly-temp">${tempVal}°</span>
        ${rainDisplay}
      `;
      this.hourlyContainer.appendChild(card);
    });
  },

  renderDailyForecast() {
    const f = state.forecastData;
    this.dailyContainer.innerHTML = "";

    if (!f || !f.list) {
      this.dailyContainer.innerHTML = `<div class="forecast-placeholder">Daily data not available.</div>`;
      return;
    }

    const daysData = {};
    
    f.list.forEach(item => {
      const date = new Date(item.dt * 1000);
      const dayName = date.toLocaleDateString('en-US', { weekday: 'long' });
      const todayName = new Date().toLocaleDateString('en-US', { weekday: 'long' });
      
      const displayName = (dayName === todayName) ? "Today" : dayName;

      if (!daysData[displayName]) {
        daysData[displayName] = {
          temps: [],
          rainChances: [],
          conditions: [],
          icons: []
        };
      }
      
      daysData[displayName].temps.push(item.main.temp);
      daysData[displayName].rainChances.push(item.pop || 0);
      daysData[displayName].conditions.push(item.weather[0].description);
      daysData[displayName].icons.push(item.weather[0].icon);
    });

    const dayKeys = Object.keys(daysData).slice(0, 5);

    dayKeys.forEach(day => {
      const dayObj = daysData[day];
      const maxTemp = Math.round(Math.max(...dayObj.temps));
      const minTemp = Math.round(Math.min(...dayObj.temps));
      const maxRainChance = Math.round(Math.max(...dayObj.rainChances) * 100);
      
      const iconOccurrences = dayObj.icons.reduce((acc, curr) => {
        acc[curr] = (acc[curr] || 0) + 1;
        return acc;
      }, {});
      const frequentIcon = Object.keys(iconOccurrences).reduce((a, b) => iconOccurrences[a] > iconOccurrences[b] ? a : b);
      
      const descOccurrences = dayObj.conditions.reduce((acc, curr) => {
        acc[curr] = (acc[curr] || 0) + 1;
        return acc;
      }, {});
      const frequentDesc = Object.keys(descOccurrences).reduce((a, b) => descOccurrences[a] > descOccurrences[b] ? a : b);

      const row = document.createElement("div");
      row.className = "daily-row glass";
      
      let rainDisplay = "";
      if (maxRainChance > 15) {
        rainDisplay = `<span class="daily-rain-chance"><i class="fa-solid fa-droplet"></i> ${maxRainChance}%</span>`;
      } else {
        rainDisplay = `<span></span>`;
      }

      row.innerHTML = `
        <span class="daily-day">${day}</span>
        <div class="daily-condition">
          <div class="daily-icon">${getWeatherSVG(frequentIcon)}</div>
          <span class="daily-desc">${frequentDesc}</span>
        </div>
        ${rainDisplay}
        <div class="daily-temp-range">
          <span class="daily-temp-min">${minTemp}°</span>
          <span class="daily-temp-max">${maxTemp}°</span>
        </div>
      `;
      
      this.dailyContainer.appendChild(row);
    });
  },

  renderFavorites() {
    this.favoritesList.innerHTML = "";
    this.favCount.innerText = state.favorites.length;

    if (state.favorites.length === 0) {
      this.favoritesList.innerHTML = `<li class="empty-message">No favorite cities added yet.</li>`;
      return;
    }

    state.favorites.forEach(city => {
      const li = document.createElement("li");
      li.innerHTML = `
        <span>${city}</span>
        <i class="fa-solid fa-trash delete-item" title="Delete from Favorites"></i>
      `;
      
      li.querySelector("span").addEventListener("click", () => {
        handleCitySearch(city);
        document.getElementById("favorites-panel").classList.add("hidden");
      });
      
      li.querySelector(".delete-item").addEventListener("click", (e) => {
        e.stopPropagation();
        toggleFavoriteCity(city);
      });

      this.favoritesList.appendChild(li);
    });
  },

  renderSearchHistory() {
    this.historyList.innerHTML = "";

    if (state.searchHistory.length === 0) {
      this.historyList.innerHTML = `<li class="empty-message">Your search history is empty.</li>`;
      return;
    }

    state.searchHistory.forEach(city => {
      const li = document.createElement("li");
      li.innerHTML = `
        <span>${city}</span>
        <i class="fa-solid fa-xmark delete-item" title="Remove from History"></i>
      `;
      
      li.querySelector("span").addEventListener("click", () => {
        handleCitySearch(city);
        document.getElementById("history-panel").classList.add("hidden");
      });
      
      li.querySelector(".delete-item").addEventListener("click", (e) => {
        e.stopPropagation();
        deleteHistoryItem(city);
      });

      this.historyList.appendChild(li);
    });
  }
};

/* ==========================================================================
   7. CONTROLLER & ACTION HANDLERS
   ========================================================================== */

/**
 * Orchestrates API calls, updates global state, and triggers UI updates.
 * @param {string} city City name query
 */
async function handleCitySearch(city) {
  if (!city || city.trim() === "") return;
  
  city = city.trim();
  uiRenderer.showLoader();

  try {
    // 1. Resolve coordinates
    const geo = await apiClient.getCoords(city);
    state.currentCity = geo.name;
    state.coordinates = { lat: geo.lat, lon: geo.lon };

    // 2. Fetch all datasets parallelly
    const [weather, forecast, pollution] = await Promise.all([
      apiClient.getWeather(geo.lat, geo.lon),
      apiClient.getForecast(geo.lat, geo.lon),
      apiClient.getAirPollution(geo.lat, geo.lon)
    ]);

    // 3. Update State
    state.weatherData = weather;
    state.weatherData.name = geo.name;
    state.forecastData = forecast;
    state.pollutionData = pollution;

    addToHistory(geo.name);
    uiRenderer.renderAll();
    
    if (state.isDemoMode) {
      toastManager.show(`Demo Mode: Displaying data for Paris.`, "info");
    } else {
      toastManager.show(`Weather details updated for ${geo.name}.`, "success");
    }

  } catch (error) {
    console.error(error);
    toastManager.show(error.message || "City lookup failed.", "error");
    if (error.message && error.message.includes("401")) {
      document.getElementById("api-modal").classList.remove("hidden");
    }
  } finally {
    uiRenderer.hideLoader();
  }
}

/**
 * Fetches data by coordinates (used by Geolocation API).
 */
async function handleCoordsSearch(lat, lon) {
  uiRenderer.showLoader();
  
  try {
    let resolvedName = "Current Location";
    
    if (!state.isDemoMode && state.apiKey) {
      const response = await fetch(
        `https://api.openweathermap.org/geo/1.0/reverse?lat=${lat}&lon=${lon}&limit=1&appid=${state.apiKey}`
      );
      if (response.ok) {
        const data = await response.json();
        if (data.length > 0) {
          resolvedName = data[0].name;
        }
      }
    } else if (state.isDemoMode) {
      resolvedName = "Paris (Demo Location)";
    }

    const [weather, forecast, pollution] = await Promise.all([
      apiClient.getWeather(lat, lon),
      apiClient.getForecast(lat, lon),
      apiClient.getAirPollution(lat, lon)
    ]);

    state.currentCity = resolvedName;
    state.coordinates = { lat, lon };
    state.weatherData = weather;
    state.weatherData.name = resolvedName;
    state.forecastData = forecast;
    state.pollutionData = pollution;

    addToHistory(resolvedName);
    uiRenderer.renderAll();
    toastManager.show(`Fetched current location: ${resolvedName}.`, "success");

  } catch (error) {
    console.error(error);
    toastManager.show(error.message || "Failed to fetch coordinates weather.", "error");
    if (error.message && error.message.includes("401")) {
      document.getElementById("api-modal").classList.remove("hidden");
    }
  } finally {
    uiRenderer.hideLoader();
  }
}

/**
 * Local Storage Search History Manager
 */
function addToHistory(city) {
  if (!city) return;
  // Remove duplicates and ensure elements are strings to prevent null pointers
  state.searchHistory = state.searchHistory.filter(c => c && typeof c === 'string' && c.toLowerCase() !== city.toLowerCase());
  state.searchHistory.unshift(city);
  if (state.searchHistory.length > 8) {
    state.searchHistory.pop();
  }
  
  localStorage.setItem(CONFIG.LOCAL_STORAGE_KEYS.HISTORY, JSON.stringify(state.searchHistory));
  uiRenderer.renderSearchHistory();
}

function deleteHistoryItem(city) {
  state.searchHistory = state.searchHistory.filter(c => c !== city);
  localStorage.setItem(CONFIG.LOCAL_STORAGE_KEYS.HISTORY, JSON.stringify(state.searchHistory));
  uiRenderer.renderSearchHistory();
  toastManager.show(`Removed ${city} from search history.`, "info");
}

function clearHistory() {
  state.searchHistory = [];
  localStorage.removeItem(CONFIG.LOCAL_STORAGE_KEYS.HISTORY);
  uiRenderer.renderSearchHistory();
  toastManager.show("Search history cleared.", "info");
}

/**
 * Local Storage Favorite Cities Manager
 */
function toggleFavoriteCity(city) {
  const isFav = state.favorites.includes(city);
  
  if (isFav) {
    state.favorites = state.favorites.filter(c => c !== city);
    toastManager.show(`Removed ${city} from Favorites.`, "info");
  } else {
    state.favorites.push(city);
    toastManager.show(`Added ${city} to Favorites!`, "success");
  }
  
  localStorage.setItem(CONFIG.LOCAL_STORAGE_KEYS.FAVORITES, JSON.stringify(state.favorites));
  uiRenderer.renderFavorites();
  
  if (state.currentCity === city) {
    uiRenderer.renderCurrentWeather();
  }
}

/* ==========================================================================
   8. EVENT LISTENERS, AUTO-REFRESH & MODAL ACTIONS
   ========================================================================== */

function initializeEventListeners() {
  
  // 1. Search Form
  document.getElementById("search-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const query = document.getElementById("search-input").value.trim();
    if (query) {
      handleCitySearch(query);
      document.getElementById("search-input").value = "";
    }
  });

  // 2. Geolocation Button
  document.getElementById("geo-btn").addEventListener("click", () => {
    if (!navigator.geolocation) {
      toastManager.show("Geolocation is not supported by your browser.", "warning");
      return;
    }
    
    toastManager.show("Requesting location access...", "info");
    
    navigator.geolocation.getCurrentPosition(
      (position) => {
        handleCoordsSearch(position.coords.latitude, position.coords.longitude);
      },
      (error) => {
        console.error(error);
        toastManager.show("Location access denied or timed out.", "error");
      },
      { enableHighAccuracy: true, timeout: 5000 }
    );
  });

  // 3. Favorites Toggle Panel
  const favToggle = document.getElementById("favorites-toggle");
  const favPanel = document.getElementById("favorites-panel");
  favToggle.addEventListener("click", (e) => {
    e.stopPropagation();
    favPanel.classList.toggle("hidden");
    document.getElementById("history-panel").classList.add("hidden");
  });

  // 4. Search History Toggle Panel
  const histToggle = document.getElementById("history-toggle");
  const histPanel = document.getElementById("history-panel");
  histToggle.addEventListener("click", (e) => {
    e.stopPropagation();
    histPanel.classList.toggle("hidden");
    favPanel.classList.add("hidden");
  });

  // Clear search history
  document.getElementById("clear-history").addEventListener("click", () => {
    clearHistory();
  });

  // Click outside to close panels
  document.addEventListener("click", (e) => {
    if (!favPanel.contains(e.target) && e.target !== favToggle) {
      favPanel.classList.add("hidden");
    }
    if (!histPanel.contains(e.target) && e.target !== histToggle) {
      histPanel.classList.add("hidden");
    }
  });

  // 5. Add Current Weather to Favorites Button
  document.getElementById("add-favorite-btn").addEventListener("click", () => {
    if (state.currentCity) {
      toggleFavoriteCity(state.currentCity);
    }
  });

  // 6. Tabs switching
  const tabButtons = document.querySelectorAll(".tab-btn");
  tabButtons.forEach(btn => {
    btn.addEventListener("click", () => {
      tabButtons.forEach(b => b.classList.remove("active"));
      document.querySelectorAll(".tab-pane").forEach(p => p.classList.remove("active"));
      
      btn.classList.add("active");
      const targetTab = btn.getAttribute("data-tab");
      document.getElementById(`tab-${targetTab}`).classList.add("active");
    });
  });

  // 7. Light/Dark Theme Switcher
  const themeToggle = document.getElementById("theme-toggle");
  const savedTheme = localStorage.getItem(CONFIG.LOCAL_STORAGE_KEYS.THEME) || "dark";
  document.documentElement.setAttribute("data-theme", savedTheme);
  updateThemeIcon(savedTheme);

  themeToggle.addEventListener("click", () => {
    const currentTheme = document.documentElement.getAttribute("data-theme");
    const nextTheme = currentTheme === "dark" ? "light" : "dark";
    
    document.documentElement.setAttribute("data-theme", nextTheme);
    localStorage.setItem(CONFIG.LOCAL_STORAGE_KEYS.THEME, nextTheme);
    updateThemeIcon(nextTheme);
    toastManager.show(`Switched to ${nextTheme === 'dark' ? 'Dark' : 'Light'} Mode.`, "info", 2000);
  });

  function updateThemeIcon(theme) {
    const icon = themeToggle.querySelector("i");
    if (theme === "dark") {
      icon.className = "fa-solid fa-sun";
      themeToggle.title = "Switch to Light Mode";
    } else {
      icon.className = "fa-solid fa-moon";
      themeToggle.title = "Switch to Dark Mode";
    }
  }

  // 8. API Key Modal Controls
  const apiModal = document.getElementById("api-modal");
  const settingsBtn = document.getElementById("settings-btn");
  const closeModalBtn = document.getElementById("close-modal");
  const apiKeyForm = document.getElementById("api-key-form");
  const apiKeyInput = document.getElementById("api-key-input");
  const visibilityBtn = document.getElementById("toggle-key-visibility");
  const demoKeyBtn = document.getElementById("demo-key-btn");

  settingsBtn.addEventListener("click", () => {
    if (state.apiKey) {
      apiKeyInput.value = state.apiKey;
    }
    apiModal.classList.remove("hidden");
  });

  closeModalBtn.addEventListener("click", () => {
    apiModal.classList.add("hidden");
  });

  visibilityBtn.addEventListener("click", () => {
    const type = apiKeyInput.getAttribute("type") === "password" ? "text" : "password";
    apiKeyInput.setAttribute("type", type);
    visibilityBtn.querySelector("i").classList.toggle("fa-eye");
    visibilityBtn.querySelector("i").classList.toggle("fa-eye-slash");
  });

  apiKeyForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const key = apiKeyInput.value.trim();
    if (key.length === 32) {
      localStorage.setItem(CONFIG.LOCAL_STORAGE_KEYS.API_KEY, key);
      state.apiKey = key;
      state.isDemoMode = false;
      apiModal.classList.add("hidden");
      toastManager.show("API Key saved successfully! Reloading data...", "success");
      handleCitySearch(state.currentCity);
    } else {
      toastManager.show("Invalid API Key format (must be 32 characters).", "error");
    }
  });

  demoKeyBtn.addEventListener("click", () => {
    state.isDemoMode = true;
    state.apiKey = null;
    localStorage.removeItem(CONFIG.LOCAL_STORAGE_KEYS.API_KEY);
    apiModal.classList.add("hidden");
    toastManager.show("Mock mode activated. Displaying simulator metrics.", "warning");
    handleCitySearch("Paris");
  });
}

/**
 * Auto refreshes weather parameters on active city every 5 minutes.
 */
function setupAutoRefresh() {
  if (state.autoRefreshTimer) {
    clearInterval(state.autoRefreshTimer);
  }
  
  state.autoRefreshTimer = setInterval(() => {
    console.log(`Auto refreshing weather for ${state.currentCity}...`);
    apiClient.getCoords(state.currentCity)
      .then(geo => {
        return Promise.all([
          apiClient.getWeather(geo.lat, geo.lon),
          apiClient.getForecast(geo.lat, geo.lon),
          apiClient.getAirPollution(geo.lat, geo.lon)
        ]);
      })
      .then(([weather, forecast, pollution]) => {
        state.weatherData = weather;
        state.forecastData = forecast;
        state.pollutionData = pollution;
        uiRenderer.renderAll();
        toastManager.show(`Atmospheric readings refreshed.`, "info", 2000);
      })
      .catch(err => {
        console.error("Auto refresh error", err);
      });
  }, CONFIG.AUTO_REFRESH_INTERVAL);
}

/* ==========================================================================
   9. APPLICATION BOOTSTRAP
   ========================================================================== */

async function bootstrap() {
  initializeEventListeners();
  uiRenderer.renderFavorites();
  uiRenderer.renderSearchHistory();

  if (!state.apiKey) {
    document.getElementById("api-modal").classList.remove("hidden");
    state.isDemoMode = true;
    await handleCitySearch("Paris");
    toastManager.show("Welcome to SkyFlow! API Key required for real-time mode.", "warning", 6000);
  } else {
    await handleCitySearch(state.currentCity);
  }
  
  setupAutoRefresh();
}

window.addEventListener("DOMContentLoaded", bootstrap);