(() => {
  'use strict';

  // ===== Sabitler =====
  const SPEED_MIN_KMH = 2; // 2 km/s altı GPS sapmasını 0 olarak göster
  const GAUGE_MAX_KMH = 200; // Kadran yayı 0–200 km/s ölçeği
  const PERF_STOP_KMH = 1; // 0–100 ölçer için durma eşiği (<= 1 km/s)
  const PERF_START_KMH = 2; // 0–100 ölçer başlama eşiği (> 2 km/s)
  const PERF_TARGET_KMH = 100; // Hedef hız (100 km/s)
  const PERF_BEST_STORAGE_KEY = 'telemetrix_best_0_100_sec';
  const THEME_STORAGE_KEY = 'telemetrix_theme';
  const THEMES = [
    { id: 'blue', name: 'Buz Mavisi' },
    { id: 'amber', name: 'Kehribar' },
    { id: 'red', name: 'Spor Kırmızı' },
    { id: 'green', name: 'Yeşil' }
  ];
  const COMPASS_DIRECTIONS = ['K', 'KD', 'D', 'GD', 'G', 'GB', 'B', 'KB'];
  const TRIP_MAX_ACCURACY_M = 50; // Yol bilgisayarı mesafe kaydı için en fazla 50 m GPS doğruluğu
  const TRIP_MAX_SEGMENT_SPEED_MS = 120; // Aşırı GPS sıçramalarını filtrele (~432 km/s)
  const GEOCODE_INTERVAL_MS = 30000; // 30 saniyede bir güncelleme
  const GEOCODE_DISTANCE_M = 500; // 500 metre hareket edildiğinde güncelleme
  const WEATHER_INTERVAL_MS = 10 * 60 * 1000; // 10 dakikada bir güncelleme
  const WEATHER_DISTANCE_M = 5000; // 5 km hareket edildiğinde güncelleme
  const API_TIMEOUT_MS = 8000;

  // ===== DOM Referansları =====
  const appEl = document.getElementById('app');
  const clockDisplayEl = document.getElementById('clock-display');
  const btnTheme = document.getElementById('btn-theme');
  const compassPillEl = document.getElementById('compass-pill');
  const compassArrowEl = document.getElementById('compass-arrow');
  const compassDirEl = document.getElementById('compass-dir');
  const speedGaugeProgressEl = document.getElementById('speed-gauge-progress');
  const speedValueEl = document.getElementById('speed-value');
  const altitudeValueEl = document.getElementById('altitude-value');
  const weatherCardEl = document.getElementById('weather-card');
  const weatherSvgEl = document.getElementById('weather-svg');
  const weatherTempEl = document.getElementById('weather-temp');
  const tripDistanceEl = document.getElementById('trip-distance');
  const tripMaxSpeedEl = document.getElementById('trip-max-speed');
  const tripAvgSpeedEl = document.getElementById('trip-avg-speed');
  const tripDurationEl = document.getElementById('trip-duration');
  const gpsDotEl = document.getElementById('gps-dot');
  const gpsAccuracyEl = document.getElementById('gps-accuracy');
  const locationTextEl = document.getElementById('location-text');
  const offlineBadgeEl = document.getElementById('offline-badge');
  const statusBannerEl = document.getElementById('status-banner');
  const statusBannerTextEl = document.getElementById('status-banner-text');
  const btnRetryGps = document.getElementById('btn-retry-gps');
  const btnWakeLock = document.getElementById('btn-wakelock');
  const btnFullscreen = document.getElementById('btn-fullscreen');
  const btnHud = document.getElementById('btn-hud');
  const btnPerf = document.getElementById('btn-perf');
  const btnResetTrip = document.getElementById('btn-reset-trip');
  const perfCardEl = document.getElementById('perf-card');
  const perfStatusEl = document.getElementById('perf-status');
  const perfTimerEl = document.getElementById('perf-timer');
  const perfBestEl = document.getElementById('perf-best');
  const btnPerfReset = document.getElementById('btn-perf-reset');

  // ===== Uygulama Durumu =====
  let watchId = null;
  let lastCoords = null;
  let lastGeocodeCoords = null;
  let lastGeocodeTime = 0;
  let lastKnownLocation = '';
  let isGeocoding = false;

  let lastWeatherCoords = null;
  let lastWeatherTime = 0;
  let lastKnownWeather = null;
  let isFetchingWeather = false;

  // Yol bilgisayarı (Trip) ve pusula durumu
  let tripDistanceMeters = 0;
  let tripMaxSpeedKmh = 0;
  let tripStartTime = null;
  let lastTripPoint = null;
  let lastValidHeading = null;
  let compassRotationDeg = null;
  let lastRawSpeedKmh = 0;
  let gaugeArcLength = 519.41;

  // 0–100 km/s Performans Ölçer durumu
  let perfOpen = false;
  let perfState = 'armed'; // 'waiting_stop' | 'armed' | 'running' | 'finished'
  let perfStartMs = 0;
  let perfFinalSec = null;
  let perfBestSec = null;
  let perfRafId = null;

  let wakeLockSentinel = null;
  let wakeLockWanted = true;
  let hudEnabled = false;

  const wakeLockSupported =
    typeof navigator !== 'undefined' &&
    'wakeLock' in navigator &&
    navigator.wakeLock &&
    typeof navigator.wakeLock.request === 'function';

  // ===== Yardımcı Fonksiyonlar =====
  function computeSpeedKmh(rawSpeedMs) {
    if (
      rawSpeedMs === null ||
      rawSpeedMs === undefined ||
      typeof rawSpeedMs !== 'number' ||
      !Number.isFinite(rawSpeedMs) ||
      rawSpeedMs < 0
    ) {
      return 0;
    }

    const kmh = rawSpeedMs * 3.6;
    if (kmh < SPEED_MIN_KMH) {
      return 0;
    }

    return Math.round(kmh);
  }

  function formatAltitude(rawAltitude) {
    if (
      rawAltitude === null ||
      rawAltitude === undefined ||
      typeof rawAltitude !== 'number' ||
      !Number.isFinite(rawAltitude)
    ) {
      return '-- m';
    }

    return `${Math.round(rawAltitude)} m`;
  }

  function haversineMeters(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) *
        Math.cos(toRad(lat2)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function cleanPlaceName(value) {
    if (!value || typeof value !== 'string') return '';
    return value
      .trim()
      .replace(/\s+(İli|İlçesi|Province|District)$/i, '')
      .trim();
  }

  function formatDistrictProvince(district, province) {
    const cleanDistrict = cleanPlaceName(district);
    const cleanProvince = cleanPlaceName(province);

    if (cleanDistrict && cleanProvince) {
      if (
        cleanDistrict.toLocaleLowerCase('tr-TR') ===
        cleanProvince.toLocaleLowerCase('tr-TR')
      ) {
        return cleanProvince;
      }
      return `${cleanDistrict} / ${cleanProvince}`;
    }

    return cleanProvince || cleanDistrict || '';
  }

  async function fetchJsonWithTimeout(url, timeoutMs = API_TIMEOUT_MS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: 'application/json' }
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      return await response.json();
    } finally {
      clearTimeout(timer);
    }
  }

  // ===== Çevrimdışı Durum Yönetimi =====
  function updateOnlineIndicator(isOffline) {
    offlineBadgeEl.hidden = !isOffline;
    if (isOffline && !lastKnownLocation) {
      locationTextEl.textContent = 'Çevrimdışı';
    }
  }

  // ===== Ters Coğrafi Kodlama (BigDataCloud + Nominatim Yedeği) =====
  async function reverseGeocodeBigDataCloud(lat, lon) {
    const url =
      `https://api.bigdatacloud.net/data/reverse-geocode-client` +
      `?latitude=${encodeURIComponent(lat)}` +
      `&longitude=${encodeURIComponent(lon)}` +
      `&localityLanguage=tr`;

    const data = await fetchJsonWithTimeout(url);
    const admins = Array.isArray(data?.localityInfo?.administrative)
      ? data.localityInfo.administrative
      : [];

    const level4 = admins.find((a) => a && a.adminLevel === 4)?.name;
    const level6 = admins.find((a) => a && a.adminLevel === 6)?.name;

    const province = level4 || data.principalSubdivision || data.city || '';
    const district =
      level6 ||
      (data.locality && data.locality !== province ? data.locality : '') ||
      (data.city && data.city !== province ? data.city : '');

    return formatDistrictProvince(district, province);
  }

  async function reverseGeocodeNominatim(lat, lon) {
    const url =
      `https://nominatim.openstreetmap.org/reverse` +
      `?format=jsonv2` +
      `&lat=${encodeURIComponent(lat)}` +
      `&lon=${encodeURIComponent(lon)}` +
      `&accept-language=tr` +
      `&zoom=14`;

    const data = await fetchJsonWithTimeout(url);
    const addr = data?.address || {};

    const province = addr.province || addr.state || addr.city || '';
    const district =
      addr.town ||
      addr.county ||
      addr.city_district ||
      addr.district ||
      addr.municipality ||
      addr.suburb ||
      '';

    return formatDistrictProvince(district, province);
  }

  async function maybeUpdateLocationName(lat, lon, force = false) {
    if (isGeocoding) return;

    if (!navigator.onLine) {
      updateOnlineIndicator(true);
      return;
    }

    const now = Date.now();
    const timeElapsed = now - lastGeocodeTime;
    const movedMeters = lastGeocodeCoords
      ? haversineMeters(lastGeocodeCoords.lat, lastGeocodeCoords.lon, lat, lon)
      : Infinity;

    const shouldUpdate =
      force ||
      !lastGeocodeTime ||
      timeElapsed >= GEOCODE_INTERVAL_MS ||
      movedMeters >= GEOCODE_DISTANCE_M;

    if (!shouldUpdate) return;

    isGeocoding = true;
    lastGeocodeTime = now;

    try {
      let label = '';

      try {
        label = await reverseGeocodeBigDataCloud(lat, lon);
      } catch (_) {
        // BigDataCloud erişilemezse Nominatim yedeğine geç
      }

      if (!label) {
        try {
          label = await reverseGeocodeNominatim(lat, lon);
        } catch (_) {
          // Her iki servis de başarısızsa mevcut konumu koru
        }
      }

      if (label) {
        lastKnownLocation = label;
        lastGeocodeCoords = { lat, lon };
        locationTextEl.textContent = label;
        updateOnlineIndicator(false);
      } else if (!navigator.onLine) {
        updateOnlineIndicator(true);
      }
    } finally {
      isGeocoding = false;
    }
  }

  // ===== Hava Durumu (Open-Meteo API & Dinamik Outline SVG) =====
  const WEATHER_SVG_PATHS = {
    clear:
      '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2.5 12h2M19.5 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    partlyCloudy:
      '<path d="M11 4.5V3M16.2 6.3l1-1M5.8 6.3l-1-1M14.5 10a3.5 3.5 0 0 0-6.6-1.2"/><path d="M7 19h10a3.8 3.8 0 0 0 .8-7.5A5.2 5.2 0 0 0 7.4 10.2 3.4 3.4 0 0 0 7 19z"/>',
    cloudy:
      '<path d="M6.5 19h11a4.5 4.5 0 0 0 .9-8.9A6 6 0 0 0 6.7 8.4 4 4 0 0 0 6.5 19z"/>',
    fog:
      '<path d="M5 8.5h14M3 12.5h18M6 16.5h12"/>',
    rain:
      '<path d="M6.5 15h11a4 4 0 0 0 .8-7.9A5.5 5.5 0 0 0 7.2 5.9 3.5 3.5 0 0 0 6.5 15zM8.5 18l-1 3M12.5 18l-1 3M16.5 18l-1 3"/>',
    snow:
      '<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5"/>',
    storm:
      '<path d="M6.5 15h11a4 4 0 0 0 .8-7.9A5.5 5.5 0 0 0 7.2 5.9 3.5 3.5 0 0 0 6.5 15zM13 15l-2.5 4h3L11 22"/>'
  };

  function mapWeatherCode(code) {
    if (code === 0) return { key: 'clear', label: 'Açık' };
    if (code === 1 || code === 2) return { key: 'partlyCloudy', label: 'Parçalı bulutlu' };
    if (code === 3) return { key: 'cloudy', label: 'Bulutlu' };
    if (code === 45 || code === 48) return { key: 'fog', label: 'Sisli' };
    if (
      (code >= 51 && code <= 57) ||
      (code >= 61 && code <= 67) ||
      (code >= 80 && code <= 82)
    ) {
      return { key: 'rain', label: 'Yağmurlu' };
    }
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
      return { key: 'snow', label: 'Karlı' };
    }
    if (code === 95 || code === 96 || code === 99) {
      return { key: 'storm', label: 'Fırtınalı' };
    }
    return { key: 'cloudy', label: 'Hava durumu' };
  }

  function renderWeather(weather) {
    if (!weather) {
      weatherSvgEl.innerHTML = WEATHER_SVG_PATHS.cloudy;
      weatherTempEl.textContent = '--°C';
      weatherCardEl.removeAttribute('title');
      return;
    }

    const { key, label } = mapWeatherCode(weather.code);
    weatherSvgEl.innerHTML = WEATHER_SVG_PATHS[key] || WEATHER_SVG_PATHS.cloudy;
    weatherTempEl.textContent = `${Math.round(weather.temp)}°C`;
    weatherCardEl.title = `${label}, ${Math.round(weather.temp)}°C`;
  }

  async function maybeUpdateWeather(lat, lon, force = false) {
    if (isFetchingWeather) return;

    if (!navigator.onLine) {
      if (!lastKnownWeather) {
        renderWeather(null);
      }
      return;
    }

    const now = Date.now();
    const timeElapsed = now - lastWeatherTime;
    const movedMeters = lastWeatherCoords
      ? haversineMeters(lastWeatherCoords.lat, lastWeatherCoords.lon, lat, lon)
      : Infinity;

    const shouldUpdate =
      force ||
      !lastWeatherTime ||
      (!lastWeatherCoords && timeElapsed >= 30000) ||
      timeElapsed >= WEATHER_INTERVAL_MS ||
      movedMeters >= WEATHER_DISTANCE_M;

    if (!shouldUpdate) return;

    isFetchingWeather = true;
    lastWeatherTime = now;

    try {
      const url =
        `https://api.open-meteo.com/v1/forecast` +
        `?latitude=${encodeURIComponent(lat)}` +
        `&longitude=${encodeURIComponent(lon)}` +
        `&current=temperature_2m,weather_code`;

      const data = await fetchJsonWithTimeout(url);
      const current = data?.current;

      if (
        current &&
        typeof current.temperature_2m === 'number' &&
        Number.isFinite(current.temperature_2m)
      ) {
        lastKnownWeather = {
          temp: current.temperature_2m,
          code: current.weather_code
        };
        lastWeatherCoords = { lat, lon };
        renderWeather(lastKnownWeather);
      }
    } catch (_) {
      // Hata veya internet kesintisinde son bilinen hava durumunu koru
      if (!lastKnownWeather) {
        renderWeather(null);
      }
    } finally {
      isFetchingWeather = false;
    }
  }

  // ===== Kokpit Renk Temaları =====
  let currentThemeIndex = 0;

  function applyTheme(themeId, persist = true) {
    const idx = THEMES.findIndex((t) => t.id === themeId);
    const resolvedIndex = idx >= 0 ? idx : 0;
    const theme = THEMES[resolvedIndex];
    currentThemeIndex = resolvedIndex;

    document.documentElement.dataset.theme = theme.id;
    if (btnTheme) {
      btnTheme.title = `Tema: ${theme.name}`;
      btnTheme.setAttribute('aria-label', `Tema: ${theme.name}, değiştirmek için dokunun`);
    }

    if (persist) {
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, theme.id);
      } catch (_) {
        // Depolama kısıtlıysa sessizce geç
      }
    }
  }

  function setupThemeSwitcher() {
    let savedTheme = 'blue';
    try {
      const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (stored) savedTheme = stored;
    } catch (_) {
      // Varsayılan temayı kullan
    }

    applyTheme(savedTheme, false);

    if (btnTheme) {
      btnTheme.addEventListener('click', () => {
        const nextTheme = THEMES[(currentThemeIndex + 1) % THEMES.length];
        applyTheme(nextTheme.id, true);
      });
    }
  }

  // ===== Dijital Kadran Yayı (SVG Arc Gauge) =====
  function initSpeedGauge() {
    if (!speedGaugeProgressEl) return;
    try {
      const len = speedGaugeProgressEl.getTotalLength();
      if (Number.isFinite(len) && len > 0) {
        gaugeArcLength = len;
      }
    } catch (_) {
      // Varsayılan uzunluğu kullan
    }
    speedGaugeProgressEl.style.strokeDasharray = `${gaugeArcLength}`;
    speedGaugeProgressEl.style.strokeDashoffset = `${gaugeArcLength}`;
    updateSpeedGauge(0);
  }

  function updateSpeedGauge(speedKmh) {
    if (!speedGaugeProgressEl) return;

    const clamped = Math.min(GAUGE_MAX_KMH, Math.max(0, speedKmh));
    const ratio = clamped / GAUGE_MAX_KMH;
    const offset = gaugeArcLength * (1 - ratio);

    speedGaugeProgressEl.dataset.active = clamped > 0 ? 'true' : 'false';
    speedGaugeProgressEl.style.strokeDashoffset = `${offset.toFixed(2)}`;
  }

  // ===== 0–100 km/s Performans Ölçer =====
  function loadBestPerfTime() {
    try {
      const saved = window.localStorage.getItem(PERF_BEST_STORAGE_KEY);
      if (!saved) return null;
      const parsed = Number.parseFloat(saved);
      return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function saveBestPerfTime(seconds) {
    try {
      window.localStorage.setItem(PERF_BEST_STORAGE_KEY, seconds.toFixed(2));
    } catch (_) {
      // Depolama kısıtlıysa sessizce geç
    }
  }

  function renderPerfBest() {
    if (perfBestSec !== null) {
      perfBestEl.textContent = `En İyi: ${perfBestSec.toFixed(2)} sn`;
    } else {
      perfBestEl.textContent = 'En İyi: --';
    }
  }

  function stopPerfAnimation() {
    if (perfRafId !== null) {
      cancelAnimationFrame(perfRafId);
      perfRafId = null;
    }
  }

  function tickPerfTimer() {
    if (!perfOpen || perfState !== 'running') {
      perfRafId = null;
      return;
    }
    const elapsedSec = Math.max(0, (performance.now() - perfStartMs) / 1000);
    perfTimerEl.textContent = `${elapsedSec.toFixed(2)} sn`;
    perfRafId = requestAnimationFrame(tickPerfTimer);
  }

  function setPerfState(nextState, customStatusText = null) {
    perfState = nextState;
    perfCardEl.dataset.state = nextState;

    if (nextState === 'waiting_stop') {
      stopPerfAnimation();
      perfFinalSec = null;
      perfStatusEl.textContent = customStatusText || 'Başlamak için durun';
      perfTimerEl.textContent = '0.00 sn';
    } else if (nextState === 'armed') {
      stopPerfAnimation();
      perfFinalSec = null;
      perfStatusEl.textContent = customStatusText || 'Kalkışa Hazır';
      perfTimerEl.textContent = '0.00 sn';
    } else if (nextState === 'running') {
      perfStartMs = performance.now();
      perfFinalSec = null;
      perfStatusEl.textContent = customStatusText || 'Ölçülüyor...';
      stopPerfAnimation();
      perfRafId = requestAnimationFrame(tickPerfTimer);
    } else if (nextState === 'finished') {
      stopPerfAnimation();
      const finalSec = perfFinalSec !== null ? perfFinalSec : 0;
      perfStatusEl.textContent = customStatusText || 'Tamamlandı';
      perfTimerEl.textContent = `${finalSec.toFixed(2)} sn`;
    }
  }

  function resetPerfMeter() {
    if (lastRawSpeedKmh <= PERF_STOP_KMH) {
      setPerfState('armed');
    } else {
      setPerfState('waiting_stop');
    }
  }

  function updatePerfFromSpeed(rawSpeedKmh, displaySpeedKmh) {
    if (!perfOpen) return;

    if (perfState === 'waiting_stop') {
      if (rawSpeedKmh <= PERF_STOP_KMH) {
        setPerfState('armed');
      }
      return;
    }

    if (perfState === 'armed') {
      if (rawSpeedKmh > PERF_START_KMH) {
        setPerfState('running');
      }
      return;
    }

    if (perfState === 'running') {
      if (displaySpeedKmh >= PERF_TARGET_KMH || rawSpeedKmh >= PERF_TARGET_KMH) {
        perfFinalSec = Math.max(0.01, (performance.now() - perfStartMs) / 1000);
        const isNewBest = perfBestSec === null || perfFinalSec < perfBestSec;
        if (isNewBest) {
          perfBestSec = perfFinalSec;
          saveBestPerfTime(perfBestSec);
          renderPerfBest();
        }
        setPerfState('finished', isNewBest ? 'Yeni Rekor!' : 'Tamamlandı');
      } else if (rawSpeedKmh <= PERF_STOP_KMH) {
        // 100 km/s'e ulaşmadan araç tekrar durursa sıfırlayıp yeniden hazırlan
        setPerfState('armed');
      }
    }
  }

  function setupPerfMode() {
    perfBestSec = loadBestPerfTime();
    renderPerfBest();

    btnPerf.addEventListener('click', () => {
      perfOpen = !perfOpen;
      appEl.classList.toggle('perf-open', perfOpen);
      perfCardEl.hidden = !perfOpen;
      btnPerf.setAttribute('aria-pressed', String(perfOpen));

      if (perfOpen) {
        resetPerfMeter();
      } else {
        stopPerfAnimation();
      }
    });

    btnPerfReset.addEventListener('click', () => {
      resetPerfMeter();
    });
  }

  // ===== Pusula / Yön Göstergesi =====
  function headingToDirection(degrees) {
    const normalized = ((degrees % 360) + 360) % 360;
    const index = Math.round(normalized / 45) % 8;
    return COMPASS_DIRECTIONS[index];
  }

  function updateCompass(rawHeading, rawSpeedMs) {
    const rawSpeedKmh =
      typeof rawSpeedMs === 'number' && Number.isFinite(rawSpeedMs) && rawSpeedMs >= 0
        ? rawSpeedMs * 3.6
        : 0;
    const hasValidHeading =
      typeof rawHeading === 'number' &&
      Number.isFinite(rawHeading) &&
      rawHeading >= 0;

    // Araç dururken (< 2 km/s) veya heading geçersizken son bilinen yönü koru
    if (rawSpeedKmh >= SPEED_MIN_KMH && hasValidHeading) {
      const normalized = ((rawHeading % 360) + 360) % 360;
      lastValidHeading = normalized;

      if (compassRotationDeg === null) {
        compassRotationDeg = normalized;
      } else {
        const currentMod = ((compassRotationDeg % 360) + 360) % 360;
        let delta = normalized - currentMod;
        if (delta > 180) delta -= 360;
        if (delta < -180) delta += 360;
        compassRotationDeg += delta;
      }

      const dir = headingToDirection(normalized);
      compassPillEl.dataset.active = 'true';
      compassDirEl.textContent = dir;
      compassArrowEl.style.transform = `rotate(${compassRotationDeg.toFixed(1)}deg)`;
      compassPillEl.title = `Gidiş yönü: ${dir} (${Math.round(normalized)}°)`;
    } else if (lastValidHeading === null) {
      compassPillEl.dataset.active = 'false';
      compassDirEl.textContent = '--';
    }
  }

  // ===== Dijital Saat & Yol Bilgisayarı (Trip) =====
  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function updateClock() {
    const now = new Date();
    const formatted = `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
    if (clockDisplayEl.textContent !== formatted) {
      clockDisplayEl.textContent = formatted;
      clockDisplayEl.setAttribute('datetime', formatted);
    }
  }

  function formatTripDuration(elapsedSeconds) {
    const totalSec = Math.max(0, Math.floor(elapsedSeconds));
    if (totalSec < 3600) {
      const mins = Math.floor(totalSec / 60);
      const secs = totalSec % 60;
      return `${pad2(mins)}:${pad2(secs)}`;
    }
    const hours = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    return `${pad2(hours)}:${pad2(mins)}`;
  }

  function renderTripMetrics() {
    const distanceKm = tripDistanceMeters / 1000;
    tripDistanceEl.textContent = distanceKm.toFixed(1);
    tripMaxSpeedEl.textContent = String(tripMaxSpeedKmh);

    if (tripStartTime === null) {
      tripAvgSpeedEl.textContent = '0';
      tripDurationEl.textContent = '00:00';
      return;
    }

    const elapsedSec = Math.max(0, (Date.now() - tripStartTime) / 1000);
    tripDurationEl.textContent = formatTripDuration(elapsedSec);

    if (elapsedSec >= 1 && tripDistanceMeters > 0) {
      const avgKmh = Math.round((tripDistanceMeters / 1000) / (elapsedSec / 3600));
      tripAvgSpeedEl.textContent = String(avgKmh);
    } else {
      tripAvgSpeedEl.textContent = '0';
    }
  }

  function updateTripFromPosition(lat, lon, rawSpeedMs, speedKmh, accuracy) {
    const rawSpeedKmh =
      typeof rawSpeedMs === 'number' && Number.isFinite(rawSpeedMs) && rawSpeedMs >= 0
        ? rawSpeedMs * 3.6
        : 0;
    const hasGoodAccuracy =
      typeof accuracy === 'number' &&
      Number.isFinite(accuracy) &&
      accuracy < TRIP_MAX_ACCURACY_M;
    const isMoving = rawSpeedKmh > SPEED_MIN_KMH;
    const now = Date.now();

    if (hasGoodAccuracy && isMoving) {
      if (tripStartTime === null) {
        tripStartTime = now;
      }

      if (speedKmh > tripMaxSpeedKmh) {
        tripMaxSpeedKmh = speedKmh;
      }

      if (lastTripPoint) {
        const segmentMeters = haversineMeters(
          lastTripPoint.lat,
          lastTripPoint.lon,
          lat,
          lon
        );
        const dtSec = Math.max(0.1, (now - lastTripPoint.time) / 1000);
        const impliedSpeedMs = segmentMeters / dtSec;

        if (segmentMeters > 0 && impliedSpeedMs <= TRIP_MAX_SEGMENT_SPEED_MS) {
          tripDistanceMeters += segmentMeters;
        }
      }

      lastTripPoint = { lat, lon, time: now };
    } else {
      // Dururken veya GPS doğruluğu zayıfken sahte mesafe birikmesini engelle
      lastTripPoint = null;
    }

    renderTripMetrics();
  }

  function resetTrip() {
    tripDistanceMeters = 0;
    tripMaxSpeedKmh = 0;
    tripStartTime = null;
    lastTripPoint = null;
    renderTripMetrics();

    // Kısa dokunsal/görsel geri bildirim
    btnResetTrip.classList.add('flash-active');
    setTimeout(() => {
      btnResetTrip.classList.remove('flash-active');
    }, 350);
  }

  function startClockAndTripTicker() {
    updateClock();
    renderTripMetrics();

    setInterval(() => {
      updateClock();
      if (tripStartTime !== null) {
        renderTripMetrics();
      }
    }, 1000);

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        updateClock();
        renderTripMetrics();
      }
    });
  }

  // ===== GPS Takibi =====
  function showStatusBanner(message) {
    statusBannerTextEl.textContent = message;
    statusBannerEl.hidden = false;
  }

  function hideStatusBanner() {
    statusBannerEl.hidden = true;
  }

  function setGpsIndicator(state, text) {
    gpsDotEl.dataset.state = state;
    gpsAccuracyEl.textContent = text;
  }

  function handlePositionSuccess(position) {
    hideStatusBanner();

    const { latitude, longitude, speed, heading, altitude, accuracy } = position.coords;
    lastCoords = { lat: latitude, lon: longitude };

    // Hız
    lastRawSpeedKmh =
      typeof speed === 'number' && Number.isFinite(speed) && speed >= 0
        ? speed * 3.6
        : 0;
    const speedKmh = computeSpeedKmh(speed);
    speedValueEl.textContent = String(speedKmh);
    updateSpeedGauge(speedKmh);

    // 0–100 Performans Ölçer güncelleme
    updatePerfFromSpeed(lastRawSpeedKmh, speedKmh);

    // Pusula / Yön güncelleme
    updateCompass(heading, speed);

    // Yol bilgisayarı (Trip) güncelleme
    updateTripFromPosition(latitude, longitude, speed, speedKmh, accuracy);

    // Rakım
    altitudeValueEl.textContent = formatAltitude(altitude);

    // GPS Doğruluğu
    if (typeof accuracy === 'number' && Number.isFinite(accuracy)) {
      const roundedAcc = Math.round(accuracy);
      let signalState = 'good';
      if (roundedAcc > 50) {
        signalState = 'weak';
      } else if (roundedAcc > 20) {
        signalState = 'medium';
      }
      setGpsIndicator(signalState, `±${roundedAcc} m`);
    } else {
      setGpsIndicator('medium', 'GPS aktif');
    }

    // İl / İlçe güncelleme (30 sn veya 500 m kuralı)
    maybeUpdateLocationName(latitude, longitude);

    // Hava durumu güncelleme (10 dk veya 5 km kuralı)
    maybeUpdateWeather(latitude, longitude);
  }

  function handlePositionError(error) {
    if (!error) return;

    switch (error.code) {
      case error.PERMISSION_DENIED:
        setGpsIndicator('error', 'İzin yok');
        showStatusBanner(
          'Konum izni reddedildi. Hız ve rakım için tarayıcı ayarlarından konum izni verin.'
        );
        break;
      case error.POSITION_UNAVAILABLE:
        setGpsIndicator('weak', 'Sinyal yok');
        showStatusBanner(
          'GPS sinyali alınamıyor. Açık gökyüzü altında olduğunuzdan ve konum servisinin açık olduğundan emin olun.'
        );
        break;
      case error.TIMEOUT:
        setGpsIndicator('searching', 'GPS aranıyor');
        break;
      default:
        setGpsIndicator('error', 'GPS hatası');
        showStatusBanner('Konum bilgisi alınırken bir sorun oluştu.');
        break;
    }
  }

  function startGpsWatch() {
    if (!('geolocation' in navigator)) {
      setGpsIndicator('error', 'Desteklenmiyor');
      showStatusBanner('Bu tarayıcı konum (GPS) servisini desteklemiyor.');
      return;
    }

    if (watchId !== null) {
      navigator.geolocation.clearWatch(watchId);
      watchId = null;
    }

    hideStatusBanner();
    setGpsIndicator('searching', 'GPS aranıyor');

    watchId = navigator.geolocation.watchPosition(
      handlePositionSuccess,
      handlePositionError,
      {
        enableHighAccuracy: true,
        maximumAge: 1000,
        timeout: 15000
      }
    );
  }

  // ===== Screen Wake Lock API =====
  function updateWakeLockButton() {
    if (!wakeLockSupported) {
      btnWakeLock.disabled = true;
      btnWakeLock.setAttribute('aria-pressed', 'false');
      return;
    }

    const isActive = Boolean(wakeLockSentinel && !wakeLockSentinel.released);
    btnWakeLock.setAttribute('aria-pressed', String(isActive || wakeLockWanted));
  }

  async function requestWakeLock() {
    if (!wakeLockSupported || !wakeLockWanted) return;
    if (document.visibilityState !== 'visible') return;
    if (wakeLockSentinel && !wakeLockSentinel.released) return;

    try {
      const sentinel = await navigator.wakeLock.request('screen');
      wakeLockSentinel = sentinel;
      sentinel.addEventListener('release', () => {
        if (wakeLockSentinel === sentinel) {
          wakeLockSentinel = null;
        }
        updateWakeLockButton();
      });
    } catch (_) {
      // Desteklenmeyen ortam veya kullanıcı etkileşimi gerektiren durumda sessizce geç
    } finally {
      updateWakeLockButton();
    }
  }

  async function releaseWakeLock() {
    if (!wakeLockSentinel) {
      updateWakeLockButton();
      return;
    }

    try {
      await wakeLockSentinel.release();
    } catch (_) {
      // Sessizce geç
    } finally {
      wakeLockSentinel = null;
      updateWakeLockButton();
    }
  }

  function setupWakeLock() {
    if (!wakeLockSupported) {
      wakeLockWanted = false;
      updateWakeLockButton();
      return;
    }

    requestWakeLock();

    // Bazı tarayıcılarda ilk otomatik istek reddedilirse ilk dokunuşta tekrar dene
    const retryOnInteraction = () => {
      if (wakeLockWanted && !wakeLockSentinel) {
        requestWakeLock();
      }
    };
    window.addEventListener('pointerdown', retryOnInteraction, {
      passive: true
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && wakeLockWanted) {
        requestWakeLock();
      }
    });

    btnWakeLock.addEventListener('click', () => {
      wakeLockWanted = !wakeLockWanted;
      if (wakeLockWanted) {
        requestWakeLock();
      } else {
        releaseWakeLock();
      }
    });
  }

  // ===== Tam Ekran API (Destekleyen Tarayıcılar İçin) =====
  function getFullscreenElement() {
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }

  function isFullscreenSupported() {
    const docEl = document.documentElement;
    const canRequest = Boolean(
      docEl.requestFullscreen || docEl.webkitRequestFullscreen
    );
    const enabled =
      document.fullscreenEnabled !== false &&
      document.webkitFullscreenEnabled !== false;
    return canRequest && enabled;
  }

  function updateFullscreenButton() {
    const active = Boolean(getFullscreenElement());
    btnFullscreen.setAttribute('aria-pressed', String(active));
  }

  function setupFullscreen() {
    if (!isFullscreenSupported()) {
      btnFullscreen.hidden = true;
      return;
    }

    btnFullscreen.addEventListener('click', async () => {
      try {
        if (getFullscreenElement()) {
          if (document.exitFullscreen) {
            await document.exitFullscreen();
          } else if (document.webkitExitFullscreen) {
            document.webkitExitFullscreen();
          }
        } else {
          const docEl = document.documentElement;
          if (docEl.requestFullscreen) {
            await docEl.requestFullscreen({ navigationUI: 'hide' });
          } else if (docEl.webkitRequestFullscreen) {
            docEl.webkitRequestFullscreen();
          }
        }
      } catch (_) {
        // Desteklenmeyen veya engellenen durumda sessizce geç
      }
    });

    document.addEventListener('fullscreenchange', updateFullscreenButton);
    document.addEventListener('webkitfullscreenchange', updateFullscreenButton);
    updateFullscreenButton();
  }

  // ===== HUD (Ayna) Modu =====
  function setupHudMode() {
    btnHud.addEventListener('click', () => {
      hudEnabled = !hudEnabled;
      appEl.classList.toggle('hud-mode', hudEnabled);
      btnHud.setAttribute('aria-pressed', String(hudEnabled));
    });
  }

  // ===== Service Worker Kaydı =====
  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (window.location.protocol !== 'https:' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
      return;
    }

    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        // Kayıt başarısız olursa uygulamayı etkilemeden devam et
      });
    });
  }

  // ===== Başlatma =====
  function init() {
    updateOnlineIndicator(!navigator.onLine);

    window.addEventListener('offline', () => {
      updateOnlineIndicator(true);
    });

    window.addEventListener('online', () => {
      updateOnlineIndicator(false);
      if (lastCoords) {
        maybeUpdateLocationName(lastCoords.lat, lastCoords.lon, true);
        maybeUpdateWeather(lastCoords.lat, lastCoords.lon, !lastKnownWeather);
      }
    });

    btnRetryGps.addEventListener('click', startGpsWatch);
    btnResetTrip.addEventListener('click', resetTrip);

    setupThemeSwitcher();
    initSpeedGauge();
    startClockAndTripTicker();
    setupWakeLock();
    setupFullscreen();
    setupHudMode();
    setupPerfMode();
    registerServiceWorker();
    startGpsWatch();
  }

  init();
})();
