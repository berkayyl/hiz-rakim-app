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
  const TRIPS_STORAGE_KEY = 'telemetrix_saved_trips';
  const SESSION_MIN_POINT_DIST_M = 8; // Oturum GPS izi için en az 8 m hareket
  const SESSION_CLIMB_HYSTERESIS_M = 3; // Oturum toplam tırmanış gürültü eşiği
  const SAVED_TRIP_MAX_POINTS = 1800; // localStorage güvenliği için nokta limiti
  const THEMES = [
    { id: 'blue', name: 'Buz Mavisi' },
    { id: 'amber', name: 'Kehribar' },
    { id: 'red', name: 'Spor Kırmızı' },
    { id: 'green', name: 'Yeşil' }
  ];
  const COMPASS_DIRECTIONS = ['K', 'KD', 'D', 'GD', 'G', 'GB', 'B', 'KB'];
  const TRIP_MAX_ACCURACY_M = 50; // Yol bilgisayarı hız/süre kaydı için en fazla 50 m GPS doğruluğu
  const ELEV_MIN_MOVE_KMH = 3; // Yükselti profili için minimum hareket hızı
  const ELEV_MIN_POINT_DIST_M = 15; // Profil noktaları arası minimum mesafe
  const ELEV_MAX_SEGMENT_SPEED_MS = 120; // Hatalı GPS sıçramasını ele (~432 km/s)
  const ELEV_GRADE_WINDOW_MIN_M = 50; // Eğim hesabı için geri bakış mesafesi (~40-80 m)
  const ELEV_GRADE_WINDOW_MAX_M = 250; // Çok eski noktalarla eğim hesaplamayı önle
  const ELEV_GRADE_CLAMP = 25; // Aşırı GPS sıçramalarını ±25% ile sınırla
  const ELEV_MAX_RENDER_POINTS = 140; // Uzun yolculuklarda pürüzsüz çizim için nokta limiti
  const GEOCODE_INTERVAL_MS = 30000; // 30 saniyede bir güncelleme
  const GEOCODE_DISTANCE_M = 500; // 500 metre hareket edildiğinde güncelleme
  const WEATHER_INTERVAL_MS = 10 * 60 * 1000; // 10 dakikada bir güncelleme
  const WEATHER_DISTANCE_M = 5000; // 5 km hareket edildiğinde güncelleme
  const ICE_LAPSE_RATE_PER_100M = 0.65; // Her +100 m tırmanışta 0.65°C düşüş
  const ICE_CAUTION_MAX_C = 3.5; // <= 3.5°C dikkat seviyesi
  const ICE_CRITICAL_MAX_C = 0.5; // <= 0.5°C kritik don tehlikesi
  const ICE_PASS_CLIMB_M = 150; // 150 m üzeri tırmanışta geçit uyarısı
  const API_TIMEOUT_MS = 8000;

  // ===== DOM Referansları =====
  const appEl = document.getElementById('app');
  const clockDisplayEl = document.getElementById('clock-display');
  const btnTrips = document.getElementById('trips-btn');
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
  const tripMaxSpeedEl = document.getElementById('trip-max-speed');
  const tripMaxAltitudeEl = document.getElementById('trip-max-altitude');
  const tripMinAltitudeEl = document.getElementById('trip-min-altitude');
  const tripDurationEl = document.getElementById('trip-duration');
  const gpsDotEl = document.getElementById('gps-dot');
  const gpsAccuracyEl = document.getElementById('gps-accuracy');
  const locationTextEl = document.getElementById('location-text');
  const offlineBadgeEl = document.getElementById('offline-badge');
  const iceWarningBadgeEl = document.getElementById('ice-warning-badge');
  const iceWarningTextEl = document.getElementById('ice-warning-text');
  const iceWarningTempEl = document.getElementById('ice-warning-temp');
  const statusBannerEl = document.getElementById('status-banner');
  const statusBannerTextEl = document.getElementById('status-banner-text');
  const btnRetryGps = document.getElementById('btn-retry-gps');
  const btnWakeLock = document.getElementById('btn-wakelock');
  const btnFullscreen = document.getElementById('btn-fullscreen');
  const btnPerf = document.getElementById('btn-perf');
  const btnResetTrip = document.getElementById('btn-reset-trip');
  const perfCardEl = document.getElementById('perf-card');
  const perfStatusEl = document.getElementById('perf-status');
  const perfTimerEl = document.getElementById('perf-timer');
  const perfBestEl = document.getElementById('perf-best');
  const btnPerfReset = document.getElementById('btn-perf-reset');
  const elevCardEl = document.getElementById('elevation-profile-card');
  const elevNetDiffEl = document.getElementById('elev-net-diff');
  const elevGradeEl = document.getElementById('elev-grade');
  const elevMiniWrapEl = document.getElementById('elev-mini-wrap');
  const elevMiniSvgEl = document.getElementById('elev-mini-svg');
  const elevModalEl = document.getElementById('elevation-modal');
  const elevModalGradeEl = document.getElementById('elev-modal-grade');
  const btnCloseElevModal = document.getElementById('btn-close-elev-modal');
  const elevModalWrapEl = document.getElementById('elev-modal-wrap');
  const elevModalSvgEl = document.getElementById('elev-modal-svg');
  const elevStatStartEl = document.getElementById('elev-stat-start');
  const elevStatCurrentEl = document.getElementById('elev-stat-current');
  const elevStatMaxEl = document.getElementById('elev-stat-max');
  const elevStatMinEl = document.getElementById('elev-stat-min');
  const elevStatNetEl = document.getElementById('elev-stat-net');
  const elevFsPageEl = document.getElementById('elevation-fullscreen-page');
  const btnElevFsBack = document.getElementById('btn-elev-fs-back');
  const efsBackLabelEl = document.getElementById('efs-back-label');
  const efsTitleEl = document.getElementById('efs-title');
  const efsNetDiffEl = document.getElementById('efs-net-diff');
  const efsScrubBarEl = document.getElementById('efs-scrub-bar');
  const efsScrubTimeEl = document.getElementById('efs-scrub-time');
  const efsScrubAltEl = document.getElementById('efs-scrub-alt');
  const efsScrubDiffEl = document.getElementById('efs-scrub-diff');
  const efsScrubSpeedEl = document.getElementById('efs-scrub-speed');
  const elevFsWrapEl = document.getElementById('elev-fs-wrap');
  const elevFsSvgEl = document.getElementById('elev-fs-svg');
  const tripsPageEl = document.getElementById('trips-page');
  const btnTripsBack = document.getElementById('btn-trips-back');
  const tripsCountBadgeEl = document.getElementById('trips-count-badge');
  const tripsContentEl = document.getElementById('trips-content');
  const btnOpenSaveTrip = document.getElementById('btn-open-save-trip');
  const tpLiveSummaryEl = document.getElementById('tp-live-summary');
  const tripsFeedbackEl = document.getElementById('trips-feedback');
  const tripDetailCardEl = document.getElementById('trip-detail-card');
  const tripDetailNameEl = document.getElementById('trip-detail-name');
  const tripDetailDateEl = document.getElementById('trip-detail-date');
  const tripDetailDurationEl = document.getElementById('trip-detail-duration');
  const tripDetailDistanceEl = document.getElementById('trip-detail-distance');
  const tripDetailClimbEl = document.getElementById('trip-detail-climb');
  const tripDetailAvgEl = document.getElementById('trip-detail-avg');
  const tripDetailMaxEl = document.getElementById('trip-detail-max');
  const tripRouteWrapEl = document.getElementById('trip-route-wrap');
  const tripRouteSvgEl = document.getElementById('trip-route-svg');
  const tripElevWrapEl = document.getElementById('trip-elev-wrap');
  const tripElevSvgEl = document.getElementById('trip-elev-svg');
  const btnTripGpx = document.getElementById('btn-trip-gpx');
  const btnTripInspect = document.getElementById('btn-trip-inspect');
  const btnTripDelete = document.getElementById('btn-trip-delete');
  const tripsListEl = document.getElementById('trips-list');
  const saveTripModalEl = document.getElementById('save-trip-modal');
  const saveTripModalSubEl = document.getElementById('save-trip-modal-sub');
  const saveTripNameInputEl = document.getElementById('save-trip-name-input');
  const btnCancelSaveTrip = document.getElementById('btn-cancel-save-trip');
  const btnConfirmSaveTrip = document.getElementById('btn-confirm-save-trip');
  const deleteTripModalEl = document.getElementById('delete-trip-modal');
  const deleteTripModalSubEl = document.getElementById('delete-trip-modal-sub');
  const btnCancelDeleteTrip = document.getElementById('btn-cancel-delete-trip');
  const btnConfirmDeleteTrip = document.getElementById('btn-confirm-delete-trip');
  const weatherPageEl = document.getElementById('weather-page');
  const btnWeatherBack = document.getElementById('btn-weather-back');
  const wpLocationEl = document.getElementById('wp-location');
  const btnWeatherRefresh = document.getElementById('btn-weather-refresh');
  const wpUpdatedTimeEl = document.getElementById('wp-updated-time');
  const wpNoticeEl = document.getElementById('wp-notice');
  const wpHeroSvgEl = document.getElementById('wp-hero-svg');
  const wpTempEl = document.getElementById('wp-temp');
  const wpDescEl = document.getElementById('wp-desc');
  const wpFeelsEl = document.getElementById('wp-feels');
  const wpMinMaxEl = document.getElementById('wp-minmax');
  const wpWindEl = document.getElementById('wp-wind');
  const wpHumidityEl = document.getElementById('wp-humidity');
  const wpPrecipEl = document.getElementById('wp-precip');
  const wpSunEl = document.getElementById('wp-sun');
  const wpHourlyStripEl = document.getElementById('wp-hourly-strip');
  const wpDailyListEl = document.getElementById('weather-daily-list');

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
  let weatherBaseAltitude = null;
  let isFetchingWeather = false;
  let weatherPageOpen = false;
  let weatherHistoryPushed = false;

  // Yol bilgisayarı (Trip) ve pusula durumu
  let tripMaxSpeedKmh = 0;
  let tripMaxAltitude = null;
  let tripMinAltitude = null;
  let tripStartTime = null;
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

  // Canlı arazi yükselti profili (tüm yolculuk) durumu
  let elevationPoints = []; // { dist, distanceKm, alt, speed, time }
  let elevationCumDistM = 0;
  let lastElevGpsPoint = null; // { lat, lon, time }
  let smoothedAltitude = null;
  let startAltitude = null;
  let smoothedGradePercent = null;
  let elevModalOpen = false;
  let elevFsOpen = false;
  let elevFsHistoryPushed = false;
  let inspectedTrip = null; // Geçmiş bir yolculuk tam ekran incelenirken dolu olur
  let fsRenderedPoints = [];
  let fsChartMetrics = { width: 320, height: 220, padTop: 22, padBottom: 26 };
  let fsScrubActive = false;

  // Oturum içi GPS iz kaydı ve Yolculuk Günlüğü durumu
  let activeSessionPoints = []; // { lat, lon, alt, speed, time, dist }
  let activeSessionDistanceM = 0;
  let activeSessionStartTime = null;
  let activeSessionMaxSpeedKmh = 0;
  let activeSessionTotalClimbM = 0;
  let activeSessionClimbAnchorAlt = null;
  let lastSessionGpsPoint = null;

  let savedTrips = [];
  let selectedTripId = null;
  let tripsPageOpen = false;
  let tripsHistoryPushed = false;
  let tripsFeedbackTimer = null;

  let wakeLockSentinel = null;
  let wakeLockWanted = true;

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

  function formatAltitude(roundedAltitude) {
    if (roundedAltitude === null) {
      return '-- m';
    }

    return `${roundedAltitude} m`;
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
        if (wpLocationEl) wpLocationEl.textContent = label;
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
    if (code === 1) return { key: 'partlyCloudy', label: 'Az Bulutlu' };
    if (code === 2) return { key: 'partlyCloudy', label: 'Parçalı Bulutlu' };
    if (code === 3) return { key: 'cloudy', label: 'Çok Bulutlu' };
    if (code === 45) return { key: 'fog', label: 'Sisli' };
    if (code === 48) return { key: 'fog', label: 'Kırağılı Sis' };
    if (code === 51 || code === 53 || code === 55) {
      return { key: 'rain', label: 'Çiseleme' };
    }
    if (code === 56 || code === 57) {
      return { key: 'rain', label: 'Dondurucu Çiseleme' };
    }
    if (code === 61) return { key: 'rain', label: 'Hafif Yağmurlu' };
    if (code === 63) return { key: 'rain', label: 'Yağmurlu' };
    if (code === 65) return { key: 'rain', label: 'Şiddetli Yağmur' };
    if (code === 66 || code === 67) {
      return { key: 'rain', label: 'Dondurucu Yağmur' };
    }
    if (code === 71) return { key: 'snow', label: 'Hafif Karlı' };
    if (code === 73) return { key: 'snow', label: 'Karlı' };
    if (code === 75 || code === 77) return { key: 'snow', label: 'Yoğun Karlı' };
    if (code === 80 || code === 81 || code === 82) {
      return { key: 'rain', label: 'Sağanak Yağışlı' };
    }
    if (code === 85 || code === 86) {
      return { key: 'snow', label: 'Kar Sağanağı' };
    }
    if (code === 95) return { key: 'storm', label: 'Gök Gürültülü Fırtına' };
    if (code === 96 || code === 99) {
      return { key: 'storm', label: 'Dolu ve Fırtına' };
    }
    return { key: 'cloudy', label: 'Hava Durumu' };
  }

  const TR_SHORT_DAYS = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];

  function extractIsoTimeHHMM(isoStr) {
    if (typeof isoStr !== 'string' || isoStr.length < 16) return '--:--';
    return isoStr.slice(11, 16);
  }

  function formatTurkishDayLabel(isoDateStr, index) {
    if (index === 0) return 'Bugün';
    if (typeof isoDateStr !== 'string') return '--';
    const parts = isoDateStr.slice(0, 10).split('-').map(Number);
    if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
      return '--';
    }
    const dt = new Date(parts[0], parts[1] - 1, parts[2]);
    return TR_SHORT_DAYS[dt.getDay()] || '--';
  }

  function parseOpenMeteoResponse(data) {
    const current = data?.current;
    if (
      !current ||
      typeof current.temperature_2m !== 'number' ||
      !Number.isFinite(current.temperature_2m)
    ) {
      return null;
    }

    const hourly = data?.hourly || {};
    const hourlyTimes = Array.isArray(hourly.time) ? hourly.time : [];
    const hourlyTemps = Array.isArray(hourly.temperature_2m)
      ? hourly.temperature_2m
      : [];
    const hourlyPrecips = Array.isArray(hourly.precipitation_probability)
      ? hourly.precipitation_probability
      : [];
    const hourlyCodes = Array.isArray(hourly.weather_code)
      ? hourly.weather_code
      : [];

    const currentHourKey =
      typeof current.time === 'string' && current.time.length >= 13
        ? `${current.time.slice(0, 13)}:00`
        : '';

    let startIdx = 0;
    if (currentHourKey && hourlyTimes.length > 0) {
      const found = hourlyTimes.findIndex((t) => typeof t === 'string' && t >= currentHourKey);
      if (found >= 0) startIdx = found;
    }

    const next12Hours = [];
    for (let i = startIdx; i < Math.min(hourlyTimes.length, startIdx + 12); i++) {
      const tempVal = hourlyTemps[i];
      const precipVal = hourlyPrecips[i];
      next12Hours.push({
        time: extractIsoTimeHHMM(hourlyTimes[i]),
        isNow: i === startIdx,
        temp:
          typeof tempVal === 'number' && Number.isFinite(tempVal)
            ? Math.round(tempVal)
            : null,
        precip:
          typeof precipVal === 'number' && Number.isFinite(precipVal)
            ? Math.round(precipVal)
            : null,
        code: hourlyCodes[i]
      });
    }

    const currentPrecipVal = hourlyPrecips[startIdx];
    const daily = data?.daily || {};
    const dailyTimes = Array.isArray(daily.time) ? daily.time : [];
    const dailyCodes = Array.isArray(daily.weather_code) ? daily.weather_code : [];
    const maxArr = Array.isArray(daily.temperature_2m_max)
      ? daily.temperature_2m_max
      : [];
    const minArr = Array.isArray(daily.temperature_2m_min)
      ? daily.temperature_2m_min
      : [];
    const dailyPrecipMax = Array.isArray(daily.precipitation_probability_max)
      ? daily.precipitation_probability_max
      : [];
    const sunriseArr = Array.isArray(daily.sunrise) ? daily.sunrise : [];
    const sunsetArr = Array.isArray(daily.sunset) ? daily.sunset : [];

    const next7Days = [];
    const dayCount = Math.min(7, dailyTimes.length);
    for (let i = 0; i < dayCount; i++) {
      const dMin = minArr[i];
      const dMax = maxArr[i];
      const dPrecip = dailyPrecipMax[i];
      next7Days.push({
        label: formatTurkishDayLabel(dailyTimes[i], i),
        isToday: i === 0,
        code: dailyCodes[i],
        min: typeof dMin === 'number' && Number.isFinite(dMin) ? Math.round(dMin) : null,
        max: typeof dMax === 'number' && Number.isFinite(dMax) ? Math.round(dMax) : null,
        precip:
          typeof dPrecip === 'number' && Number.isFinite(dPrecip)
            ? Math.round(dPrecip)
            : null
      });
    }

    const nowDate = new Date();
    const updatedLabel = `${String(nowDate.getHours()).padStart(2, '0')}:${String(
      nowDate.getMinutes()
    ).padStart(2, '0')}`;

    return {
      temp: current.temperature_2m,
      apparentTemp:
        typeof current.apparent_temperature === 'number' &&
        Number.isFinite(current.apparent_temperature)
          ? current.apparent_temperature
          : null,
      humidity:
        typeof current.relative_humidity_2m === 'number' &&
        Number.isFinite(current.relative_humidity_2m)
          ? Math.round(current.relative_humidity_2m)
          : null,
      windSpeed:
        typeof current.wind_speed_10m === 'number' &&
        Number.isFinite(current.wind_speed_10m)
          ? Math.round(current.wind_speed_10m)
          : null,
      windDir:
        typeof current.wind_direction_10m === 'number' &&
        Number.isFinite(current.wind_direction_10m)
          ? headingToDirection(current.wind_direction_10m)
          : '',
      precipProb:
        typeof currentPrecipVal === 'number' && Number.isFinite(currentPrecipVal)
          ? Math.round(currentPrecipVal)
          : null,
      code: current.weather_code,
      maxTemp:
        typeof maxArr[0] === 'number' && Number.isFinite(maxArr[0])
          ? Math.round(maxArr[0])
          : null,
      minTemp:
        typeof minArr[0] === 'number' && Number.isFinite(minArr[0])
          ? Math.round(minArr[0])
          : null,
      sunrise: extractIsoTimeHHMM(sunriseArr[0]),
      sunset: extractIsoTimeHHMM(sunsetArr[0]),
      elevation:
        typeof data?.elevation === 'number' && Number.isFinite(data.elevation)
          ? data.elevation
          : null,
      hourly: next12Hours,
      daily: next7Days,
      updatedAt: updatedLabel
    };
  }

  function updateIceWarning() {
    if (!iceWarningBadgeEl) return;

    if (
      !lastKnownWeather ||
      typeof lastKnownWeather.temp !== 'number' ||
      !Number.isFinite(lastKnownWeather.temp)
    ) {
      iceWarningBadgeEl.hidden = true;
      return;
    }

    let climbDelta = 0;
    if (
      smoothedAltitude !== null &&
      Number.isFinite(smoothedAltitude) &&
      weatherBaseAltitude !== null &&
      Number.isFinite(weatherBaseAltitude)
    ) {
      climbDelta = Math.max(0, smoothedAltitude - weatherBaseAltitude);
    }

    const effectiveTemp =
      lastKnownWeather.temp - (climbDelta / 100) * ICE_LAPSE_RATE_PER_100M;

    if (effectiveTemp > ICE_CAUTION_MAX_C) {
      iceWarningBadgeEl.hidden = true;
      return;
    }

    const roundedTemp = Math.round(effectiveTemp) || 0;
    if (iceWarningTempEl) {
      iceWarningTempEl.textContent = `${roundedTemp}°C`;
    }

    if (effectiveTemp <= ICE_CRITICAL_MAX_C) {
      iceWarningBadgeEl.dataset.level = 'critical';
      if (iceWarningTextEl) {
        iceWarningTextEl.textContent = 'DON & BUZLANMA TEHLİKESİ';
      }
    } else {
      iceWarningBadgeEl.dataset.level = 'caution';
      if (iceWarningTextEl) {
        iceWarningTextEl.textContent =
          climbDelta > ICE_PASS_CLIMB_M
            ? 'GEÇİTTE BUZLANMA RİSKİ'
            : 'GİZLİ BUZLANMA RİSKİ';
      }
    }

    iceWarningBadgeEl.hidden = false;
  }

  function renderWeatherPage() {
    if (!weatherPageEl) return;

    if (wpLocationEl) {
      wpLocationEl.textContent = lastKnownLocation || 'Konum bekleniyor...';
    }

    const weather = lastKnownWeather;
    const isOffline = !navigator.onLine;

    if (wpNoticeEl) {
      if (!weather && isOffline) {
        wpNoticeEl.textContent =
          'İnternet bağlantısı yok. Bağlantı sağlandığında hava durumu otomatik güncellenecek.';
        wpNoticeEl.hidden = false;
      } else if (!weather && !lastCoords) {
        wpNoticeEl.textContent =
          'GPS konumu bekleniyor. Konum alındığında hava durumu otomatik yüklenecek.';
        wpNoticeEl.hidden = false;
      } else if (weather && isOffline) {
        wpNoticeEl.textContent =
          'Çevrimdışı mod — son alınan hava durumu verileri gösteriliyor.';
        wpNoticeEl.hidden = false;
      } else {
        wpNoticeEl.hidden = true;
      }
    }

    if (!weather) {
      if (wpUpdatedTimeEl) wpUpdatedTimeEl.textContent = '--:--';
      if (wpHeroSvgEl) wpHeroSvgEl.innerHTML = WEATHER_SVG_PATHS.cloudy;
      if (wpTempEl) wpTempEl.textContent = '--°C';
      if (wpDescEl) {
        wpDescEl.textContent = isOffline
          ? 'Çevrimdışı'
          : 'Hava durumu bekleniyor';
      }
      if (wpFeelsEl) wpFeelsEl.textContent = 'Hissedilen --°C';
      if (wpMinMaxEl) wpMinMaxEl.textContent = 'Maks --° / Min --°';
      if (wpWindEl) wpWindEl.textContent = '-- km/s';
      if (wpHumidityEl) wpHumidityEl.textContent = '--%';
      if (wpPrecipEl) wpPrecipEl.textContent = '--%';
      if (wpSunEl) wpSunEl.textContent = '--:-- / --:--';
      if (wpHourlyStripEl) {
        wpHourlyStripEl.innerHTML =
          '<div class="wp-hourly-empty">Saatlik tahmin verisi bekleniyor...</div>';
      }
      if (wpDailyListEl) {
        wpDailyListEl.innerHTML =
          '<div class="wp-daily-empty">7 günlük tahmin verisi bekleniyor...</div>';
      }
      return;
    }

    const { key, label } = mapWeatherCode(weather.code);
    if (wpUpdatedTimeEl) wpUpdatedTimeEl.textContent = weather.updatedAt || '--:--';
    if (wpHeroSvgEl) {
      wpHeroSvgEl.innerHTML = WEATHER_SVG_PATHS[key] || WEATHER_SVG_PATHS.cloudy;
    }
    if (wpTempEl) wpTempEl.textContent = `${Math.round(weather.temp)}°C`;
    if (wpDescEl) wpDescEl.textContent = label;
    if (wpFeelsEl) {
      wpFeelsEl.textContent =
        weather.apparentTemp !== null
          ? `Hissedilen ${Math.round(weather.apparentTemp)}°C`
          : 'Hissedilen --°C';
    }
    if (wpMinMaxEl) {
      const maxStr = weather.maxTemp !== null ? `${weather.maxTemp}°` : '--°';
      const minStr = weather.minTemp !== null ? `${weather.minTemp}°` : '--°';
      wpMinMaxEl.textContent = `Maks ${maxStr} / Min ${minStr}`;
    }
    if (wpWindEl) {
      if (weather.windSpeed !== null) {
        wpWindEl.textContent = weather.windDir
          ? `${weather.windSpeed} km/s · ${weather.windDir}`
          : `${weather.windSpeed} km/s`;
      } else {
        wpWindEl.textContent = '-- km/s';
      }
    }
    if (wpHumidityEl) {
      wpHumidityEl.textContent =
        weather.humidity !== null ? `%${weather.humidity}` : '--%';
    }
    if (wpPrecipEl) {
      wpPrecipEl.textContent =
        weather.precipProb !== null ? `%${weather.precipProb}` : '--%';
    }
    if (wpSunEl) {
      wpSunEl.textContent = `${weather.sunrise} / ${weather.sunset}`;
    }

    if (wpHourlyStripEl) {
      if (Array.isArray(weather.hourly) && weather.hourly.length > 0) {
        wpHourlyStripEl.innerHTML = weather.hourly
          .map((item) => {
            const mapped = mapWeatherCode(item.code);
            const svgInner =
              WEATHER_SVG_PATHS[mapped.key] || WEATHER_SVG_PATHS.cloudy;
            const timeLabel = item.isNow ? 'Şimdi' : item.time;
            const tempLabel = item.temp !== null ? `${item.temp}°` : '--°';
            const precipVal = item.precip !== null ? item.precip : 0;
            const precipLabel = item.precip !== null ? `%${item.precip}` : '--%';
            const likelyClass = precipVal >= 30 ? ' is-likely' : '';
            const nowClass = item.isNow ? ' is-now' : '';

            return (
              `<div class="wp-hour-card${nowClass}">` +
                `<span class="wp-hour-time">${timeLabel}</span>` +
                `<svg class="icon-outline wp-hour-icon" viewBox="0 0 24 24" aria-hidden="true">${svgInner}</svg>` +
                `<span class="wp-hour-temp">${tempLabel}</span>` +
                `<span class="wp-hour-precip${likelyClass}">${precipLabel}</span>` +
              `</div>`
            );
          })
          .join('');
      } else {
        wpHourlyStripEl.innerHTML =
          '<div class="wp-hourly-empty">Saatlik tahmin verisi alınamadı.</div>';
      }
    }

    if (wpDailyListEl) {
      if (Array.isArray(weather.daily) && weather.daily.length > 0) {
        let weekMin = Infinity;
        let weekMax = -Infinity;
        for (const day of weather.daily) {
          if (day.min !== null && day.min < weekMin) weekMin = day.min;
          if (day.max !== null && day.max > weekMax) weekMax = day.max;
        }
        const hasValidRange = Number.isFinite(weekMin) && Number.isFinite(weekMax);
        const span = hasValidRange ? Math.max(1, weekMax - weekMin) : 1;

        wpDailyListEl.innerHTML = weather.daily
          .map((day) => {
            const mapped = mapWeatherCode(day.code);
            const svgInner =
              WEATHER_SVG_PATHS[mapped.key] || WEATHER_SVG_PATHS.cloudy;
            const todayClass = day.isToday ? ' is-today' : '';
            const precipMarkup =
              day.precip !== null && day.precip >= 10
                ? `<span class="wp-day-precip">%${day.precip}</span>`
                : '';
            const minLabel = day.min !== null ? `${day.min}°` : '--°';
            const maxLabel = day.max !== null ? `${day.max}°` : '--°';

            let leftPct = 0;
            let widthPct = 0;
            if (hasValidRange && day.min !== null && day.max !== null) {
              leftPct = ((day.min - weekMin) / span) * 100;
              const rawWidth = ((day.max - day.min) / span) * 100;
              widthPct = Math.max(8, Math.min(100 - leftPct, rawWidth));
              if (leftPct + widthPct > 100) {
                leftPct = Math.max(0, 100 - widthPct);
              }
            }

            return (
              `<div class="wp-day-row${todayClass}">` +
                `<span class="wp-day-name">${day.label}</span>` +
                `<div class="wp-day-cond">` +
                  `<svg class="icon-outline wp-day-icon" viewBox="0 0 24 24" aria-hidden="true">${svgInner}</svg>` +
                  precipMarkup +
                `</div>` +
                `<div class="wp-day-range">` +
                  `<span class="wp-day-min">${minLabel}</span>` +
                  `<div class="wp-temp-bar-track">` +
                    `<div class="wp-temp-bar-fill" style="left:${leftPct.toFixed(1)}%;width:${widthPct.toFixed(1)}%;"></div>` +
                  `</div>` +
                  `<span class="wp-day-max">${maxLabel}</span>` +
                `</div>` +
              `</div>`
            );
          })
          .join('');
      } else {
        wpDailyListEl.innerHTML =
          '<div class="wp-daily-empty">7 günlük tahmin verisi alınamadı.</div>';
      }
    }
  }

  function renderWeather(weather) {
    if (!weather) {
      weatherSvgEl.innerHTML = WEATHER_SVG_PATHS.cloudy;
      weatherTempEl.textContent = '--°C';
      weatherCardEl.removeAttribute('title');
      if (weatherPageOpen) renderWeatherPage();
      return;
    }

    const { key, label } = mapWeatherCode(weather.code);
    weatherSvgEl.innerHTML = WEATHER_SVG_PATHS[key] || WEATHER_SVG_PATHS.cloudy;
    weatherTempEl.textContent = `${Math.round(weather.temp)}°C`;
    weatherCardEl.title = `${label}, ${Math.round(weather.temp)}°C`;

    if (weatherPageOpen) {
      renderWeatherPage();
    }
  }

  async function maybeUpdateWeather(lat, lon, force = false) {
    if (isFetchingWeather) return;

    if (!navigator.onLine) {
      if (!lastKnownWeather) {
        renderWeather(null);
      } else if (weatherPageOpen) {
        renderWeatherPage();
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
    if (btnWeatherRefresh) btnWeatherRefresh.classList.add('is-loading');

    try {
      const url =
        `https://api.open-meteo.com/v1/forecast` +
        `?latitude=${encodeURIComponent(lat)}` +
        `&longitude=${encodeURIComponent(lon)}` +
        `&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,wind_direction_10m` +
        `&hourly=temperature_2m,precipitation_probability,weather_code` +
        `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset` +
        `&timezone=auto` +
        `&forecast_days=7`;

      const data = await fetchJsonWithTimeout(url);
      const parsed = parseOpenMeteoResponse(data);

      if (parsed) {
        lastKnownWeather = parsed;
        lastWeatherCoords = { lat, lon };
        // Referans rakım: varsa güncel GPS rakımı, yoksa Open-Meteo elevation değeri
        if (smoothedAltitude !== null && Number.isFinite(smoothedAltitude)) {
          weatherBaseAltitude = smoothedAltitude;
        } else if (parsed.elevation !== null) {
          weatherBaseAltitude = parsed.elevation;
        }
        renderWeather(lastKnownWeather);
        updateIceWarning();
      }
    } catch (_) {
      // Hata veya internet kesintisinde son bilinen hava durumunu koru
      if (!lastKnownWeather) {
        renderWeather(null);
      } else if (weatherPageOpen) {
        renderWeatherPage();
      }
    } finally {
      isFetchingWeather = false;
      if (btnWeatherRefresh) btnWeatherRefresh.classList.remove('is-loading');
    }
  }

  function openWeatherPage() {
    if (!weatherPageEl || weatherPageOpen) return;

    if (elevModalOpen) {
      closeElevationModal();
    }

    weatherPageOpen = true;
    weatherPageEl.classList.add('is-open');
    weatherPageEl.setAttribute('aria-hidden', 'false');

    try {
      window.history.pushState({ telemetrixView: 'weather' }, '');
      weatherHistoryPushed = true;
    } catch (_) {
      weatherHistoryPushed = false;
    }

    renderWeatherPage();

    if (lastCoords && !lastKnownWeather && navigator.onLine) {
      maybeUpdateWeather(lastCoords.lat, lastCoords.lon, true);
    }
  }

  function closeWeatherPage(fromPopState = false) {
    if (!weatherPageEl || !weatherPageOpen) return;

    weatherPageOpen = false;
    weatherPageEl.classList.remove('is-open');
    weatherPageEl.setAttribute('aria-hidden', 'true');

    if (!fromPopState && weatherHistoryPushed) {
      weatherHistoryPushed = false;
      try {
        window.history.back();
      } catch (_) {
        // Sessizce geç
      }
    } else if (fromPopState) {
      weatherHistoryPushed = false;
    }
  }

  function setupWeatherPage() {
    if (weatherCardEl) {
      weatherCardEl.addEventListener('click', openWeatherPage);
      weatherCardEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openWeatherPage();
        }
      });
    }

    if (iceWarningBadgeEl) {
      iceWarningBadgeEl.addEventListener('click', openWeatherPage);
    }

    if (btnWeatherBack) {
      btnWeatherBack.addEventListener('click', () => closeWeatherPage(false));
    }

    if (btnWeatherRefresh) {
      btnWeatherRefresh.addEventListener('click', () => {
        if (lastCoords && navigator.onLine) {
          maybeUpdateWeather(lastCoords.lat, lastCoords.lon, true);
        } else {
          renderWeatherPage();
        }
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && weatherPageOpen) {
        closeWeatherPage(false);
      }
    });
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
        renderElevationUI();
        if (tripsPageOpen) renderSelectedTripCard();
      });
    }
  }

  // ===== Canlı Tırmanış / İniş Profili (Arazi Telemetri Grafiği) =====
  function updateSmoothedAltitude(rawAltitude) {
    if (
      rawAltitude === null ||
      rawAltitude === undefined ||
      typeof rawAltitude !== 'number' ||
      !Number.isFinite(rawAltitude)
    ) {
      return null;
    }

    if (smoothedAltitude === null) {
      smoothedAltitude = rawAltitude;
    } else {
      // Hızlı tepki veren ancak 1 sn'lik GPS rakım gürültüsünü yumuşatan EMA filtresi
      const alpha = lastRawSpeedKmh >= ELEV_MIN_MOVE_KMH ? 0.3 : 0.15;
      smoothedAltitude += alpha * (rawAltitude - smoothedAltitude);
    }

    return Math.round(smoothedAltitude);
  }

  function formatGradeText(gradePercent, isMoving) {
    if (elevationPoints.length === 0) return '--';
    if (!isMoving) return '0.0%';
    if (gradePercent === null || !Number.isFinite(gradePercent)) return 'Düz';
    if (Math.abs(gradePercent) < 0.5) return 'Düz';
    const sign = gradePercent > 0 ? '+' : '-';
    return `${sign}%${Math.abs(gradePercent).toFixed(1)}`;
  }

  function downsampleElevationPoints(points, maxPoints) {
    const n = points.length;
    if (n <= maxPoints) return points;

    // Zirve (maks) ve Dip (min) tepelerini koruyan kova tabanlı örnekleme
    const interiorCount = n - 2;
    const bucketCount = Math.max(1, Math.floor((maxPoints - 2) / 2));
    const bucketSize = interiorCount / bucketCount;
    const sampled = [points[0]];

    for (let b = 0; b < bucketCount; b++) {
      const start = 1 + Math.floor(b * bucketSize);
      const end = Math.min(n - 1, 1 + Math.floor((b + 1) * bucketSize));
      if (start >= end) continue;

      let minIdx = start;
      let maxIdx = start;
      for (let i = start + 1; i < end; i++) {
        if (points[i].alt < points[minIdx].alt) minIdx = i;
        if (points[i].alt > points[maxIdx].alt) maxIdx = i;
      }

      if (minIdx === maxIdx) {
        sampled.push(points[minIdx]);
      } else if (minIdx < maxIdx) {
        sampled.push(points[minIdx], points[maxIdx]);
      } else {
        sampled.push(points[maxIdx], points[minIdx]);
      }
    }

    sampled.push(points[n - 1]);
    return sampled;
  }

  function buildSmoothSvgPath(coords) {
    if (coords.length === 0) return '';
    if (coords.length === 1) {
      return `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
    }
    if (coords.length === 2) {
      return `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)} L ${coords[1].x.toFixed(1)} ${coords[1].y.toFixed(1)}`;
    }

    let d = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
    for (let i = 0; i < coords.length - 1; i++) {
      const p0 = coords[Math.max(0, i - 1)];
      const p1 = coords[i];
      const p2 = coords[i + 1];
      const p3 = coords[Math.min(coords.length - 1, i + 2)];

      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = p1.y + (p2.y - p0.y) / 6;
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = p2.y - (p3.y - p1.y) / 6;

      // Dikey taşmayı önlemek için kontrol noktalarını p1-p2 aralığına hafifçe kısıtla
      const minY = Math.min(p1.y, p2.y);
      const maxY = Math.max(p1.y, p2.y);
      const clampedCp1y = Math.max(minY, Math.min(maxY, cp1y));
      const clampedCp2y = Math.max(minY, Math.min(maxY, cp2y));

      d += ` C ${cp1x.toFixed(1)} ${clampedCp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${clampedCp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }
    return d;
  }

  function formatEpochHHMM(epochMs) {
    if (!Number.isFinite(epochMs)) return '--:--';
    const d = new Date(epochMs);
    return `${String(d.getHours()).padStart(2, '0')}:${String(
      d.getMinutes()
    ).padStart(2, '0')}`;
  }

  function formatDiffSummary(altValue, refStartAlt = startAltitude) {
    if (refStartAlt === null || !Number.isFinite(altValue)) {
      return { text: '-- m', dir: 'neutral' };
    }
    const diff = Math.round(altValue) - refStartAlt;
    if (diff > 0) return { text: `+${diff} m`, dir: 'positive' };
    if (diff < 0) return { text: `-${Math.abs(diff)} m`, dir: 'negative' };
    return { text: '0 m', dir: 'neutral' };
  }

  function renderElevationSvg(
    svgEl,
    wrapEl,
    mode,
    customPoints = null,
    customStartAlt = undefined
  ) {
    if (!svgEl || !wrapEl) return;

    const isFullscreen = mode === 'fullscreen';
    const isModal = mode === 'modal';
    const isLarge = isModal || isFullscreen;
    const sourcePoints = Array.isArray(customPoints)
      ? customPoints
      : elevationPoints;
    const refStartAlt =
      customStartAlt !== undefined ? customStartAlt : startAltitude;

    const width = Math.max(
      120,
      Math.round(wrapEl.clientWidth) || (isFullscreen ? 360 : isModal ? 420 : 320)
    );
    const height = Math.max(
      36,
      Math.round(wrapEl.clientHeight) || (isFullscreen ? 260 : isModal ? 170 : 44)
    );
    svgEl.setAttribute('viewBox', `0 0 ${width} ${height}`);

    const gradId =
      mode === 'trip-card'
        ? 'elev-area-grad-trip'
        : isFullscreen
          ? 'elev-area-grad-fs'
          : isModal
            ? 'elev-area-grad-modal'
            : 'elev-area-grad-mini';
    const padLeft = isFullscreen ? 50 : isModal ? 38 : 6;
    const padRight = isFullscreen ? 14 : isModal ? 12 : 8;
    const padTop = isFullscreen ? 22 : isModal ? 20 : 12;
    const padBottom = isFullscreen ? 26 : isModal ? 18 : 11;
    const plotW = Math.max(20, width - padLeft - padRight);
    const plotH = Math.max(12, height - padTop - padBottom);

    if (isFullscreen) {
      fsChartMetrics = { width, height, padTop, padBottom };
      fsRenderedPoints = [];
    }

    if (sourcePoints.length === 0) {
      const midY = (padTop + plotH / 2).toFixed(1);
      svgEl.innerHTML =
        `<line class="elev-grid-line" x1="${padLeft}" y1="${midY}" x2="${width - padRight}" y2="${midY}" />`;
      return;
    }

    const sampled = downsampleElevationPoints(
      sourcePoints,
      isFullscreen ? 160 : ELEV_MAX_RENDER_POINTS
    );
    let minAlt = Infinity;
    let maxAlt = -Infinity;
    let minIdx = 0;
    let maxIdx = 0;

    for (let i = 0; i < sampled.length; i++) {
      const a = sampled[i].alt;
      if (a < minAlt) {
        minAlt = a;
        minIdx = i;
      }
      if (a > maxAlt) {
        maxAlt = a;
        maxIdx = i;
      }
    }

    // Sınırsız orantısal dinamik dikey ölçekleme (düz hat korumalı)
    const altSpan = maxAlt - minAlt;
    const isFlatLine = altSpan <= 0;
    const yPad = isFlatLine ? 0 : altSpan * 0.1;
    const yMinAlt = minAlt - yPad;
    const yMaxAlt = maxAlt + yPad;
    const yRange = yMaxAlt - yMinAlt;

    const firstDist = sampled[0].dist;
    const totalDist = sampled[sampled.length - 1].dist - firstDist;

    const coords = sampled.map((pt, idx) => {
      let xRatio = 0;
      if (sampled.length === 1) {
        xRatio = 1;
      } else if (totalDist > 0) {
        xRatio = (pt.dist - firstDist) / totalDist;
      } else {
        xRatio = idx / (sampled.length - 1);
      }

      const yRatio = isFlatLine ? 0.5 : (pt.alt - yMinAlt) / yRange;
      return {
        x: padLeft + xRatio * plotW,
        y: padTop + (1 - yRatio) * plotH,
        alt: pt.alt,
        speed: pt.speed,
        time: pt.time,
        distanceKm: pt.distanceKm
      };
    });

    if (isFullscreen) {
      fsRenderedPoints = coords;
    }

    // Tek nokta varken soldan sağa düz bir başlangıç çizgisi göster
    const drawCoords =
      coords.length === 1
        ? [{ x: padLeft, y: coords[0].y, alt: coords[0].alt }, coords[0]]
        : coords;

    const linePath = buildSmoothSvgPath(drawCoords);
    const baselineY = (padTop + plotH).toFixed(1);
    const firstPt = drawCoords[0];
    const lastPt = drawCoords[drawCoords.length - 1];
    const areaPath =
      `${linePath} L ${lastPt.x.toFixed(1)} ${baselineY} L ${firstPt.x.toFixed(1)} ${baselineY} Z`;

    // Y-Ekseni kılavuz çizgileri (Düz hatta ortada tek mevcut rakım; normalde Özet: 3, Tam Ekran: 4 seviye)
    let gridMarkup = '';
    if (isLarge) {
      const unitSuffix = isFullscreen ? ' m' : 'm';
      if (isFlatLine) {
        const midY = padTop + plotH / 2;
        gridMarkup =
          `<line class="elev-grid-line" x1="${padLeft}" y1="${midY.toFixed(1)}" x2="${width - padRight}" y2="${midY.toFixed(1)}" />` +
          `<text class="elev-grid-label" x="${padLeft - 6}" y="${(midY + 3.5).toFixed(1)}" text-anchor="end">${Math.round(minAlt)}${unitSuffix}</text>`;
      } else {
        const steps = isFullscreen ? 3 : 2;
        const levels = [];
        for (let s = 0; s <= steps; s++) {
          const frac = s / steps;
          const lvAlt = yMaxAlt - frac * yRange;
          const lvY = padTop + frac * plotH;
          const formatted = yRange < 3 ? lvAlt.toFixed(1) : String(Math.round(lvAlt));
          levels.push({ y: lvY, label: `${formatted}${unitSuffix}` });
        }
        gridMarkup = levels
          .map(
            (lv) =>
              `<line class="elev-grid-line" x1="${padLeft}" y1="${lv.y.toFixed(1)}" x2="${width - padRight}" y2="${lv.y.toFixed(1)}" />` +
              `<text class="elev-grid-label" x="${padLeft - 6}" y="${(lv.y + 3.5).toFixed(1)}" text-anchor="end">${lv.label}</text>`
          )
          .join('');
      }
    }

    // Başlangıç rakımı kesikli yatay referans çizgisi (tüm grafiklerde)
    let startRefMarkup = '';
    if (refStartAlt !== null) {
      const startY = isFlatLine
        ? padTop + plotH / 2
        : padTop + (1 - (refStartAlt - yMinAlt) / yRange) * plotH;
      if (startY >= padTop - 2 && startY <= padTop + plotH + 2) {
        startRefMarkup = `<line class="elev-start-ref" x1="${padLeft}" y1="${startY.toFixed(1)}" x2="${width - padRight}" y2="${startY.toFixed(1)}" />`;
      }
    }

    // X-Ekseni zaman etiketleri (Tam Ekran: başlangıç, orta, güncel saat)
    let xAxisMarkup = '';
    if (isFullscreen && sampled.length >= 1) {
      const tStart = sampled[0].time;
      const tEnd = sampled[sampled.length - 1].time;
      const tMid = Math.round((tStart + tEnd) / 2);
      const axisY = (height - 6).toFixed(1);
      const midX = (padLeft + plotW / 2).toFixed(1);
      const endX = (width - padRight).toFixed(1);
      xAxisMarkup =
        `<text class="elev-axis-time" x="${padLeft}" y="${axisY}" text-anchor="start">${formatEpochHHMM(tStart)}</text>` +
        `<text class="elev-axis-time" x="${midX}" y="${axisY}" text-anchor="middle">${formatEpochHHMM(tMid)}</text>` +
        `<text class="elev-axis-time" x="${endX}" y="${axisY}" text-anchor="end">${formatEpochHHMM(tEnd)}</text>`;
    }

    // Zirve (▲) ve Dip (▼) etiketleri (çakışma korumalı)
    let markersMarkup = '';
    if (sampled.length >= 2 && altSpan >= 1) {
      const peakPt = coords[maxIdx];
      const valleyPt = coords[minIdx];
      const textClass = isLarge
        ? 'elev-marker-text elev-marker-text-modal'
        : 'elev-marker-text';

      const getAnchor = (x) => {
        if (x < padLeft + 34) return 'start';
        if (x > width - padRight - 34) return 'end';
        return 'middle';
      };

      const peakAnchor = getAnchor(peakPt.x);
      const peakY = Math.max(isLarge ? 13 : 9, peakPt.y - (isLarge ? 7 : 5));
      markersMarkup += `<text class="${textClass} elev-marker-peak" x="${peakPt.x.toFixed(1)}" y="${peakY.toFixed(1)}" text-anchor="${peakAnchor}">▲ ${Math.round(maxAlt)}m</text>`;

      const valleyAnchor = getAnchor(valleyPt.x);
      const maxValleyY = isFullscreen ? padTop + plotH - 2 : height - 2;
      let valleyY = Math.min(maxValleyY, valleyPt.y + (isLarge ? 14 : 10));

      if (Math.abs(peakPt.x - valleyPt.x) < 52 && Math.abs(peakY - valleyY) < 12) {
        valleyY = Math.min(maxValleyY, peakY + 13);
      }

      markersMarkup += `<text class="${textClass} elev-marker-valley" x="${valleyPt.x.toFixed(1)}" y="${valleyY.toFixed(1)}" text-anchor="${valleyAnchor}">▼ ${Math.round(minAlt)}m</text>`;
    }

    const lineClass = isLarge ? 'elev-line elev-line-modal' : 'elev-line';
    const coreRadius = isLarge ? 4 : 3.2;
    const ringRadius = isLarge ? 6 : 4.6;
    const accentColor =
      getComputedStyle(document.documentElement)
        .getPropertyValue('--accent')
        .trim() || '#38bdf8';

    const crosshairMarkup = isFullscreen
      ? `<g id="elev-fs-crosshair" style="display:none">` +
          `<line class="efs-crosshair-line" id="efs-ch-line" x1="0" y1="${padTop}" x2="0" y2="${(padTop + plotH).toFixed(1)}" />` +
          `<circle class="efs-crosshair-halo" id="efs-ch-halo" cx="0" cy="0" r="10" />` +
          `<circle class="efs-crosshair-dot" id="efs-ch-dot" cx="0" cy="0" r="4.5" />` +
        `</g>`
      : '';

    svgEl.innerHTML =
      `<defs>` +
        `<linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">` +
          `<stop offset="0%" stop-color="${accentColor}" stop-opacity="0.30" />` +
          `<stop offset="100%" stop-color="#000000" stop-opacity="0" />` +
        `</linearGradient>` +
      `</defs>` +
      gridMarkup +
      startRefMarkup +
      `<path d="${areaPath}" fill="url(#${gradId})" />` +
      `<path class="${lineClass}" d="${linePath}" />` +
      markersMarkup +
      xAxisMarkup +
      `<circle class="elev-pulse-ring" cx="${lastPt.x.toFixed(1)}" cy="${lastPt.y.toFixed(1)}" r="${ringRadius}" />` +
      `<circle class="elev-pulse-core" cx="${lastPt.x.toFixed(1)}" cy="${lastPt.y.toFixed(1)}" r="${coreRadius}" />` +
      crosshairMarkup;
  }

  function getActiveFsSource() {
    if (inspectedTrip) {
      return {
        points: inspectedTrip.elevPoints,
        startAlt: inspectedTrip.startAlt
      };
    }
    return {
      points: elevationPoints,
      startAlt: startAltitude
    };
  }

  function updateFsScrubReadout(point, isScrubbing) {
    if (efsScrubBarEl) {
      efsScrubBarEl.dataset.scrubbing = String(Boolean(isScrubbing));
    }

    if (!point) {
      if (efsScrubTimeEl) efsScrubTimeEl.textContent = '--:--';
      if (efsScrubAltEl) efsScrubAltEl.textContent = '-- m';
      if (efsScrubDiffEl) {
        efsScrubDiffEl.textContent = '-- m';
        efsScrubDiffEl.dataset.dir = 'neutral';
      }
      if (efsScrubSpeedEl) efsScrubSpeedEl.textContent = '-- km/s';
      return;
    }

    const { startAlt } = getActiveFsSource();
    const diff = formatDiffSummary(point.alt, startAlt);
    if (efsScrubTimeEl) efsScrubTimeEl.textContent = formatEpochHHMM(point.time);
    if (efsScrubAltEl) efsScrubAltEl.textContent = `${Math.round(point.alt)} m`;
    if (efsScrubDiffEl) {
      efsScrubDiffEl.textContent = diff.text;
      efsScrubDiffEl.dataset.dir = diff.dir;
    }
    if (efsScrubSpeedEl) {
      efsScrubSpeedEl.textContent =
        typeof point.speed === 'number' && Number.isFinite(point.speed)
          ? `${Math.round(point.speed)} km/s`
          : '0 km/s';
    }
  }

  function hideFsCrosshair() {
    fsScrubActive = false;
    const chGroup = document.getElementById('elev-fs-crosshair');
    if (chGroup) chGroup.style.display = 'none';
    const { points } = getActiveFsSource();
    const latest = points.length > 0 ? points[points.length - 1] : null;
    updateFsScrubReadout(latest, false);
  }

  function scrubFsAtClientX(clientX) {
    if (!elevFsOpen || !elevFsSvgEl || fsRenderedPoints.length === 0) return;

    const rect = elevFsSvgEl.getBoundingClientRect();
    if (rect.width <= 0) return;

    const relX = ((clientX - rect.left) / rect.width) * fsChartMetrics.width;

    let nearest = fsRenderedPoints[0];
    let bestDist = Math.abs(nearest.x - relX);
    for (let i = 1; i < fsRenderedPoints.length; i++) {
      const d = Math.abs(fsRenderedPoints[i].x - relX);
      if (d < bestDist) {
        bestDist = d;
        nearest = fsRenderedPoints[i];
      }
    }

    fsScrubActive = true;
    const chGroup = document.getElementById('elev-fs-crosshair');
    const chLine = document.getElementById('efs-ch-line');
    const chHalo = document.getElementById('efs-ch-halo');
    const chDot = document.getElementById('efs-ch-dot');

    if (chGroup && chLine && chHalo && chDot) {
      const xStr = nearest.x.toFixed(1);
      const yStr = nearest.y.toFixed(1);
      chLine.setAttribute('x1', xStr);
      chLine.setAttribute('x2', xStr);
      chHalo.setAttribute('cx', xStr);
      chHalo.setAttribute('cy', yStr);
      chDot.setAttribute('cx', xStr);
      chDot.setAttribute('cy', yStr);
      chGroup.style.display = '';
    }

    updateFsScrubReadout(nearest, true);
  }

  function getNetElevationDiff() {
    if (startAltitude === null || smoothedAltitude === null) {
      return {
        miniText: '-- m',
        modalText: '-- m',
        dir: 'neutral'
      };
    }

    const netDiff = Math.round(smoothedAltitude) - startAltitude;
    if (netDiff > 0) {
      return {
        miniText: `▲ +${netDiff} m`,
        modalText: `+${netDiff} m`,
        dir: 'positive'
      };
    }
    if (netDiff < 0) {
      return {
        miniText: `▼ -${Math.abs(netDiff)} m`,
        modalText: `-${Math.abs(netDiff)} m`,
        dir: 'negative'
      };
    }
    return {
      miniText: '0 m',
      modalText: '0 m',
      dir: 'neutral'
    };
  }

  function renderElevationUI() {
    const isMoving = lastRawSpeedKmh >= ELEV_MIN_MOVE_KMH;
    const net = getNetElevationDiff();
    const gradeText = formatGradeText(smoothedGradePercent, isMoving);

    if (elevNetDiffEl) {
      elevNetDiffEl.textContent = net.miniText;
      elevNetDiffEl.dataset.dir = net.dir;
    }
    if (elevGradeEl) elevGradeEl.textContent = gradeText;

    renderElevationSvg(elevMiniSvgEl, elevMiniWrapEl, 'mini');

    if (elevModalOpen) {
      if (elevModalGradeEl) elevModalGradeEl.textContent = gradeText;
      if (elevStatStartEl) {
        elevStatStartEl.textContent =
          startAltitude !== null ? `${startAltitude} m` : '-- m';
      }
      if (elevStatCurrentEl) {
        elevStatCurrentEl.textContent =
          smoothedAltitude !== null ? `${Math.round(smoothedAltitude)} m` : '-- m';
      }
      if (elevStatMaxEl) {
        elevStatMaxEl.textContent =
          tripMaxAltitude !== null ? `${tripMaxAltitude} m` : '-- m';
      }
      if (elevStatMinEl) {
        elevStatMinEl.textContent =
          tripMinAltitude !== null ? `${tripMinAltitude} m` : '-- m';
      }
      if (elevStatNetEl) {
        elevStatNetEl.textContent = net.modalText;
        elevStatNetEl.dataset.dir = net.dir;
      }

      renderElevationSvg(elevModalSvgEl, elevModalWrapEl, 'modal');
    }

    if (elevFsOpen) {
      if (inspectedTrip) {
        const pts = inspectedTrip.elevPoints;
        const lastPt = pts.length > 0 ? pts[pts.length - 1] : null;
        const inspectedDiff = lastPt
          ? formatDiffSummary(lastPt.alt, inspectedTrip.startAlt)
          : { text: '-- m', dir: 'neutral' };
        const pillText =
          inspectedDiff.dir === 'positive'
            ? `▲ ${inspectedDiff.text}`
            : inspectedDiff.dir === 'negative'
              ? `▼ ${inspectedDiff.text}`
              : inspectedDiff.text;

        if (efsBackLabelEl) efsBackLabelEl.textContent = 'Günlük';
        if (efsTitleEl) efsTitleEl.textContent = inspectedTrip.name;
        if (efsNetDiffEl) {
          efsNetDiffEl.textContent = pillText;
          efsNetDiffEl.dataset.dir = inspectedDiff.dir;
        }
        if (!fsScrubActive) {
          renderElevationSvg(
            elevFsSvgEl,
            elevFsWrapEl,
            'fullscreen',
            pts,
            inspectedTrip.startAlt
          );
          updateFsScrubReadout(lastPt, false);
        }
      } else {
        if (efsBackLabelEl) efsBackLabelEl.textContent = 'Özet';
        if (efsTitleEl) efsTitleEl.textContent = 'Arazi Profili';
        if (efsNetDiffEl) {
          efsNetDiffEl.textContent = net.miniText;
          efsNetDiffEl.dataset.dir = net.dir;
        }
        if (!fsScrubActive) {
          renderElevationSvg(elevFsSvgEl, elevFsWrapEl, 'fullscreen');
          const latest =
            elevationPoints.length > 0
              ? elevationPoints[elevationPoints.length - 1]
              : null;
          updateFsScrubReadout(latest, false);
        }
      }
    }
  }

  function updateElevationProfile(lat, lon, rawSpeedKmh, speedKmh, accuracy, roundedAltitude) {
    if (roundedAltitude === null || smoothedAltitude === null) return;

    const now = Date.now();
    const hasGoodAccuracy =
      typeof accuracy === 'number' &&
      Number.isFinite(accuracy) &&
      accuracy < TRIP_MAX_ACCURACY_M;
    const isMoving = rawSpeedKmh >= ELEV_MIN_MOVE_KMH;

    // İlk geçerli rakım noktası (başlangıç rakımı)
    if (startAltitude === null || elevationPoints.length === 0) {
      startAltitude = roundedAltitude;
      elevationPoints.push({
        dist: 0,
        distanceKm: 0,
        alt: smoothedAltitude,
        speed: speedKmh,
        time: now
      });
      if (hasGoodAccuracy) {
        lastElevGpsPoint = { lat, lon, time: now };
      }
      renderElevationUI();
      return;
    }

    if (hasGoodAccuracy && isMoving) {
      if (lastElevGpsPoint) {
        const segmentM = haversineMeters(
          lastElevGpsPoint.lat,
          lastElevGpsPoint.lon,
          lat,
          lon
        );
        const dtSec = Math.max(0.1, (now - lastElevGpsPoint.time) / 1000);
        const impliedSpeedMs = segmentM / dtSec;

        if (
          segmentM >= ELEV_MIN_POINT_DIST_M &&
          impliedSpeedMs <= ELEV_MAX_SEGMENT_SPEED_MS
        ) {
          elevationCumDistM += segmentM;
          lastElevGpsPoint = { lat, lon, time: now };
          elevationPoints.push({
            dist: elevationCumDistM,
            distanceKm: elevationCumDistM / 1000,
            alt: smoothedAltitude,
            speed: speedKmh,
            time: now
          });

          // Son 50–250 m penceresinden yumuşatılmış yol eğimi (%) hesapla
          let refPt = null;
          for (let i = elevationPoints.length - 2; i >= 0; i--) {
            const dDist = elevationCumDistM - elevationPoints[i].dist;
            if (dDist >= ELEV_GRADE_WINDOW_MIN_M) {
              if (dDist <= ELEV_GRADE_WINDOW_MAX_M) {
                refPt = elevationPoints[i];
              }
              break;
            }
          }

          if (refPt) {
            const dDist = elevationCumDistM - refPt.dist;
            const dAlt = smoothedAltitude - refPt.alt;
            const rawGrade = Math.max(
              -ELEV_GRADE_CLAMP,
              Math.min(ELEV_GRADE_CLAMP, (dAlt / dDist) * 100)
            );
            smoothedGradePercent =
              smoothedGradePercent === null
                ? rawGrade
                : smoothedGradePercent * 0.65 + rawGrade * 0.35;
          }
        }
      } else {
        lastElevGpsPoint = { lat, lon, time: now };
      }
    } else {
      // Dururken GPS sapmasını mesafe olarak eklememek için referans noktasını sıfırla
      lastElevGpsPoint = null;
    }

    renderElevationUI();
  }

  function resetElevationProfile() {
    elevationPoints = [];
    elevationCumDistM = 0;
    lastElevGpsPoint = null;
    smoothedAltitude = null;
    startAltitude = null;
    smoothedGradePercent = null;
    fsScrubActive = false;
    fsRenderedPoints = [];
    renderElevationUI();
  }

  function openElevationModal() {
    if (!elevModalEl) return;
    elevModalOpen = true;
    elevModalEl.hidden = false;
    requestAnimationFrame(() => {
      renderElevationUI();
    });
  }

  function closeElevationModal() {
    if (!elevModalEl) return;
    elevModalOpen = false;
    elevModalEl.hidden = true;
  }

  function openElevationFullscreen(archiveTrip = null) {
    if (!elevFsPageEl || elevFsOpen) return;

    inspectedTrip = archiveTrip || null;
    elevFsOpen = true;
    fsScrubActive = false;
    elevFsPageEl.classList.add('is-open');
    elevFsPageEl.setAttribute('aria-hidden', 'false');

    try {
      window.history.pushState({ telemetrixView: 'elevation-fs' }, '');
      elevFsHistoryPushed = true;
    } catch (_) {
      elevFsHistoryPushed = false;
    }

    requestAnimationFrame(() => {
      renderElevationUI();
    });
  }

  function closeElevationFullscreen(fromPopState = false) {
    if (!elevFsPageEl || !elevFsOpen) return;

    const wasInspectingArchive = Boolean(inspectedTrip);
    inspectedTrip = null;
    elevFsOpen = false;
    fsScrubActive = false;
    elevFsPageEl.classList.remove('is-open');
    elevFsPageEl.setAttribute('aria-hidden', 'true');

    if (!fromPopState && elevFsHistoryPushed) {
      elevFsHistoryPushed = false;
      try {
        window.history.back();
      } catch (_) {
        // Sessizce geç
      }
    } else if (fromPopState) {
      elevFsHistoryPushed = false;
    }

    if (elevModalOpen && !wasInspectingArchive) {
      requestAnimationFrame(() => {
        renderElevationUI();
      });
    }
  }

  function setupElevationProfile() {
    if (elevCardEl) {
      elevCardEl.addEventListener('click', openElevationModal);
      elevCardEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openElevationModal();
        }
      });
    }

    if (btnCloseElevModal) {
      btnCloseElevModal.addEventListener('click', closeElevationModal);
    }

    if (elevModalEl) {
      elevModalEl.addEventListener('click', (e) => {
        if (e.target === elevModalEl) {
          closeElevationModal();
        }
      });
    }

    if (elevModalWrapEl) {
      elevModalWrapEl.addEventListener('click', () => openElevationFullscreen(null));
      elevModalWrapEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openElevationFullscreen(null);
        }
      });
    }

    if (btnElevFsBack) {
      btnElevFsBack.addEventListener('click', () =>
        closeElevationFullscreen(false)
      );
    }

    // Tam ekran grafik etkileşimli imleç (dokunma ve fare)
    if (elevFsWrapEl) {
      let pointerDown = false;

      elevFsWrapEl.addEventListener('pointerdown', (e) => {
        pointerDown = true;
        try {
          elevFsWrapEl.setPointerCapture(e.pointerId);
        } catch (_) {
          // Desteklenmeyen ortamda sessizce geç
        }
        scrubFsAtClientX(e.clientX);
      });

      elevFsWrapEl.addEventListener('pointermove', (e) => {
        if (pointerDown || e.pointerType === 'mouse') {
          scrubFsAtClientX(e.clientX);
        }
      });

      const endScrub = () => {
        pointerDown = false;
        hideFsCrosshair();
      };

      elevFsWrapEl.addEventListener('pointerup', endScrub);
      elevFsWrapEl.addEventListener('pointercancel', endScrub);
      elevFsWrapEl.addEventListener('pointerleave', endScrub);

      elevFsWrapEl.addEventListener(
        'touchstart',
        (e) => {
          if (e.touches && e.touches.length > 0) {
            scrubFsAtClientX(e.touches[0].clientX);
          }
        },
        { passive: true }
      );

      elevFsWrapEl.addEventListener(
        'touchmove',
        (e) => {
          if (e.touches && e.touches.length > 0) {
            e.preventDefault();
            scrubFsAtClientX(e.touches[0].clientX);
          }
        },
        { passive: false }
      );

      elevFsWrapEl.addEventListener('touchend', endScrub, { passive: true });
      elevFsWrapEl.addEventListener('touchcancel', endScrub, { passive: true });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (elevFsOpen) {
          closeElevationFullscreen(false);
        } else if (elevModalOpen) {
          closeElevationModal();
        }
      }
    });

    window.addEventListener('resize', () => {
      renderElevationUI();
    });

    renderElevationUI();
  }

  // ===== Oturum GPS İz Kaydı, Yolculuk Günlüğü & GPX 1.1 =====
  function formatDurationHMS(elapsedSeconds) {
    const total = Math.max(0, Math.floor(elapsedSeconds));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
  }

  function formatDateTR(epochMs) {
    const d = new Date(epochMs);
    return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()} - ${pad2(
      d.getHours()
    )}:${pad2(d.getMinutes())}`;
  }

  function getActiveSessionStats() {
    const now = Date.now();
    const durationSec =
      activeSessionStartTime !== null
        ? Math.max(0, Math.floor((now - activeSessionStartTime) / 1000))
        : 0;
    const distanceKm = activeSessionDistanceM / 1000;
    const avgSpeedKmh =
      durationSec >= 1 && distanceKm > 0
        ? Math.round(distanceKm / (durationSec / 3600))
        : 0;

    return {
      distanceKm,
      durationSec,
      avgSpeedKmh,
      maxSpeedKmh: activeSessionMaxSpeedKmh,
      totalClimbM: Math.round(activeSessionTotalClimbM),
      pointCount: activeSessionPoints.length
    };
  }

  function updateActiveSession(lat, lon, rawSpeedKmh, speedKmh, accuracy) {
    const hasGoodAccuracy =
      typeof accuracy === 'number' &&
      Number.isFinite(accuracy) &&
      accuracy < TRIP_MAX_ACCURACY_M;
    const isMoving = rawSpeedKmh > SPEED_MIN_KMH;
    const now = Date.now();

    if (!hasGoodAccuracy || !isMoving) {
      lastSessionGpsPoint = null;
      return;
    }

    if (speedKmh > activeSessionMaxSpeedKmh) {
      activeSessionMaxSpeedKmh = speedKmh;
    }

    const altVal =
      smoothedAltitude !== null && Number.isFinite(smoothedAltitude)
        ? Math.round(smoothedAltitude * 10) / 10
        : null;

    if (activeSessionPoints.length === 0) {
      activeSessionStartTime = now;
      lastSessionGpsPoint = { lat, lon, time: now };
      if (altVal !== null) {
        activeSessionClimbAnchorAlt = smoothedAltitude;
      }
      activeSessionPoints.push({
        lat: Number(lat.toFixed(6)),
        lon: Number(lon.toFixed(6)),
        alt: altVal,
        speed: speedKmh,
        time: now,
        dist: 0
      });
      if (tripsPageOpen) updateLiveSessionSummary();
      return;
    }

    if (!lastSessionGpsPoint) {
      lastSessionGpsPoint = { lat, lon, time: now };
      return;
    }

    const segmentM = haversineMeters(
      lastSessionGpsPoint.lat,
      lastSessionGpsPoint.lon,
      lat,
      lon
    );
    const dtSec = Math.max(0.1, (now - lastSessionGpsPoint.time) / 1000);
    const impliedSpeedMs = segmentM / dtSec;

    if (
      segmentM >= SESSION_MIN_POINT_DIST_M &&
      impliedSpeedMs <= ELEV_MAX_SEGMENT_SPEED_MS
    ) {
      activeSessionDistanceM += segmentM;
      lastSessionGpsPoint = { lat, lon, time: now };

      if (smoothedAltitude !== null && Number.isFinite(smoothedAltitude)) {
        if (activeSessionClimbAnchorAlt === null) {
          activeSessionClimbAnchorAlt = smoothedAltitude;
        } else {
          const dAlt = smoothedAltitude - activeSessionClimbAnchorAlt;
          if (dAlt >= SESSION_CLIMB_HYSTERESIS_M) {
            activeSessionTotalClimbM += dAlt;
            activeSessionClimbAnchorAlt = smoothedAltitude;
          } else if (dAlt <= -SESSION_CLIMB_HYSTERESIS_M) {
            activeSessionClimbAnchorAlt = smoothedAltitude;
          }
        }
      }

      activeSessionPoints.push({
        lat: Number(lat.toFixed(6)),
        lon: Number(lon.toFixed(6)),
        alt: altVal,
        speed: speedKmh,
        time: now,
        dist: Math.round(activeSessionDistanceM * 10) / 10
      });

      if (tripsPageOpen) updateLiveSessionSummary();
    }
  }

  function resetActiveSession() {
    activeSessionPoints = [];
    activeSessionDistanceM = 0;
    activeSessionStartTime = null;
    activeSessionMaxSpeedKmh = 0;
    activeSessionTotalClimbM = 0;
    activeSessionClimbAnchorAlt = null;
    lastSessionGpsPoint = null;
    if (tripsPageOpen) updateLiveSessionSummary();
  }

  function compactTripPoints(points, maxCount) {
    if (points.length <= maxCount) return points.slice();
    const result = [points[0]];
    const step = (points.length - 2) / (maxCount - 2);
    for (let i = 1; i < maxCount - 1; i++) {
      result.push(points[Math.round(i * step)]);
    }
    result.push(points[points.length - 1]);
    return result;
  }

  function loadSavedTrips() {
    try {
      const raw = window.localStorage.getItem(TRIPS_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function persistSavedTrips() {
    try {
      window.localStorage.setItem(TRIPS_STORAGE_KEY, JSON.stringify(savedTrips));
      return true;
    } catch (_) {
      showTripsFeedback(
        'Depolama alanı dolu. Yeni kayıt için eski yolculuklardan birini silin.'
      );
      return false;
    }
  }

  function showTripsFeedback(message) {
    if (!tripsFeedbackEl) return;
    tripsFeedbackEl.textContent = message;
    tripsFeedbackEl.hidden = false;
    if (tripsFeedbackTimer) clearTimeout(tripsFeedbackTimer);
    tripsFeedbackTimer = setTimeout(() => {
      tripsFeedbackEl.hidden = true;
    }, 3800);
  }

  function updateLiveSessionSummary() {
    if (!tpLiveSummaryEl) return;
    const st = getActiveSessionStats();
    tpLiveSummaryEl.textContent = `Canlı oturum: ${st.distanceKm.toFixed(
      1
    )} km · ${formatDurationHMS(st.durationSec)} · ${st.pointCount} nokta`;
  }

  function renderRouteTraceSvg(svgEl, wrapEl, points) {
    if (!svgEl || !wrapEl) return;

    const width = Math.max(120, Math.round(wrapEl.clientWidth) || 180);
    const height = Math.max(80, Math.round(wrapEl.clientHeight) || 112);
    svgEl.setAttribute('viewBox', `0 0 ${width} ${height}`);

    const validPts = Array.isArray(points)
      ? points.filter(
          (p) =>
            p &&
            typeof p.lat === 'number' &&
            typeof p.lon === 'number' &&
            Number.isFinite(p.lat) &&
            Number.isFinite(p.lon)
        )
      : [];

    if (validPts.length === 0) {
      svgEl.innerHTML = '';
      return;
    }

    const sampled = compactTripPoints(validPts, 220);

    let sumLat = 0;
    for (const p of sampled) sumLat += p.lat;
    const avgLat = sumLat / sampled.length;
    const cosLat = Math.max(0.05, Math.cos((avgLat * Math.PI) / 180));

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    const projected = sampled.map((p) => {
      const x = p.lon * cosLat;
      const y = -p.lat; // Kuzey yukarı
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      return { x, y };
    });

    const pad = 14;
    const plotW = Math.max(10, width - pad * 2);
    const plotH = Math.max(10, height - pad * 2);
    const spanX = maxX - minX;
    const spanY = maxY - minY;

    let mapped;
    if (spanX <= 0 && spanY <= 0) {
      mapped = projected.map(() => ({ x: width / 2, y: height / 2 }));
    } else {
      const scale = Math.min(
        spanX > 0 ? plotW / spanX : Infinity,
        spanY > 0 ? plotH / spanY : Infinity
      );
      const drawnW = spanX * scale;
      const drawnH = spanY * scale;
      const offsetX = pad + (plotW - drawnW) / 2;
      const offsetY = pad + (plotH - drawnH) / 2;

      mapped = projected.map((p) => ({
        x: offsetX + (p.x - minX) * scale,
        y: offsetY + (p.y - minY) * scale
      }));
    }

    const startPt = mapped[0];
    const endPt = mapped[mapped.length - 1];
    const pathD = mapped
      .map(
        (p, idx) =>
          `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`
      )
      .join(' ');

    svgEl.innerHTML =
      `<path class="tp-route-path" d="${pathD}" />` +
      `<circle class="tp-route-start" cx="${startPt.x.toFixed(1)}" cy="${startPt.y.toFixed(1)}" r="4" />` +
      `<circle class="tp-route-end" cx="${endPt.x.toFixed(1)}" cy="${endPt.y.toFixed(1)}" r="4.2" />`;
  }

  function extractTripElevationSeries(trip) {
    if (!trip || !Array.isArray(trip.points)) {
      return { elevPoints: [], startAlt: null };
    }
    const elevPoints = [];
    for (const p of trip.points) {
      if (p && typeof p.alt === 'number' && Number.isFinite(p.alt)) {
        const distM = typeof p.dist === 'number' && Number.isFinite(p.dist) ? p.dist : 0;
        elevPoints.push({
          dist: distM,
          distanceKm: distM / 1000,
          alt: p.alt,
          speed: typeof p.speed === 'number' && Number.isFinite(p.speed) ? p.speed : 0,
          time: p.time
        });
      }
    }
    const startAlt =
      elevPoints.length > 0 ? Math.round(elevPoints[0].alt) : null;
    return { elevPoints, startAlt };
  }

  function getSelectedTrip() {
    if (!selectedTripId) return null;
    return savedTrips.find((t) => t.id === selectedTripId) || null;
  }

  function renderSelectedTripCard() {
    if (!tripDetailCardEl) return;

    const trip = getSelectedTrip();
    if (!trip) {
      tripDetailCardEl.hidden = true;
      return;
    }

    tripDetailCardEl.hidden = false;
    if (tripDetailNameEl) tripDetailNameEl.textContent = trip.name;
    if (tripDetailDateEl) tripDetailDateEl.textContent = formatDateTR(trip.savedAt);
    if (tripDetailDurationEl) {
      tripDetailDurationEl.textContent = formatDurationHMS(trip.durationSec || 0);
    }
    if (tripDetailDistanceEl) {
      tripDetailDistanceEl.textContent = `${(trip.distanceKm || 0).toFixed(1)} km`;
    }
    if (tripDetailClimbEl) {
      tripDetailClimbEl.textContent = `+${Math.round(trip.totalClimbM || 0)} m`;
    }
    if (tripDetailAvgEl) {
      tripDetailAvgEl.textContent = `${Math.round(trip.avgSpeedKmh || 0)} km/s`;
    }
    if (tripDetailMaxEl) {
      tripDetailMaxEl.textContent = `${Math.round(trip.maxSpeedKmh || 0)} km/s`;
    }

    renderRouteTraceSvg(tripRouteSvgEl, tripRouteWrapEl, trip.points);

    const { elevPoints, startAlt } = extractTripElevationSeries(trip);
    renderElevationSvg(
      tripElevSvgEl,
      tripElevWrapEl,
      'trip-card',
      elevPoints,
      startAlt
    );

    if (btnTripInspect) {
      btnTripInspect.disabled = elevPoints.length === 0;
    }
  }

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function escapeXml(text) {
    return escapeHtml(text).replace(/'/g, '&apos;');
  }

  function renderTripsPage() {
    if (tripsCountBadgeEl) {
      tripsCountBadgeEl.textContent = `${savedTrips.length} kayıt`;
    }

    updateLiveSessionSummary();

    if (savedTrips.length > 0 && !getSelectedTrip()) {
      selectedTripId = savedTrips[0].id;
    } else if (savedTrips.length === 0) {
      selectedTripId = null;
    }

    renderSelectedTripCard();

    if (!tripsListEl) return;

    if (savedTrips.length === 0) {
      tripsListEl.innerHTML =
        '<div class="tp-empty-state">Henüz kaydedilmiş yolculuk yok. Aktif sürüşünüzü yukarıdaki butondan kaydedebilirsiniz.</div>';
      return;
    }

    tripsListEl.innerHTML = savedTrips
      .map((trip) => {
        const selectedClass = trip.id === selectedTripId ? ' is-selected' : '';
        return (
          `<button type="button" class="tp-list-item${selectedClass}" data-trip-id="${escapeHtml(trip.id)}">` +
            `<div class="tp-list-main">` +
              `<span class="tp-list-name">${escapeHtml(trip.name)}</span>` +
              `<span class="tp-list-meta">${escapeHtml(formatDateTR(trip.savedAt))} · Maks ${Math.round(trip.maxSpeedKmh || 0)} km/s</span>` +
            `</div>` +
            `<div class="tp-list-right">` +
              `<span class="tp-list-dist">${(trip.distanceKm || 0).toFixed(1)} km</span>` +
              `<span class="tp-list-dur">${formatDurationHMS(trip.durationSec || 0)}</span>` +
            `</div>` +
          `</button>`
        );
      })
      .join('');
  }

  function exportTripAsGpx(trip) {
    if (!trip || !Array.isArray(trip.points) || trip.points.length === 0) {
      showTripsFeedback('GPX oluşturmak için bu kayıtta GPS noktası bulunamadı.');
      return;
    }

    const safeTitle = escapeXml(trip.name || 'Telemetrix Surusu');
    const metaTime = new Date(trip.savedAt || Date.now()).toISOString();

    const trkpts = trip.points
      .map((pt) => {
        const eleTag =
          typeof pt.alt === 'number' && Number.isFinite(pt.alt)
            ? `<ele>${pt.alt.toFixed(1)}</ele>`
            : '';
        const timeTag = Number.isFinite(pt.time)
          ? `<time>${new Date(pt.time).toISOString()}</time>`
          : '';
        return `      <trkpt lat="${pt.lat.toFixed(6)}" lon="${pt.lon.toFixed(6)}">${eleTag}${timeTag}</trkpt>`;
      })
      .join('\n');

    const gpxXml =
      `<?xml version="1.0" encoding="UTF-8"?>\n` +
      `<gpx version="1.1" creator="Telemetrix" xmlns="http://www.topografix.com/GPX/1/1">\n` +
      `  <metadata>\n` +
      `    <name>${safeTitle}</name>\n` +
      `    <time>${metaTime}</time>\n` +
      `  </metadata>\n` +
      `  <trk>\n` +
      `    <name>${safeTitle}</name>\n` +
      `    <trkseg>\n` +
      `${trkpts}\n` +
      `    </trkseg>\n` +
      `  </trk>\n` +
      `</gpx>\n`;

    const fileBase = (trip.name || 'telemetrix-surusu')
      .trim()
      .replace(/[\\/:*?"<>|]+/g, '')
      .replace(/\s+/g, '-')
      .slice(0, 60) || 'telemetrix-surusu';

    const blob = new Blob([gpxXml], { type: 'application/gpx+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${fileBase}.gpx`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1500);

    showTripsFeedback(`${fileBase}.gpx indirildi.`);
  }

  function openSaveTripModal() {
    if (activeSessionPoints.length < 2) {
      showTripsFeedback(
        'Kaydetmek için aktif sürüşte en az 2 GPS hareket noktası gerekli.'
      );
      return;
    }

    const st = getActiveSessionStats();
    const defaultName = `${formatDateTR(Date.now())} Sürüşü`;
    if (saveTripModalSubEl) {
      saveTripModalSubEl.textContent = `${st.distanceKm.toFixed(1)} km · ${formatDurationHMS(
        st.durationSec
      )} · +${st.totalClimbM} m · Maks ${st.maxSpeedKmh} km/s`;
    }
    if (saveTripNameInputEl) {
      saveTripNameInputEl.value = defaultName;
    }
    if (saveTripModalEl) {
      saveTripModalEl.hidden = false;
      requestAnimationFrame(() => {
        if (saveTripNameInputEl) {
          saveTripNameInputEl.focus();
          saveTripNameInputEl.select();
        }
      });
    }
  }

  function closeSaveTripModal() {
    if (saveTripModalEl) saveTripModalEl.hidden = true;
  }

  function confirmSaveTrip() {
    if (activeSessionPoints.length < 2) {
      closeSaveTripModal();
      showTripsFeedback('Kaydedilecek yeterli GPS noktası yok.');
      return;
    }

    const rawName = saveTripNameInputEl ? saveTripNameInputEl.value.trim() : '';
    const tripName = rawName || `${formatDateTR(Date.now())} Sürüşü`;
    const st = getActiveSessionStats();
    const savedAt = Date.now();

    const newTrip = {
      id: `trip_${savedAt}_${Math.random().toString(36).slice(2, 7)}`,
      name: tripName,
      savedAt,
      distanceKm: Number(st.distanceKm.toFixed(2)),
      durationSec: st.durationSec,
      avgSpeedKmh: st.avgSpeedKmh,
      maxSpeedKmh: st.maxSpeedKmh,
      totalClimbM: st.totalClimbM,
      points: compactTripPoints(activeSessionPoints, SAVED_TRIP_MAX_POINTS)
    };

    savedTrips.unshift(newTrip);
    if (persistSavedTrips()) {
      selectedTripId = newTrip.id;
      closeSaveTripModal();
      renderTripsPage();
      showTripsFeedback(`"${tripName}" yolculuk günlüğüne kaydedildi.`);
    } else {
      savedTrips.shift();
      closeSaveTripModal();
    }
  }

  function openDeleteTripModal() {
    const trip = getSelectedTrip();
    if (!trip || !deleteTripModalEl) return;
    if (deleteTripModalSubEl) {
      deleteTripModalSubEl.textContent = `"${trip.name}" kaydı kalıcı olarak silinecek.`;
    }
    deleteTripModalEl.hidden = false;
  }

  function closeDeleteTripModal() {
    if (deleteTripModalEl) deleteTripModalEl.hidden = true;
  }

  function confirmDeleteTrip() {
    const trip = getSelectedTrip();
    if (!trip) {
      closeDeleteTripModal();
      return;
    }
    const deletedName = trip.name;
    savedTrips = savedTrips.filter((t) => t.id !== trip.id);
    selectedTripId = savedTrips.length > 0 ? savedTrips[0].id : null;
    persistSavedTrips();
    closeDeleteTripModal();
    renderTripsPage();
    showTripsFeedback(`"${deletedName}" silindi.`);
  }

  function openTripsPage() {
    if (!tripsPageEl || tripsPageOpen) return;

    if (elevModalOpen) closeElevationModal();
    if (weatherPageOpen) closeWeatherPage(false);

    tripsPageOpen = true;
    tripsPageEl.classList.add('is-open');
    tripsPageEl.setAttribute('aria-hidden', 'false');

    try {
      window.history.pushState({ telemetrixView: 'trips' }, '');
      tripsHistoryPushed = true;
    } catch (_) {
      tripsHistoryPushed = false;
    }

    requestAnimationFrame(() => {
      renderTripsPage();
    });
  }

  function closeTripsPage(fromPopState = false) {
    if (!tripsPageEl || !tripsPageOpen) return;

    closeSaveTripModal();
    closeDeleteTripModal();

    tripsPageOpen = false;
    tripsPageEl.classList.remove('is-open');
    tripsPageEl.setAttribute('aria-hidden', 'true');

    if (!fromPopState && tripsHistoryPushed) {
      tripsHistoryPushed = false;
      try {
        window.history.back();
      } catch (_) {
        // Sessizce geç
      }
    } else if (fromPopState) {
      tripsHistoryPushed = false;
    }
  }

  function setupTripsPage() {
    savedTrips = loadSavedTrips();
    if (savedTrips.length > 0) {
      selectedTripId = savedTrips[0].id;
    }

    if (btnTrips) {
      btnTrips.addEventListener('click', openTripsPage);
    }

    if (btnTripsBack) {
      btnTripsBack.addEventListener('click', () => closeTripsPage(false));
    }

    if (btnOpenSaveTrip) {
      btnOpenSaveTrip.addEventListener('click', openSaveTripModal);
    }

    if (btnCancelSaveTrip) {
      btnCancelSaveTrip.addEventListener('click', closeSaveTripModal);
    }

    if (btnConfirmSaveTrip) {
      btnConfirmSaveTrip.addEventListener('click', confirmSaveTrip);
    }

    if (saveTripNameInputEl) {
      saveTripNameInputEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          confirmSaveTrip();
        }
      });
    }

    if (saveTripModalEl) {
      saveTripModalEl.addEventListener('click', (e) => {
        if (e.target === saveTripModalEl) closeSaveTripModal();
      });
    }

    if (btnTripGpx) {
      btnTripGpx.addEventListener('click', () => {
        const trip = getSelectedTrip();
        if (trip) exportTripAsGpx(trip);
      });
    }

    if (btnTripInspect) {
      btnTripInspect.addEventListener('click', () => {
        const trip = getSelectedTrip();
        if (!trip) return;
        const { elevPoints, startAlt } = extractTripElevationSeries(trip);
        if (elevPoints.length === 0) {
          showTripsFeedback('Bu yolculukta incelenecek rakım verisi yok.');
          return;
        }
        openElevationFullscreen({
          name: trip.name,
          elevPoints,
          startAlt
        });
      });
    }

    if (btnTripDelete) {
      btnTripDelete.addEventListener('click', openDeleteTripModal);
    }

    if (btnCancelDeleteTrip) {
      btnCancelDeleteTrip.addEventListener('click', closeDeleteTripModal);
    }

    if (btnConfirmDeleteTrip) {
      btnConfirmDeleteTrip.addEventListener('click', confirmDeleteTrip);
    }

    if (deleteTripModalEl) {
      deleteTripModalEl.addEventListener('click', (e) => {
        if (e.target === deleteTripModalEl) closeDeleteTripModal();
      });
    }

    if (tripsListEl) {
      tripsListEl.addEventListener('click', (e) => {
        const item = e.target.closest('.tp-list-item');
        if (!item) return;
        const id = item.dataset.tripId;
        if (!id || id === selectedTripId) return;
        selectedTripId = id;
        renderTripsPage();
        if (tripsContentEl) {
          tripsContentEl.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (saveTripModalEl && !saveTripModalEl.hidden) {
        closeSaveTripModal();
      } else if (deleteTripModalEl && !deleteTripModalEl.hidden) {
        closeDeleteTripModal();
      } else if (tripsPageOpen && !elevFsOpen) {
        closeTripsPage(false);
      }
    });

    window.addEventListener('resize', () => {
      if (tripsPageOpen) renderSelectedTripCard();
    });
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
    tripMaxSpeedEl.textContent = String(tripMaxSpeedKmh);
    tripMaxAltitudeEl.textContent =
      tripMaxAltitude !== null ? String(tripMaxAltitude) : '--';
    tripMinAltitudeEl.textContent =
      tripMinAltitude !== null ? String(tripMinAltitude) : '--';

    if (tripStartTime === null) {
      tripDurationEl.textContent = '00:00';
      return;
    }

    const elapsedSec = Math.max(0, (Date.now() - tripStartTime) / 1000);
    tripDurationEl.textContent = formatTripDuration(elapsedSec);
  }

  function updateTripFromPosition(rawSpeedMs, speedKmh, accuracy, roundedAltitude) {
    const rawSpeedKmh =
      typeof rawSpeedMs === 'number' && Number.isFinite(rawSpeedMs) && rawSpeedMs >= 0
        ? rawSpeedMs * 3.6
        : 0;
    const hasGoodAccuracy =
      typeof accuracy === 'number' &&
      Number.isFinite(accuracy) &&
      accuracy < TRIP_MAX_ACCURACY_M;
    const isMoving = rawSpeedKmh > SPEED_MIN_KMH;

    if (hasGoodAccuracy && isMoving) {
      if (tripStartTime === null) {
        tripStartTime = Date.now();
      }

      if (speedKmh > tripMaxSpeedKmh) {
        tripMaxSpeedKmh = speedKmh;
      }
    }

    if (roundedAltitude !== null) {
      if (tripMaxAltitude === null || roundedAltitude > tripMaxAltitude) {
        tripMaxAltitude = roundedAltitude;
      }
      if (tripMinAltitude === null || roundedAltitude < tripMinAltitude) {
        tripMinAltitude = roundedAltitude;
      }
    }

    renderTripMetrics();
  }

  function resetTrip() {
    tripMaxSpeedKmh = 0;
    tripMaxAltitude = null;
    tripMinAltitude = null;
    tripStartTime = null;
    renderTripMetrics();
    resetElevationProfile();
    resetActiveSession();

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
      if (tripsPageOpen && activeSessionStartTime !== null) {
        updateLiveSessionSummary();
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

    // Rakım (yumuşatılmış rakım filtresi)
    const roundedAltitude = updateSmoothedAltitude(altitude);
    altitudeValueEl.textContent = formatAltitude(roundedAltitude);

    // Yol bilgisayarı (Trip) güncelleme
    updateTripFromPosition(speed, speedKmh, accuracy, roundedAltitude);

    // Canlı tırmanış / iniş profili güncelleme
    updateElevationProfile(
      latitude,
      longitude,
      lastRawSpeedKmh,
      speedKmh,
      accuracy,
      roundedAltitude
    );

    // Oturum GPS izi ve istatistik güncelleme
    updateActiveSession(latitude, longitude, lastRawSpeedKmh, speedKmh, accuracy);

    // Gizli buzlanma & geçit uyarısı güncelleme
    updateIceWarning();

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
      if (weatherPageOpen) renderWeatherPage();
    });

    window.addEventListener('online', () => {
      updateOnlineIndicator(false);
      if (weatherPageOpen) renderWeatherPage();
      if (lastCoords) {
        maybeUpdateLocationName(lastCoords.lat, lastCoords.lon, true);
        maybeUpdateWeather(lastCoords.lat, lastCoords.lon, !lastKnownWeather);
      }
    });

    btnRetryGps.addEventListener('click', startGpsWatch);
    btnResetTrip.addEventListener('click', resetTrip);

    window.addEventListener('popstate', () => {
      if (elevFsOpen) {
        closeElevationFullscreen(true);
      } else if (tripsPageOpen) {
        closeTripsPage(true);
      } else if (weatherPageOpen) {
        closeWeatherPage(true);
      }
    });

    setupThemeSwitcher();
    initSpeedGauge();
    setupElevationProfile();
    setupTripsPage();
    setupWeatherPage();
    startClockAndTripTicker();
    setupWakeLock();
    setupFullscreen();
    setupPerfMode();
    registerServiceWorker();
    startGpsWatch();
  }

  init();
})();
