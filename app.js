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
  const ACTIVE_SESSION_STORAGE_KEY = 'telemetrix_active_session';
  const SESSION_BACKUP_INTERVAL_MS = 3000; // Her 3 saniyede bir aktif oturum yedekleme
  const NAV_VOICE_STORAGE_KEY = 'telemetrix_nav_voice';
  const NAV_HEADING_UP_STORAGE_KEY = 'telemetrix_nav_heading_up';
  const NAV_25D_STORAGE_KEY = 'telemetrix_is_25d';
  const NAV_HEADING_MIN_SPEED_KMH = 3; // 3 km/s altında haritayı döndürme
  const NAV_HEADING_MIN_DIST_M = 6; // Bearing hesabı için minimum 6 m hareket
  const NAV_HEADING_DEADBAND_DEG = 4; // 4 dereceden küçük mikro sapmaları yok say
  const NAV_STEP_ARRIVE_M = 35; // Manevra geçiş mesafesi
  const NAV_JUNCTION_ZOOM_DIST_M = 180; // Kavşak yakınlaştırma mesafesi (< 180 m -> zoom 17.8)
  const NAV_ZOOM_DEBOUNCE_MS = 2500; // Hız dalgalanmalarına karşı 2.5 sn zoom yumuşatma eşiği
  const NAV_OFF_ROUTE_M = 60; // Rotadan sapma eşiği
  const NAV_REROUTE_COOLDOWN_MS = 10000; // Yeniden rotalama bekleme süresi (10 sn)
  const NAV_SEARCH_DEBOUNCE_MS = 350; // Yer arama gecikmesi (350 ms)
  const CORRIDOR_RADIUS_M = 1500; // Rota koridoru tarama yarıçapı (1500 m)
  const CORRIDOR_MAX_SAMPLE_PTS = 30; // Overpass için en fazla 30 örnek nokta
  const OVERPASS_PRIMARY_URL = 'https://overpass-api.de/api/interpreter';
  const OVERPASS_FALLBACK_URL = 'https://overpass.kumi.systems/api/interpreter';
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
  const btnNav = document.getElementById('nav-btn');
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
  const navMiniBannerEl = document.getElementById('nav-mini-banner');
  const navMiniIconEl = document.getElementById('nav-mini-icon');
  const navMiniDistEl = document.getElementById('nav-mini-dist');
  const navMiniTextEl = document.getElementById('nav-mini-text');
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
  const btnTripsOpenGpx = document.getElementById('btn-trips-open-gpx');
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
  const btnTripOpenRoute = document.getElementById('btn-trip-open-route');
  const btnTripGpx = document.getElementById('btn-trip-gpx');
  const btnTripPng = document.getElementById('btn-trip-png');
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
  const navPageEl = document.getElementById('nav-page');
  const btnNavBack = document.getElementById('btn-nav-back');
  const navBackLabelEl = document.getElementById('nav-back-label');
  const navPageTitleEl = document.getElementById('nav-page-title');
  const btnNavOpenGpx = document.getElementById('btn-nav-open-gpx');
  const btnNavVoice = document.getElementById('nav-voice-btn');
  const navVoiceIconEl = document.getElementById('nav-voice-icon');
  const replayScorecardEl = document.getElementById('replay-scorecard');
  const btnReplayScorecardToggle = document.getElementById('btn-replay-scorecard-toggle');
  const replayTripTitleEl = document.getElementById('replay-trip-title');
  const rpScDistEl = document.getElementById('rp-sc-dist');
  const rpScTimeEl = document.getElementById('rp-sc-time');
  const rpScAvgEl = document.getElementById('rp-sc-avg');
  const rpScMaxEl = document.getElementById('rp-sc-max');
  const rpScEleEl = document.getElementById('rp-sc-ele');
  const navSearchCardEl = document.getElementById('nav-search-card');
  const navStartInputEl = document.getElementById('nav-start-input');
  const btnNavUseGps = document.getElementById('nav-use-gps-btn');
  const btnNavSwap = document.getElementById('nav-swap-btn');
  const navDestInputEl = document.getElementById('nav-dest-input');
  const btnNavClearSearch = document.getElementById('btn-nav-clear-search');
  const navSearchResultsEl = document.getElementById('nav-search-results');
  const navTurnCardEl = document.getElementById('nav-turn-card');
  const navTurnSvgEl = document.getElementById('nav-turn-svg');
  const navTurnPrimaryEl = document.getElementById('nav-turn-primary');
  const navTurnRoadEl = document.getElementById('nav-turn-road');
  const navMapEl = document.getElementById('nav-map');
  const mapHorizonVignetteEl = document.getElementById('map-horizon-vignette');
  const navMapStatusEl = document.getElementById('nav-map-status');
  const btnNavCorridor = document.getElementById('nav-corridor-btn');
  const corridorFilterBarEl = document.getElementById('corridor-filter-bar');
  const btnCorridorClose = document.getElementById('btn-corridor-close');
  const corridorPoiStripEl = document.getElementById('corridor-poi-strip');
  const corridorPoiCardEl = document.getElementById('corridor-poi-card');
  const poiCardCatEl = document.getElementById('poi-card-cat');
  const poiCardNameEl = document.getElementById('poi-card-name');
  const poiCardDistEl = document.getElementById('poi-card-dist');
  const poiCardBadgesEl = document.getElementById('poi-card-badges');
  const poiCardNoteEl = document.getElementById('poi-card-note');
  const btnPoiCardClose = document.getElementById('btn-poi-card-close');
  const btnPoiAddWaypoint = document.getElementById('btn-poi-add-waypoint');
  const btnPoiOpenGmaps = document.getElementById('btn-poi-open-gmaps');
  const btnNavRecenter = document.getElementById('nav-recenter-btn');
  const btnNavPerspective = document.getElementById('nav-perspective-btn');
  const navPerspectiveLabelEl = document.getElementById('nav-perspective-label');
  const btnNavHeading = document.getElementById('nav-heading-btn');
  const navHeadingNeedleEl = document.getElementById('nav-heading-needle');
  const navHeadingLabelEl = document.getElementById('nav-heading-label');
  const navSpeedBadgeEl = document.getElementById('nav-speed-badge');
  const navSpeedValEl = document.getElementById('nav-speed-val');
  const navBottomPanelEl = document.getElementById('nav-bottom-panel');
  const navWaypointBarEl = document.getElementById('nav-waypoint-bar');
  const navWaypointTextEl = document.getElementById('nav-waypoint-text');
  const btnNavRemoveWaypoint = document.getElementById('btn-nav-remove-waypoint');
  const navRemDistEl = document.getElementById('nav-rem-dist');
  const navRemTimeEl = document.getElementById('nav-rem-time');
  const navEtaEl = document.getElementById('nav-eta');
  const btnNavStop = document.getElementById('btn-nav-stop');
  const replayPlayerEl = document.getElementById('replay-player');
  const rpCurTimeEl = document.getElementById('rp-cur-time');
  const rpCurSpeedEl = document.getElementById('rp-cur-speed');
  const rpCurEleEl = document.getElementById('rp-cur-ele');
  const rpCurDistEl = document.getElementById('rp-cur-dist');
  const replayChartWrapEl = document.getElementById('replay-chart-wrap');
  const replayChartSvgEl = document.getElementById('replay-chart-svg');
  const replaySliderEl = document.getElementById('replay-slider');
  const btnReplayPlay = document.getElementById('btn-replay-play');
  const replayPlayIconEl = document.getElementById('replay-play-icon');
  const btnReplaySpeed = document.getElementById('btn-replay-speed');
  const btnReplayPng = document.getElementById('btn-replay-png');
  const btnReplayGmaps = document.getElementById('btn-replay-gmaps');
  const btnReplayClose = document.getElementById('btn-replay-close');
  const gpxFileInputEl = document.getElementById('gpx-file-input');
  const routeLaunchModalEl = document.getElementById('route-launch-modal');
  const routeLaunchTitleEl = document.getElementById('route-launch-title');
  const routeLaunchSubEl = document.getElementById('route-launch-sub');
  const btnLaunchTelemetrix = document.getElementById('btn-launch-telemetrix');
  const btnLaunchGmaps = document.getElementById('btn-launch-gmaps');
  const btnCancelRouteLaunch = document.getElementById('btn-cancel-route-launch');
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

  // Uygulama İçi Navigasyon (Leaflet + Nominatim + OSRM) durumu
  let navPageOpen = false;
  let navHistoryPushed = false;
  let navVoiceEnabled = true;
  let navMap = null;
  let navTileLayer = null;
  let navVehicleMarker = null;
  let navStartMarker = null;
  let navWaypointMarker = null;
  let navDestMarker = null;
  let navRouteLine = null;
  let navRouteGlow = null;
  let isNavAutoFollow = true;
  let isHeadingUp = false;
  let is25DEnabled = true;
  let currentHeadingDeg = null;
  let smoothedHeadingDeg = null;
  let lastHeadingGpsPoint = null;
  let currentMapBearing = 0;
  let isProgrammaticMapMove = false;
  let navNextManeuverDistM = Infinity;
  let navAppliedZoom = null;
  let navPendingZoom = null;
  let navPendingZoomSince = 0;
  let navActive = false;
  let isCustomStart = false;
  let navCustomStart = null; // { lat, lon, name }
  let activeWaypoint = null; // { lat, lon, name, category }
  let navActiveField = 'dest'; // 'start' | 'dest'
  let navDestination = null; // { lat, lon, name }
  let navRouteCoords = []; // [[lat, lon], ...]
  let corridorOpen = false;
  let corridorActiveCategory = 'all'; // 'all' | 'ev' | 'fuel' | 'rest'
  let corridorSelectedPoi = null;
  let corridorLayerGroup = null;
  let corridorIsLoading = false;
  let corridorCache = { key: '', items: null };
  let navSteps = []; // { lat, lon, distance, duration, type, modifier, exit, name, spoken300, spoken80, spokenArrive }
  let navCurrentStepIndex = 0;
  let navLastRerouteTime = 0;
  let navIsRouting = false;
  let navSearchDebounceTimer = null;
  let navSearchAbortController = null;

  // GPX Telemetri Oynatıcı & İkili Görüntüleme Seçimi durumu
  let isTripReplay = false;
  let replayTripData = null; // { name, savedAt, points, analytics }
  let replayIndex = 0;
  let replayPlaying = false;
  let replaySpeedMult = 1; // 1 | 2 | 4
  let replayTimerId = null;
  let replayLayerGroup = null;
  let replayVehicleMarker = null;
  let pendingLaunchTrip = null; // İkili görüntüleme seçim modalında bekleyen yolculuk
  let replayOpenedFromTrips = false;
  let pendingRestoredNav = null; // Yenileme sonrası GPS kilidiyle geri yüklenecek aktif rota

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
        refreshNavThemeColors();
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

    const eleVal =
      smoothedAltitude !== null && Number.isFinite(smoothedAltitude)
        ? Math.round(smoothedAltitude * 10) / 10
        : null;
    const isoTime = new Date(now).toISOString();

    if (activeSessionPoints.length === 0) {
      activeSessionStartTime = now;
      lastSessionGpsPoint = { lat, lon, time: now };
      if (eleVal !== null) {
        activeSessionClimbAnchorAlt = smoothedAltitude;
      }
      activeSessionPoints.push({
        lat: Number(lat.toFixed(6)),
        lon: Number(lon.toFixed(6)),
        ele: eleVal,
        alt: eleVal,
        speed: speedKmh,
        time: isoTime,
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
        ele: eleVal,
        alt: eleVal,
        speed: speedKmh,
        time: isoTime,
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

  function getPointEle(pt) {
    if (!pt) return null;
    if (typeof pt.ele === 'number' && Number.isFinite(pt.ele)) return pt.ele;
    if (typeof pt.alt === 'number' && Number.isFinite(pt.alt)) return pt.alt;
    return null;
  }

  function getPointTimeMs(pt) {
    if (!pt || pt.time === null || pt.time === undefined) return null;
    if (typeof pt.time === 'number' && Number.isFinite(pt.time)) return pt.time;
    if (typeof pt.time === 'string') {
      const parsed = Date.parse(pt.time);
      return Number.isFinite(parsed) ? parsed : null;
    }
    return null;
  }

  function formatCleanTimestampTag(epochMs) {
    const d = new Date(Number.isFinite(epochMs) ? epochMs : Date.now());
    return `${pad2(d.getDate())}-${pad2(d.getMonth() + 1)}-${d.getFullYear()}_${pad2(
      d.getHours()
    )}-${pad2(d.getMinutes())}`;
  }

  function extractTripElevationSeries(trip) {
    if (!trip || !Array.isArray(trip.points)) {
      return { elevPoints: [], startAlt: null };
    }
    const elevPoints = [];
    for (const p of trip.points) {
      const ele = getPointEle(p);
      if (ele !== null) {
        const distM = typeof p.dist === 'number' && Number.isFinite(p.dist) ? p.dist : 0;
        const tMs = getPointTimeMs(p);
        elevPoints.push({
          dist: distM,
          distanceKm: distM / 1000,
          alt: ele,
          speed: typeof p.speed === 'number' && Number.isFinite(p.speed) ? p.speed : 0,
          time: tMs !== null ? tMs : Date.now()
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

  async function shareOrDownloadFile(file, title, fallbackMime = null) {
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function'
    ) {
      let candidate = file;
      try {
        if (!navigator.canShare({ files: [candidate] }) && fallbackMime) {
          candidate = new File([file], file.name, { type: fallbackMime });
        }
        if (navigator.canShare({ files: [candidate] })) {
          await navigator.share({ files: [candidate], title });
          return 'shared';
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return 'cancelled';
      }
    }

    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    return 'downloaded';
  }

  async function exportTripAsGpx(trip) {
    if (!trip || !Array.isArray(trip.points) || trip.points.length === 0) {
      showTripsFeedback('Bu kayıt için harita koordinatı bulunamadı');
      return;
    }

    const safeTitle = escapeXml(trip.name || 'Telemetrix Surusu');
    const savedMs = Number.isFinite(trip.savedAt) ? trip.savedAt : Date.now();
    const metaTime = new Date(savedMs).toISOString();

    const trkpts = trip.points
      .filter(
        (pt) =>
          pt &&
          typeof pt.lat === 'number' &&
          typeof pt.lon === 'number' &&
          Number.isFinite(pt.lat) &&
          Number.isFinite(pt.lon)
      )
      .map((pt) => {
        const ele = getPointEle(pt);
        const eleTag = ele !== null ? `<ele>${ele.toFixed(1)}</ele>` : '';
        const tMs = getPointTimeMs(pt);
        const timeTag = tMs !== null ? `<time>${new Date(tMs).toISOString()}</time>` : '';
        const spdVal =
          typeof pt.speed === 'number' && Number.isFinite(pt.speed)
            ? pt.speed
            : 0;
        const extTag = `<extensions><speed>${spdVal.toFixed(1)}</speed></extensions>`;
        return `      <trkpt lat="${pt.lat.toFixed(6)}" lon="${pt.lon.toFixed(6)}">${eleTag}${timeTag}${extTag}</trkpt>`;
      })
      .join('\n');

    if (!trkpts) {
      showTripsFeedback('Bu kayıt için harita koordinatı bulunamadı');
      return;
    }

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

    const filename = `Telemetrix_${formatCleanTimestampTag(savedMs)}.gpx`;
    const gpxFile = new File([gpxXml], filename, {
      type: 'application/gpx+xml'
    });

    const outcome = await shareOrDownloadFile(
      gpxFile,
      'Telemetrix Sürüş Kaydı',
      'text/xml'
    );
    if (outcome === 'shared') {
      showTripsFeedback(`${filename} paylaşıldı.`);
    } else if (outcome === 'downloaded') {
      showTripsFeedback(`${filename} indirildi.`);
    }
  }

  // ===== Yolculuk Analizi, PNG Karnesi, GPX Yükleyici & Telemetri Oynatıcı =====
  function getSpeedSegmentColor(speedKmh) {
    if (speedKmh >= 90) return '#ef4444';
    if (speedKmh >= 50) return '#38bdf8';
    return '#10b981';
  }

  function normalizeTripTelemetry(rawPoints, name, savedAt) {
    const valid = Array.isArray(rawPoints)
      ? rawPoints.filter(
          (p) =>
            p &&
            typeof p.lat === 'number' &&
            typeof p.lon === 'number' &&
            Number.isFinite(p.lat) &&
            Number.isFinite(p.lon)
        )
      : [];

    if (valid.length === 0) return null;

    let cumDistM = 0;
    let drivingSec = 0;
    let idleSec = 0;
    let maxSpeedKmh = 0;
    let maxSpeedIdx = 0;
    let maxEle = null;
    let maxEleIdx = -1;
    let hasEle = false;

    const points = valid.map((pt, idx) => {
      const tMs = getPointTimeMs(pt);
      const ele = getPointEle(pt);
      let speed =
        typeof pt.speed === 'number' && Number.isFinite(pt.speed) && pt.speed >= 0
          ? pt.speed
          : null;

      if (idx > 0) {
        const prev = valid[idx - 1];
        const segM = haversineMeters(prev.lat, prev.lon, pt.lat, pt.lon);
        cumDistM += segM;
        const prevTMs = getPointTimeMs(prev);
        if (tMs !== null && prevTMs !== null && tMs > prevTMs) {
          const dtSec = (tMs - prevTMs) / 1000;
          if (speed === null && dtSec > 0) {
            const calcKmh = (segM / dtSec) * 3.6;
            speed = Math.min(350, Math.max(0, calcKmh));
          }
          if (dtSec <= 600) {
            const effectiveSpeed = speed !== null ? speed : 0;
            if (effectiveSpeed >= 1.5) {
              drivingSec += dtSec;
            } else {
              idleSec += dtSec;
            }
          }
        }
      }

      if (speed === null) speed = 0;
      const roundedSpeed = Math.round(speed);

      if (roundedSpeed > maxSpeedKmh) {
        maxSpeedKmh = roundedSpeed;
        maxSpeedIdx = idx;
      }

      if (ele !== null) {
        hasEle = true;
        if (maxEle === null || ele > maxEle) {
          maxEle = ele;
          maxEleIdx = idx;
        }
      }

      return {
        lat: pt.lat,
        lon: pt.lon,
        ele,
        speed: roundedSpeed,
        timeMs: tMs,
        distKm: cumDistM / 1000
      };
    });

    const totalDistKm = cumDistM / 1000;
    const totalActiveSec = drivingSec > 0 ? drivingSec : drivingSec + idleSec;
    const avgSpeedKmh =
      totalActiveSec >= 1 && totalDistKm > 0
        ? Math.round(totalDistKm / (totalActiveSec / 3600))
        : 0;

    return {
      name: name || 'Telemetrix Sürüşü',
      savedAt: Number.isFinite(savedAt) ? savedAt : Date.now(),
      points,
      analytics: {
        totalDistKm,
        drivingSec: Math.round(drivingSec),
        idleSec: Math.round(idleSec),
        avgSpeedKmh,
        maxSpeedKmh,
        maxSpeedIdx,
        maxEle: hasEle && maxEle !== null ? Math.round(maxEle) : null,
        maxEleIdx: hasEle ? maxEleIdx : -1
      }
    };
  }

  function formatCompactDuration(sec) {
    const total = Math.max(0, Math.floor(sec));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    if (h > 0) return `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
    return `${pad2(m)}:${pad2(s)}`;
  }

  function formatEpochHHMMSS(epochMs) {
    if (!Number.isFinite(epochMs)) return '—';
    const d = new Date(epochMs);
    return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
  }

  function drawRoundedRectCanvas(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  async function generateAndShareScorecardPng(tripObj) {
    const normalized = tripObj?.analytics
      ? tripObj
      : normalizeTripTelemetry(tripObj?.points, tripObj?.name, tripObj?.savedAt);

    if (!normalized || normalized.points.length === 0) {
      showTripsFeedback('Bu kayıt için harita koordinatı bulunamadı');
      return;
    }

    const W = 1080;
    const H = 1350;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const accent = getActiveAccentColor();
    const { points, analytics } = normalized;

    // Saf siyah AMOLED arka plan
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, W, H);

    // Dış ince çerçeve
    drawRoundedRectCanvas(ctx, 28, 28, W - 56, H - 56, 40);
    ctx.strokeStyle = '#1e242e';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Üst başlık: TELEMETRIX + Tarih/Saat + Sürüş adı
    ctx.fillStyle = accent;
    ctx.font = '800 34px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText('TELEMETRIX', 72, 108);

    ctx.fillStyle = '#98a2b3';
    ctx.font = '600 28px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    const dateLabel = formatDateTR(normalized.savedAt);
    const dateMetrics = ctx.measureText(dateLabel);
    ctx.fillText(dateLabel, W - 72 - dateMetrics.width, 106);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 44px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    const titleStr =
      normalized.name.length > 34
        ? `${normalized.name.slice(0, 33)}…`
        : normalized.name;
    ctx.fillText(titleStr, 72, 174);

    // Orta Güzergah Kutusu
    const boxX = 72;
    const boxY = 220;
    const boxW = W - 144;
    const boxH = 620;
    drawRoundedRectCanvas(ctx, boxX, boxY, boxW, boxH, 30);
    ctx.fillStyle = '#05070b';
    ctx.fill();
    ctx.strokeStyle = '#1e242e';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Enlem kosinüs düzeltmeli hız renkli rota çizimi
    let sumLat = 0;
    for (const p of points) sumLat += p.lat;
    const cosLat = Math.max(0.05, Math.cos(((sumLat / points.length) * Math.PI) / 180));

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    const proj = points.map((p) => {
      const x = p.lon * cosLat;
      const y = -p.lat;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      return { x, y, speed: p.speed };
    });

    const pad = 64;
    const plotW = boxW - pad * 2;
    const plotH = boxH - pad * 2;
    const spanX = maxX - minX;
    const spanY = maxY - minY;
    const scale =
      spanX <= 0 && spanY <= 0
        ? 1
        : Math.min(
            spanX > 0 ? plotW / spanX : Infinity,
            spanY > 0 ? plotH / spanY : Infinity
          );
    const drawnW = spanX * scale;
    const drawnH = spanY * scale;
    const offX = boxX + pad + (plotW - drawnW) / 2;
    const offY = boxY + pad + (plotH - drawnH) / 2;

    const screenPts = proj.map((p) => ({
      x: spanX <= 0 && spanY <= 0 ? boxX + boxW / 2 : offX + (p.x - minX) * scale,
      y: spanX <= 0 && spanY <= 0 ? boxY + boxH / 2 : offY + (p.y - minY) * scale,
      speed: p.speed
    }));

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < screenPts.length - 1; i++) {
      const a = screenPts[i];
      const b = screenPts[i + 1];
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = getSpeedSegmentColor((a.speed + b.speed) / 2);
      ctx.lineWidth = 8;
      ctx.stroke();
    }

    // Başlangıç ve Bitiş noktaları
    const firstP = screenPts[0];
    const lastP = screenPts[screenPts.length - 1];
    ctx.beginPath();
    ctx.arc(firstP.x, firstP.y, 13, 0, Math.PI * 2);
    ctx.fillStyle = '#000000';
    ctx.fill();
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(lastP.x, lastP.y, 13, 0, Math.PI * 2);
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Hız renk lejantı (alt sol köşe)
    const legendItems = [
      { color: '#10b981', text: '0–50' },
      { color: '#38bdf8', text: '50–90' },
      { color: '#ef4444', text: '90+ km/s' }
    ];
    let lx = boxX + 28;
    const ly = boxY + boxH - 26;
    ctx.font = '700 21px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    for (const lg of legendItems) {
      ctx.beginPath();
      ctx.arc(lx + 7, ly - 7, 6, 0, Math.PI * 2);
      ctx.fillStyle = lg.color;
      ctx.fill();
      ctx.fillStyle = '#98a2b3';
      ctx.fillText(lg.text, lx + 20, ly);
      lx += ctx.measureText(lg.text).width + 44;
    }

    // Alt 5'li İstatistik Kartları
    const stats = [
      { label: 'TOPLAM MESAFE', value: `${analytics.totalDistKm.toFixed(1)} km` },
      {
        label: 'SÜRÜŞ / MOLA',
        value: `${formatCompactDuration(analytics.drivingSec)} / ${formatCompactDuration(
          analytics.idleSec
        )}`
      },
      { label: 'ORTALAMA HIZ', value: `${analytics.avgSpeedKmh} km/s` },
      { label: 'MAKSİMUM HIZ', value: `${analytics.maxSpeedKmh} km/s` },
      {
        label: 'MAKSİMUM RAKIM',
        value: analytics.maxEle !== null ? `${analytics.maxEle} m` : '—'
      }
    ];

    const gridTop = 876;
    const gap = 20;
    const colW = (boxW - gap) / 2;
    const cardH = 114;

    stats.forEach((st, idx) => {
      const isLast = idx === 4;
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const cx = isLast ? boxX : boxX + col * (colW + gap);
      const cy = gridTop + row * (cardH + gap);
      const cw = isLast ? boxW : colW;

      drawRoundedRectCanvas(ctx, cx, cy, cw, cardH, 22);
      ctx.fillStyle = '#0f1217';
      ctx.fill();
      ctx.strokeStyle = isLast ? accent : '#1e242e';
      ctx.lineWidth = isLast ? 2.5 : 2;
      ctx.stroke();

      ctx.fillStyle = '#667085';
      ctx.font = '700 22px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(st.label, cx + 26, cy + 40);

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 40px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(st.value, cx + 26, cy + 90);
    });

    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, 'image/png')
    );
    if (!blob) return;

    const pngName = `Telemetrix_Karne_${formatCleanTimestampTag(
      normalized.savedAt
    )}.png`;
    const pngFile = new File([blob], pngName, { type: 'image/png' });
    const outcome = await shareOrDownloadFile(
      pngFile,
      'Telemetrix Yolculuk Karnesi'
    );
    if (outcome === 'shared') {
      showTripsFeedback('Karne görseli paylaşıldı.');
    } else if (outcome === 'downloaded') {
      showTripsFeedback(`${pngName} indirildi.`);
    }
  }

  function parseGpxXml(xmlText, fallbackName) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlText, 'application/xml');
    if (doc.querySelector('parsererror')) {
      return null;
    }

    let ptNodes = Array.from(doc.getElementsByTagName('trkpt'));
    if (ptNodes.length === 0) ptNodes = Array.from(doc.getElementsByTagName('rtept'));
    if (ptNodes.length === 0) ptNodes = Array.from(doc.getElementsByTagName('wpt'));
    if (ptNodes.length === 0) return null;

    const nameEl =
      doc.querySelector('trk > name') ||
      doc.querySelector('metadata > name') ||
      doc.querySelector('name');
    const tripName =
      (nameEl && nameEl.textContent && nameEl.textContent.trim()) ||
      fallbackName ||
      'GPX Sürüşü';

    const points = [];
    for (const node of ptNodes) {
      const lat = Number.parseFloat(node.getAttribute('lat'));
      const lon = Number.parseFloat(node.getAttribute('lon'));
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

      const eleNode = node.getElementsByTagName('ele')[0];
      const eleVal =
        eleNode && eleNode.textContent
          ? Number.parseFloat(eleNode.textContent.trim())
          : NaN;

      const timeNode = node.getElementsByTagName('time')[0];
      const timeStr =
        timeNode && timeNode.textContent ? timeNode.textContent.trim() : null;

      let speedNode = node.getElementsByTagName('speed')[0];
      if (!speedNode && typeof node.getElementsByTagNameNS === 'function') {
        speedNode = node.getElementsByTagNameNS('*', 'speed')[0];
      }
      const speedVal =
        speedNode && speedNode.textContent
          ? Number.parseFloat(speedNode.textContent.trim())
          : NaN;

      points.push({
        lat,
        lon,
        ele: Number.isFinite(eleVal) ? eleVal : null,
        speed: Number.isFinite(speedVal) && speedVal >= 0 ? speedVal : null,
        time: timeStr
      });
    }

    if (points.length === 0) return null;
    const firstTimeMs = getPointTimeMs(points[0]);
    return normalizeTripTelemetry(
      points,
      tripName,
      firstTimeMs !== null ? firstTimeMs : Date.now()
    );
  }

  function buildGoogleMapsDirUrl(points) {
    if (!Array.isArray(points) || points.length === 0) return null;
    const first = points[0];
    const last = points[points.length - 1];
    const origin = `${first.lat.toFixed(6)},${first.lon.toFixed(6)}`;
    const dest = `${last.lat.toFixed(6)},${last.lon.toFixed(6)}`;

    let url =
      `https://www.google.com/maps/dir/?api=1` +
      `&origin=${encodeURIComponent(origin)}` +
      `&destination=${encodeURIComponent(dest)}` +
      `&travelmode=driving`;

    if (points.length > 2) {
      const interiorCount = points.length - 2;
      const wpCount = Math.min(8, interiorCount);
      const wps = [];
      for (let i = 1; i <= wpCount; i++) {
        const idx = Math.round((i / (wpCount + 1)) * (points.length - 1));
        const p = points[Math.max(1, Math.min(points.length - 2, idx))];
        wps.push(`${p.lat.toFixed(6)},${p.lon.toFixed(6)}`);
      }
      if (wps.length > 0) {
        url += `&waypoints=${encodeURIComponent(wps.join('|'))}`;
      }
    }

    return url;
  }

  function openInGoogleMaps(tripData) {
    const pts = tripData?.points;
    if (!Array.isArray(pts) || pts.length === 0) {
      showTripsFeedback('Bu kayıt için harita koordinatı bulunamadı');
      return;
    }
    const url = buildGoogleMapsDirUrl(pts);
    if (!url) return;
    const win = window.open(url, '_blank', 'noopener,noreferrer');
    if (!win) {
      window.location.href = url;
    }
  }

  function openRouteLaunchModal(tripObj) {
    const normalized = tripObj?.analytics
      ? tripObj
      : normalizeTripTelemetry(tripObj?.points, tripObj?.name, tripObj?.savedAt);

    if (!normalized || normalized.points.length === 0) {
      showTripsFeedback('Bu kayıt için harita koordinatı bulunamadı');
      return;
    }

    pendingLaunchTrip = normalized;
    if (routeLaunchTitleEl) {
      routeLaunchTitleEl.textContent = normalized.name;
    }
    if (routeLaunchSubEl) {
      routeLaunchSubEl.textContent = `${normalized.analytics.totalDistKm.toFixed(
        1
      )} km · ${normalized.points.length} nokta · Maks ${
        normalized.analytics.maxSpeedKmh
      } km/s`;
    }
    if (routeLaunchModalEl) {
      routeLaunchModalEl.hidden = false;
    }
  }

  function closeRouteLaunchModal() {
    if (routeLaunchModalEl) routeLaunchModalEl.hidden = true;
    pendingLaunchTrip = null;
  }

  function computeBearingDeg(lat1, lon1, lat2, lon2) {
    const toRad = (d) => (d * Math.PI) / 180;
    const phi1 = toRad(lat1);
    const phi2 = toRad(lat2);
    const dLam = toRad(lon2 - lon1);
    const y = Math.sin(dLam) * Math.cos(phi2);
    const x =
      Math.cos(phi1) * Math.sin(phi2) -
      Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLam);
    return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  }

  function stopReplayPlayback() {
    replayPlaying = false;
    if (replayTimerId !== null) {
      clearInterval(replayTimerId);
      replayTimerId = null;
    }
    if (replayPlayIconEl) {
      replayPlayIconEl.innerHTML = '<path d="M7 4l13 8-13 8V4z"/>';
    }
  }

  function startReplayPlayback() {
    if (!isTripReplay || !replayTripData || replayTripData.points.length < 2) {
      return;
    }
    if (replayIndex >= replayTripData.points.length - 1) {
      replayIndex = 0;
    }
    replayPlaying = true;
    if (replayPlayIconEl) {
      replayPlayIconEl.innerHTML =
        '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>';
    }

    if (replayTimerId !== null) clearInterval(replayTimerId);
    const intervalMs = Math.max(40, Math.round(280 / replaySpeedMult));
    replayTimerId = setInterval(() => {
      if (!isTripReplay || !replayTripData) {
        stopReplayPlayback();
        return;
      }
      if (replayIndex >= replayTripData.points.length - 1) {
        stopReplayPlayback();
        return;
      }
      setReplayIndex(replayIndex + 1);
    }, intervalMs);
  }

  function renderReplayMiniChart() {
    if (!replayChartSvgEl || !replayChartWrapEl || !replayTripData) return;

    const pts = replayTripData.points;
    const w = Math.max(180, Math.round(replayChartWrapEl.clientWidth) || 320);
    const h = Math.max(44, Math.round(replayChartWrapEl.clientHeight) || 54);
    replayChartSvgEl.setAttribute('viewBox', `0 0 ${w} ${h}`);

    const padX = 6;
    const padY = 6;
    const plotW = w - padX * 2;
    const plotH = h - padY * 2;
    const n = pts.length;
    const maxStep = Math.min(120, n);
    const indices = [];
    if (n <= maxStep) {
      for (let i = 0; i < n; i++) indices.push(i);
    } else {
      for (let k = 0; k < maxStep; k++) {
        indices.push(Math.round((k / (maxStep - 1)) * (n - 1)));
      }
    }

    let maxSpd = 10;
    let minEle = Infinity;
    let maxEle = -Infinity;
    for (const i of indices) {
      if (pts[i].speed > maxSpd) maxSpd = pts[i].speed;
      if (pts[i].ele !== null) {
        if (pts[i].ele < minEle) minEle = pts[i].ele;
        if (pts[i].ele > maxEle) maxEle = pts[i].ele;
      }
    }

    const spdCoords = indices.map((idx) => {
      const xr = n > 1 ? idx / (n - 1) : 0;
      const yr = pts[idx].speed / maxSpd;
      return { x: padX + xr * plotW, y: padY + (1 - yr) * plotH };
    });
    const spdPath = buildSmoothSvgPath(spdCoords);
    const spdArea =
      spdCoords.length >= 2
        ? `${spdPath} L ${spdCoords[spdCoords.length - 1].x.toFixed(1)} ${h} L ${spdCoords[0].x.toFixed(1)} ${h} Z`
        : '';

    let eleMarkup = '';
    if (Number.isFinite(minEle) && Number.isFinite(maxEle)) {
      const span = maxEle - minEle;
      const eleCoords = indices
        .filter((idx) => pts[idx].ele !== null)
        .map((idx) => {
          const xr = n > 1 ? idx / (n - 1) : 0;
          const yr = span > 0 ? (pts[idx].ele - minEle) / span : 0.5;
          return { x: padX + xr * plotW, y: padY + (1 - yr) * plotH };
        });
      if (eleCoords.length >= 2) {
        eleMarkup = `<path d="${buildSmoothSvgPath(eleCoords)}" fill="none" stroke="rgba(245, 158, 11, 0.72)" stroke-width="1.5" stroke-dasharray="3 2" />`;
      }
    }

    const curRatio = n > 1 ? replayIndex / (n - 1) : 0;
    const curX = (padX + curRatio * plotW).toFixed(1);
    const accent = getActiveAccentColor();

    replayChartSvgEl.innerHTML =
      `<defs>` +
        `<linearGradient id="rp-spd-grad" x1="0" y1="0" x2="0" y2="1">` +
          `<stop offset="0%" stop-color="${accent}" stop-opacity="0.28"/>` +
          `<stop offset="100%" stop-color="#000000" stop-opacity="0"/>` +
        `</linearGradient>` +
      `</defs>` +
      (spdArea ? `<path d="${spdArea}" fill="url(#rp-spd-grad)" />` : '') +
      `<path d="${spdPath}" fill="none" stroke="${accent}" stroke-width="1.8" stroke-linecap="round" />` +
      eleMarkup +
      `<line id="rp-chart-cursor" x1="${curX}" y1="0" x2="${curX}" y2="${h}" stroke="#ffffff" stroke-width="1.4" opacity="0.85" />`;
  }

  function updateReplayChartCursor() {
    if (!replayChartSvgEl || !replayChartWrapEl || !replayTripData) return;
    const line = replayChartSvgEl.querySelector('#rp-chart-cursor');
    if (!line) return;
    const w = Math.max(180, Math.round(replayChartWrapEl.clientWidth) || 320);
    const n = replayTripData.points.length;
    const ratio = n > 1 ? replayIndex / (n - 1) : 0;
    const x = (6 + ratio * (w - 12)).toFixed(1);
    line.setAttribute('x1', x);
    line.setAttribute('x2', x);
  }

  function setReplayIndex(nextIndex) {
    if (!isTripReplay || !replayTripData) return;
    const pts = replayTripData.points;
    if (pts.length === 0) return;

    replayIndex = Math.max(0, Math.min(pts.length - 1, nextIndex));
    const pt = pts[replayIndex];

    if (replaySliderEl) replaySliderEl.value = String(replayIndex);
    if (rpCurTimeEl) rpCurTimeEl.textContent = formatEpochHHMMSS(pt.timeMs);
    if (rpCurSpeedEl) rpCurSpeedEl.textContent = `${pt.speed} km/s`;
    if (rpCurEleEl) {
      rpCurEleEl.textContent = pt.ele !== null ? `${Math.round(pt.ele)} m` : '—';
    }
    if (rpCurDistEl) rpCurDistEl.textContent = `${pt.distKm.toFixed(1)} km`;

    // Araç işaretçisini rota yönüne göre döndürerek taşı
    let bearing = 0;
    if (pts.length > 1) {
      const a = replayIndex < pts.length - 1 ? pts[replayIndex] : pts[replayIndex - 1];
      const b = replayIndex < pts.length - 1 ? pts[replayIndex + 1] : pts[replayIndex];
      if (a.lat !== b.lat || a.lon !== b.lon) {
        bearing = computeBearingDeg(a.lat, a.lon, b.lat, b.lon);
      }
    }

    if (replayVehicleMarker) {
      replayVehicleMarker.setLatLng([pt.lat, pt.lon]);
      const el = replayVehicleMarker.getElement();
      const arrow = el ? el.querySelector('.nav-vehicle-arrow') : null;
      if (arrow) {
        arrow.style.transform = `rotate(${bearing.toFixed(1)}deg)`;
      }
    }

    updateReplayChartCursor();
  }

  function jumpReplayToNearestLatLng(lat, lon) {
    if (!isTripReplay || !replayTripData) return;
    const pts = replayTripData.points;
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const d = haversineMeters(lat, lon, pts[i].lat, pts[i].lon);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    stopReplayPlayback();
    setReplayIndex(bestIdx);
  }

  function drawReplayLayersOnMap(tripData) {
    if (!navMap || typeof L === 'undefined') return;

    if (replayLayerGroup) {
      navMap.removeLayer(replayLayerGroup);
      replayLayerGroup = null;
      replayVehicleMarker = null;
    }

    replayLayerGroup = L.layerGroup().addTo(navMap);
    const pts = tripData.points;
    const an = tripData.analytics;

    // Hız renkli rota segmentleri (0-50 yeşil/camgöbeği, 50-90 mavi, 90+ turuncu-kırmızı)
    const boundsLatLngs = pts.map((p) => [p.lat, p.lon]);
    if (pts.length >= 2) {
      let currentColor = getSpeedSegmentColor((pts[0].speed + pts[1].speed) / 2);
      let chunk = [[pts[0].lat, pts[0].lon]];

      for (let i = 1; i < pts.length; i++) {
        const segColor = getSpeedSegmentColor(
          (pts[i - 1].speed + pts[i].speed) / 2
        );
        if (segColor !== currentColor) {
          const line = L.polyline(chunk, {
            color: currentColor,
            weight: 5.5,
            opacity: 0.94,
            lineCap: 'round',
            lineJoin: 'round'
          }).addTo(replayLayerGroup);
          line.on('click', (ev) => {
            if (ev && ev.latlng) {
              jumpReplayToNearestLatLng(ev.latlng.lat, ev.latlng.lng);
            }
          });
          chunk = [[pts[i - 1].lat, pts[i - 1].lon]];
          currentColor = segColor;
        }
        chunk.push([pts[i].lat, pts[i].lon]);
      }

      if (chunk.length >= 2) {
        const line = L.polyline(chunk, {
          color: currentColor,
          weight: 5.5,
          opacity: 0.94,
          lineCap: 'round',
          lineJoin: 'round'
        }).addTo(replayLayerGroup);
        line.on('click', (ev) => {
          if (ev && ev.latlng) {
            jumpReplayToNearestLatLng(ev.latlng.lat, ev.latlng.lng);
          }
        });
      }
    }

    // 4 Özel Pin: Başlangıç, Bitiş, Maks. Hız, Zirve (Maks. Rakım)
    const first = pts[0];
    const last = pts[pts.length - 1];

    L.marker([first.lat, first.lon], {
      icon: L.divIcon({
        className: 'rp-pin-marker',
        html: '<div class="rp-pin-pill rp-pin-start">BAŞLANGIÇ</div>',
        iconSize: [74, 22],
        iconAnchor: [37, 11]
      }),
      zIndexOffset: 300
    })
      .on('click', () => {
        stopReplayPlayback();
        setReplayIndex(0);
      })
      .addTo(replayLayerGroup);

    L.marker([last.lat, last.lon], {
      icon: L.divIcon({
        className: 'rp-pin-marker',
        html: '<div class="rp-pin-pill rp-pin-end">BİTİŞ</div>',
        iconSize: [48, 22],
        iconAnchor: [24, 11]
      }),
      zIndexOffset: 310
    })
      .on('click', () => {
        stopReplayPlayback();
        setReplayIndex(pts.length - 1);
      })
      .addTo(replayLayerGroup);

    if (an.maxSpeedKmh > 0 && an.maxSpeedIdx >= 0 && pts[an.maxSpeedIdx]) {
      const mSpdPt = pts[an.maxSpeedIdx];
      L.marker([mSpdPt.lat, mSpdPt.lon], {
        icon: L.divIcon({
          className: 'rp-pin-marker',
          html: `<div class="rp-pin-pill rp-pin-speed">⚡ ${an.maxSpeedKmh} km/s</div>`,
          iconSize: [86, 22],
          iconAnchor: [43, 24]
        }),
        zIndexOffset: 420
      })
        .on('click', () => {
          stopReplayPlayback();
          setReplayIndex(an.maxSpeedIdx);
        })
        .addTo(replayLayerGroup);
    }

    if (an.maxEle !== null && an.maxEleIdx >= 0 && pts[an.maxEleIdx]) {
      const peakPt = pts[an.maxEleIdx];
      L.marker([peakPt.lat, peakPt.lon], {
        icon: L.divIcon({
          className: 'rp-pin-marker',
          html: `<div class="rp-pin-pill rp-pin-peak">▲ ${an.maxEle} m</div>`,
          iconSize: [76, 22],
          iconAnchor: [38, -4]
        }),
        zIndexOffset: 410
      })
        .on('click', () => {
          stopReplayPlayback();
          setReplayIndex(an.maxEleIdx);
        })
        .addTo(replayLayerGroup);
    }

    // Oynatıcı araç oku
    replayVehicleMarker = L.marker([first.lat, first.lon], {
      icon: L.divIcon({
        className: 'nav-vehicle-marker user-location-marker',
        html: buildVehicleMarkerHtml(0, first.speed || 0),
        iconSize: [56, 56],
        iconAnchor: [28, 28]
      }),
      zIndexOffset: 600
    }).addTo(replayLayerGroup);

    if (boundsLatLngs.length >= 2) {
      navMap.fitBounds(L.latLngBounds(boundsLatLngs), { padding: [45, 45] });
    } else if (boundsLatLngs.length === 1) {
      navMap.setView(boundsLatLngs[0], 15);
    }
  }

  function enterTripReplayMode(tripData) {
    if (!tripData || !tripData.points || tripData.points.length === 0) {
      showTripsFeedback('Bu kayıt için harita koordinatı bulunamadı');
      return;
    }

    replayOpenedFromTrips = tripsPageOpen;
    if (tripsPageOpen) {
      // Günlüğü arka planda kapatmadan/history bozmadan doğrudan navigasyon katmanını öne al
      tripsPageEl.classList.remove('is-open');
      tripsPageEl.setAttribute('aria-hidden', 'true');
      tripsPageOpen = false;
    }

    isTripReplay = true;
    replayTripData = tripData;
    replayIndex = 0;
    replaySpeedMult = 1;
    stopReplayPlayback();

    if (!navPageOpen) {
      openNavPage();
    }

    // Normal navigasyon arayüzünü geçici olarak gizle, inceleme panellerini aç
    if (navSearchCardEl) navSearchCardEl.hidden = true;
    if (navTurnCardEl) navTurnCardEl.hidden = true;
    if (navBottomPanelEl) navBottomPanelEl.hidden = true;
    if (navSpeedBadgeEl) navSpeedBadgeEl.hidden = true;
    if (btnNavRecenter) btnNavRecenter.hidden = true;
    if (btnNavPerspective) btnNavPerspective.hidden = true;
    if (btnNavHeading) btnNavHeading.hidden = true;
    if (btnNavCorridor) btnNavCorridor.hidden = true;
    closeCorridorScanner(false);
    resetNavMapToNorth();
    updateMapPerspective();
    if (btnNavVoice) btnNavVoice.hidden = true;
    if (navPageTitleEl) navPageTitleEl.textContent = 'TELEMETRİ İNCELEME';
    if (navBackLabelEl) {
      navBackLabelEl.textContent = replayOpenedFromTrips ? 'Günlük' : 'Kokpit';
    }

    const an = tripData.analytics;
    if (replayScorecardEl) {
      replayScorecardEl.hidden = false;
      replayScorecardEl.dataset.collapsed = 'false';
    }
    if (replayTripTitleEl) replayTripTitleEl.textContent = tripData.name;
    if (rpScDistEl) rpScDistEl.textContent = `${an.totalDistKm.toFixed(1)} km`;
    if (rpScTimeEl) {
      rpScTimeEl.textContent = `${formatCompactDuration(
        an.drivingSec
      )} / ${formatCompactDuration(an.idleSec)}`;
    }
    if (rpScAvgEl) rpScAvgEl.textContent = `${an.avgSpeedKmh} km/s`;
    if (rpScMaxEl) rpScMaxEl.textContent = `${an.maxSpeedKmh} km/s`;
    if (rpScEleEl) {
      rpScEleEl.textContent = an.maxEle !== null ? `${an.maxEle} m` : '—';
    }

    if (replayPlayerEl) replayPlayerEl.hidden = false;
    if (replaySliderEl) {
      replaySliderEl.min = '0';
      replaySliderEl.max = String(Math.max(0, tripData.points.length - 1));
      replaySliderEl.value = '0';
    }
    if (btnReplaySpeed) btnReplaySpeed.textContent = '1x';

    requestAnimationFrame(() => {
      if (initNavMapIfNeeded()) {
        navMap.invalidateSize();
        drawReplayLayersOnMap(tripData);
        renderReplayMiniChart();
        setReplayIndex(0);
        setTimeout(() => {
          if (navMap && isTripReplay && replayTripData) {
            navMap.invalidateSize();
            const bounds = L.latLngBounds(
              replayTripData.points.map((p) => [p.lat, p.lon])
            );
            navMap.fitBounds(bounds, { padding: [45, 45] });
            renderReplayMiniChart();
            updateReplayChartCursor();
          }
        }, 280);
      }
    });
  }

  function exitTripReplayMode(returnToTripsIfOriginated = false) {
    if (!isTripReplay) return;

    stopReplayPlayback();
    isTripReplay = false;
    replayTripData = null;
    replayIndex = 0;

    if (navMap && replayLayerGroup) {
      navMap.removeLayer(replayLayerGroup);
      replayLayerGroup = null;
      replayVehicleMarker = null;
    }

    if (replayScorecardEl) replayScorecardEl.hidden = true;
    if (replayPlayerEl) replayPlayerEl.hidden = true;
    if (navSpeedBadgeEl) navSpeedBadgeEl.hidden = false;
    if (btnNavPerspective) btnNavPerspective.hidden = false;
    if (btnNavHeading) btnNavHeading.hidden = false;
    if (btnNavVoice) btnNavVoice.hidden = false;
    if (navPageTitleEl) navPageTitleEl.textContent = 'NAVİGASYON';
    if (navBackLabelEl) navBackLabelEl.textContent = 'Kokpit';

    // Canlı navigasyon arayüzünü önceki durumuna geri getir
    if (navActive && !isCustomStart) {
      if (navSearchCardEl) navSearchCardEl.hidden = true;
      if (navTurnCardEl) navTurnCardEl.hidden = false;
      if (navBottomPanelEl) navBottomPanelEl.hidden = false;
    } else if (navActive && isCustomStart) {
      if (navSearchCardEl) navSearchCardEl.hidden = false;
      if (navTurnCardEl) navTurnCardEl.hidden = true;
      if (navBottomPanelEl) navBottomPanelEl.hidden = false;
    } else {
      if (navSearchCardEl) navSearchCardEl.hidden = false;
      if (navTurnCardEl) navTurnCardEl.hidden = true;
      if (navBottomPanelEl) navBottomPanelEl.hidden = true;
    }
    updateCorridorButtonVisibility();

    const shouldReturnToTrips = returnToTripsIfOriginated && replayOpenedFromTrips;
    replayOpenedFromTrips = false;

    if (shouldReturnToTrips) {
      closeNavPage(false);
      openTripsPage();
      return;
    }

    if (navMap && navPageOpen) {
      setTimeout(() => {
        if (navMap && navPageOpen) {
          navMap.invalidateSize();
          if (!isCustomStart && lastCoords) {
            isNavAutoFollow = true;
            if (btnNavRecenter) btnNavRecenter.hidden = true;
            updateNavVehicleMarker(lastCoords.lat, lastCoords.lon, true);
          }
          updateMapPerspective();
        }
      }, 150);
    } else {
      updateMapPerspective();
    }
  }

  function setupGpxAndReplayControls() {
    const triggerGpxPicker = () => {
      if (!gpxFileInputEl) return;
      gpxFileInputEl.value = '';
      gpxFileInputEl.click();
    };

    if (btnTripsOpenGpx) btnTripsOpenGpx.addEventListener('click', triggerGpxPicker);
    if (btnNavOpenGpx) btnNavOpenGpx.addEventListener('click', triggerGpxPicker);

    if (gpxFileInputEl) {
      gpxFileInputEl.addEventListener('change', () => {
        const file = gpxFileInputEl.files && gpxFileInputEl.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          const text = typeof reader.result === 'string' ? reader.result : '';
          const fallbackName = file.name.replace(/\.gpx$/i, '');
          const parsed = parseGpxXml(text, fallbackName);
          if (!parsed) {
            showTripsFeedback('GPX dosyası okunamadı veya koordinat içermiyor.');
            showNavMapStatus('GPX dosyası okunamadı veya geçerli nokta bulunamadı.');
            return;
          }
          openRouteLaunchModal(parsed);
        };
        reader.readAsText(file);
      });
    }

    if (btnTripOpenRoute) {
      btnTripOpenRoute.addEventListener('click', () => {
        const trip = getSelectedTrip();
        if (!trip) return;
        openRouteLaunchModal(trip);
      });
    }

    if (btnTripPng) {
      btnTripPng.addEventListener('click', () => {
        const trip = getSelectedTrip();
        if (trip) generateAndShareScorecardPng(trip);
      });
    }

    if (btnLaunchTelemetrix) {
      btnLaunchTelemetrix.addEventListener('click', () => {
        const target = pendingLaunchTrip;
        closeRouteLaunchModal();
        if (target) enterTripReplayMode(target);
      });
    }

    if (btnLaunchGmaps) {
      btnLaunchGmaps.addEventListener('click', () => {
        const target = pendingLaunchTrip;
        closeRouteLaunchModal();
        if (target) openInGoogleMaps(target);
      });
    }

    if (btnCancelRouteLaunch) {
      btnCancelRouteLaunch.addEventListener('click', closeRouteLaunchModal);
    }

    if (routeLaunchModalEl) {
      routeLaunchModalEl.addEventListener('click', (e) => {
        if (e.target === routeLaunchModalEl) closeRouteLaunchModal();
      });
    }

    if (btnReplayScorecardToggle && replayScorecardEl) {
      btnReplayScorecardToggle.addEventListener('click', () => {
        const collapsed = replayScorecardEl.dataset.collapsed === 'true';
        replayScorecardEl.dataset.collapsed = String(!collapsed);
        btnReplayScorecardToggle.setAttribute('aria-expanded', String(collapsed));
        if (navMap) {
          setTimeout(() => navMap && navMap.invalidateSize(), 120);
        }
      });
    }

    if (replaySliderEl) {
      replaySliderEl.addEventListener('input', () => {
        stopReplayPlayback();
        setReplayIndex(Number.parseInt(replaySliderEl.value, 10) || 0);
      });
    }

    if (btnReplayPlay) {
      btnReplayPlay.addEventListener('click', () => {
        if (replayPlaying) {
          stopReplayPlayback();
        } else {
          startReplayPlayback();
        }
      });
    }

    if (btnReplaySpeed) {
      btnReplaySpeed.addEventListener('click', () => {
        const order = [1, 2, 4];
        const nextIdx = (order.indexOf(replaySpeedMult) + 1) % order.length;
        replaySpeedMult = order[nextIdx];
        btnReplaySpeed.textContent = `${replaySpeedMult}x`;
        if (replayPlaying) {
          startReplayPlayback();
        }
      });
    }

    if (btnReplayPng) {
      btnReplayPng.addEventListener('click', () => {
        if (replayTripData) generateAndShareScorecardPng(replayTripData);
      });
    }

    if (btnReplayGmaps) {
      btnReplayGmaps.addEventListener('click', () => {
        if (replayTripData) openInGoogleMaps(replayTripData);
      });
    }

    if (btnReplayClose) {
      btnReplayClose.addEventListener('click', () => exitTripReplayMode(false));
    }

    // Senkronize mini SVG grafik üzerinde dokunma/sürükleme ile zamanı kaydırma
    if (replayChartWrapEl) {
      let chartScrubbing = false;

      const scrubChartAt = (clientX) => {
        if (!isTripReplay || !replayTripData || replayTripData.points.length < 2) {
          return;
        }
        const rect = replayChartWrapEl.getBoundingClientRect();
        if (rect.width <= 0) return;
        const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
        const idx = Math.round(ratio * (replayTripData.points.length - 1));
        stopReplayPlayback();
        setReplayIndex(idx);
      };

      replayChartWrapEl.addEventListener('pointerdown', (e) => {
        chartScrubbing = true;
        try {
          replayChartWrapEl.setPointerCapture(e.pointerId);
        } catch (_) {
          // Sessizce geç
        }
        scrubChartAt(e.clientX);
      });

      replayChartWrapEl.addEventListener('pointermove', (e) => {
        if (chartScrubbing) scrubChartAt(e.clientX);
      });

      const stopScrub = () => {
        chartScrubbing = false;
      };
      replayChartWrapEl.addEventListener('pointerup', stopScrub);
      replayChartWrapEl.addEventListener('pointercancel', stopScrub);
      replayChartWrapEl.addEventListener(
        'touchmove',
        (e) => {
          if (e.touches && e.touches.length > 0) {
            e.preventDefault();
            scrubChartAt(e.touches[0].clientX);
          }
        },
        { passive: false }
      );
    }

    window.addEventListener('resize', () => {
      if (isTripReplay) {
        renderReplayMiniChart();
        updateReplayChartCursor();
      }
    });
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
      clearActiveSessionBackup();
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

  // ===== Uygulama İçi Navigasyon (Leaflet + Nominatim + OSRM + Sesli Yönlendirme) =====
  const NAV_MANEUVER_SVG = {
    straight: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    right: '<path d="M7 19V11a3 3 0 0 1 3-3h8M14 4l4 4-4 4"/>',
    left: '<path d="M17 19V11a3 3 0 0 0-3-3H6M10 4L6 8l4 4"/>',
    slightRight: '<path d="M8 19v-5l8-8M11 6h5v5"/>',
    slightLeft: '<path d="M16 19v-5L8 6M13 6H8v5"/>',
    uturn: '<path d="M17 19V9a4 4 0 0 0-8 0v8M5 13l4 4 4-4"/>',
    roundabout: '<circle cx="12" cy="12" r="5"/><path d="M12 17v4M15.5 8.5L19 5M15 5h4v4"/>',
    arrive: '<circle cx="12" cy="10" r="3"/><path d="M12 2a8 8 0 0 0-8 8c0 5.4 8 12 8 12s8-6.6 8-12a8 8 0 0 0-8-8z"/>'
  };

  const NAV_VOICE_SVG_ON =
    '<path d="M11 5L6 9H2v6h4l5 4V5zM15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14"/>';
  const NAV_VOICE_SVG_OFF =
    '<path d="M11 5L6 9H2v6h4l5 4V5zM23 9l-6 6M17 9l6 6"/>';

  function getActiveAccentColor() {
    return (
      getComputedStyle(document.documentElement)
        .getPropertyValue('--accent')
        .trim() || '#38bdf8'
    );
  }

  function formatNavDistanceShort(meters) {
    if (!Number.isFinite(meters) || meters < 0) return '-- m';
    if (meters < 1000) {
      const rounded = meters < 100 ? Math.round(meters / 10) * 10 : Math.round(meters / 50) * 50;
      return `${Math.max(10, rounded)} m`;
    }
    const km = meters / 1000;
    return `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
  }

  function formatNavDurationTR(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return '-- dk';
    const totalMins = Math.max(1, Math.round(seconds / 60));
    if (totalMins < 60) return `${totalMins} dk`;
    const hours = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    return mins > 0 ? `${hours} sa ${mins} dk` : `${hours} sa`;
  }

  function formatNavEta(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return '--:--';
    const etaDate = new Date(Date.now() + seconds * 1000);
    return `${pad2(etaDate.getHours())}:${pad2(etaDate.getMinutes())}`;
  }

  function describeOsrmStepTR(step) {
    const type = step.type || '';
    const mod = step.modifier || '';

    if (type === 'waypoint') {
      return { icon: 'arrive', action: 'ara durağa ulaştınız', shortAction: 'Ara Durak' };
    }
    if (type === 'arrive') {
      return { icon: 'arrive', action: 'Hedefe ulaştınız', shortAction: 'Hedef' };
    }
    if (type === 'roundabout' || type === 'rotary' || type === 'roundabout turn') {
      const exitText = step.exit
        ? `kavşaktan ${step.exit}. çıkıştan çıkın`
        : 'kavşaktan dönün';
      return {
        icon: 'roundabout',
        action: exitText,
        shortAction: step.exit ? `Kavşak ${step.exit}. çıkış` : 'Kavşak'
      };
    }
    if (mod === 'uturn') {
      return { icon: 'uturn', action: 'U dönüşü yapın', shortAction: 'U dönüşü' };
    }
    if (mod === 'right' || mod === 'sharp right') {
      return { icon: 'right', action: 'sağa dönün', shortAction: 'Sağa dönün' };
    }
    if (mod === 'left' || mod === 'sharp left') {
      return { icon: 'left', action: 'sola dönün', shortAction: 'Sola dönün' };
    }
    if (mod === 'slight right') {
      return {
        icon: 'slightRight',
        action: 'hafif sağa devam edin',
        shortAction: 'Hafif sağa'
      };
    }
    if (mod === 'slight left') {
      return {
        icon: 'slightLeft',
        action: 'hafif sola devam edin',
        shortAction: 'Hafif sola'
      };
    }
    return {
      icon: 'straight',
      action: 'düz devam edin',
      shortAction: 'Düz devam'
    };
  }

  function speakNavTR(text) {
    if (!navVoiceEnabled || !text) return;
    if (
      typeof window === 'undefined' ||
      !('speechSynthesis' in window) ||
      typeof SpeechSynthesisUtterance !== 'function'
    ) {
      return;
    }

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'tr-TR';
      utterance.rate = 1.02;
      window.speechSynthesis.speak(utterance);
    } catch (_) {
      // Ses sentezleyici engellenirse sessizce geç
    }
  }

  function updateNavVoiceButton() {
    if (!btnNavVoice) return;
    btnNavVoice.setAttribute('aria-pressed', String(navVoiceEnabled));
    if (navVoiceIconEl) {
      navVoiceIconEl.innerHTML = navVoiceEnabled
        ? NAV_VOICE_SVG_ON
        : NAV_VOICE_SVG_OFF;
    }
  }

  function showNavMapStatus(message) {
    if (!navMapStatusEl) return;
    if (!message) {
      navMapStatusEl.hidden = true;
      navMapStatusEl.textContent = '';
      return;
    }
    navMapStatusEl.textContent = message;
    navMapStatusEl.hidden = false;
  }

  function getVehicleGlowMetrics(speedKmh) {
    const spd = Number.isFinite(speedKmh) && speedKmh > 0 ? speedKmh : 0;
    const factor = Math.min(1, spd / 110);
    return {
      glowOpacity: 0.24 + factor * 0.44,
      haloScale: 0.94 + factor * 0.32
    };
  }

  function buildVehicleMarkerHtml(headingDeg, speedKmh = 0) {
    const accent = getActiveAccentColor();
    const rot = Number.isFinite(headingDeg) ? headingDeg : 0;
    const { glowOpacity, haloScale } = getVehicleGlowMetrics(speedKmh);
    return (
      `<div class="nav-vehicle-arrow" style="transform:rotate(${rot.toFixed(1)}deg);--loc-glow-opacity:${glowOpacity.toFixed(2)};--loc-halo-scale:${haloScale.toFixed(2)}">` +
        `<span class="user-loc-cone" aria-hidden="true"></span>` +
        `<span class="user-loc-halo" aria-hidden="true"></span>` +
        `<svg class="user-loc-svg" width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">` +
          `<circle cx="14" cy="14" r="11.5" fill="rgba(0,0,0,0.82)" stroke="${accent}" stroke-width="2"/>` +
          `<path d="M14 5L20 20L14 16.8L8 20Z" fill="${accent}" stroke="#ffffff" stroke-width="1.2" stroke-linejoin="round"/>` +
        `</svg>` +
      `</div>`
    );
  }

  function computeDynamicNavZoom(speedKmh, nextManeuverDistM) {
    if (
      navActive &&
      Number.isFinite(nextManeuverDistM) &&
      nextManeuverDistM < NAV_JUNCTION_ZOOM_DIST_M
    ) {
      return 17.8;
    }
    if (speedKmh < 35) return 17.5;
    if (speedKmh < 65) return 16.5;
    if (speedKmh < 95) return 15.5;
    return 14.5;
  }

  function runProgrammaticMapAction(actionFn) {
    isProgrammaticMapMove = true;
    try {
      actionFn();
    } finally {
      setTimeout(() => {
        isProgrammaticMapMove = false;
      }, 60);
    }
  }

  function pauseNavAutoFollow() {
    if (isTripReplay) return;
    isNavAutoFollow = false;
    navPendingZoom = null;
    navPendingZoomSince = 0;
    if (btnNavRecenter) btnNavRecenter.hidden = false;
    updateMapPerspective();
  }

  function applyDynamicNavCamera(lat, lon, forceImmediate = false) {
    if (
      !navMap ||
      !navPageOpen ||
      !isNavAutoFollow ||
      isCustomStart ||
      isTripReplay
    ) {
      return;
    }

    const desiredZoom = computeDynamicNavZoom(
      lastRawSpeedKmh,
      navActive ? navNextManeuverDistM : Infinity
    );

    if (forceImmediate || navAppliedZoom === null) {
      navAppliedZoom = desiredZoom;
      navPendingZoom = null;
      navPendingZoomSince = 0;
    } else if (desiredZoom !== navAppliedZoom) {
      const now = Date.now();
      if (navPendingZoom !== desiredZoom) {
        navPendingZoom = desiredZoom;
        navPendingZoomSince = now;
      } else if (now - navPendingZoomSince >= NAV_ZOOM_DEBOUNCE_MS) {
        navAppliedZoom = desiredZoom;
        navPendingZoom = null;
        navPendingZoomSince = 0;
      }
    } else {
      navPendingZoom = null;
      navPendingZoomSince = 0;
    }

    runProgrammaticMapAction(() => {
      navMap.setView([lat, lon], navAppliedZoom, {
        animate: true,
        duration: 0.9
      });
    });
  }

  function setNavMapBearingSafe(bearingDeg) {
    currentMapBearing = Number.isFinite(bearingDeg) ? bearingDeg : 0;
    if (navMap && typeof navMap.setBearing === 'function') {
      const normalized = ((currentMapBearing % 360) + 360) % 360;
      runProgrammaticMapAction(() => {
        navMap.setBearing(normalized);
      });
    }
    if (navHeadingNeedleEl) {
      navHeadingNeedleEl.style.transform = `rotate(${currentMapBearing.toFixed(1)}deg)`;
    }
  }

  function resetNavMapToNorth() {
    setNavMapBearingSafe(0);
  }

  function updateHeadingButtonUi() {
    if (!btnNavHeading) return;
    btnNavHeading.setAttribute('aria-pressed', String(isHeadingUp));
    if (navHeadingLabelEl) {
      navHeadingLabelEl.textContent = isHeadingUp ? 'Sürüş Yönü' : 'Kuzey';
    }
  }

  function updatePerspectiveButtonUi(isEngaged) {
    if (!btnNavPerspective) return;
    btnNavPerspective.setAttribute('aria-pressed', String(is25DEnabled));
    btnNavPerspective.dataset.engaged = String(Boolean(isEngaged));
    if (navPerspectiveLabelEl) {
      navPerspectiveLabelEl.textContent = is25DEnabled ? '2.5D' : '2D';
    }
  }

  function updateMapPerspective() {
    const shouldBe25D =
      is25DEnabled === true &&
      isHeadingUp === true &&
      isNavAutoFollow === true &&
      isTripReplay === false &&
      isCustomStart === false;

    if (navMapEl) {
      navMapEl.classList.toggle('map-perspective-25d', shouldBe25D);
    }
    if (mapHorizonVignetteEl) {
      mapHorizonVignetteEl.hidden = !shouldBe25D;
      mapHorizonVignetteEl.classList.toggle('is-active', shouldBe25D);
    }
    updatePerspectiveButtonUi(shouldBe25D);
  }

  function applyNavHeadingBearing() {
    if (!navMap) return;
    if (!isHeadingUp || isTripReplay || isCustomStart) {
      resetNavMapToNorth();
      return;
    }
    if (!isNavAutoFollow) return;
    const targetBearing =
      smoothedHeadingDeg !== null ? -smoothedHeadingDeg : 0;
    setNavMapBearingSafe(targetBearing);
  }

  function updateHeadingFromGps(lat, lon, rawHeading, rawSpeedKmh) {
    // 3 km/s altında haritayı döndürme; son geçerli yön açısını koru
    if (rawSpeedKmh < NAV_HEADING_MIN_SPEED_KMH) {
      if (!lastHeadingGpsPoint) {
        lastHeadingGpsPoint = { lat, lon };
      }
      return;
    }

    let candidateDeg = null;
    if (
      typeof rawHeading === 'number' &&
      !Number.isNaN(rawHeading) &&
      Number.isFinite(rawHeading) &&
      rawHeading >= 0
    ) {
      candidateDeg = ((rawHeading % 360) + 360) % 360;
      lastHeadingGpsPoint = { lat, lon };
    } else if (lastHeadingGpsPoint) {
      const movedM = haversineMeters(
        lastHeadingGpsPoint.lat,
        lastHeadingGpsPoint.lon,
        lat,
        lon
      );
      if (movedM >= NAV_HEADING_MIN_DIST_M) {
        candidateDeg = computeBearingDeg(
          lastHeadingGpsPoint.lat,
          lastHeadingGpsPoint.lon,
          lat,
          lon
        );
        lastHeadingGpsPoint = { lat, lon };
      } else {
        return;
      }
    } else {
      lastHeadingGpsPoint = { lat, lon };
      return;
    }

    currentHeadingDeg = candidateDeg;

    if (smoothedHeadingDeg === null) {
      smoothedHeadingDeg = candidateDeg;
    } else {
      // 359° <-> 0° geçişlerinde en kısa açısal farkla yumuşat ve < 4° sapmaları yok say
      const delta = ((candidateDeg - smoothedHeadingDeg + 540) % 360) - 180;
      if (Math.abs(delta) < NAV_HEADING_DEADBAND_DEG) {
        return;
      }
      smoothedHeadingDeg = ((smoothedHeadingDeg + delta * 0.45) % 360 + 360) % 360;
    }

    if (navPageOpen && isHeadingUp && isNavAutoFollow && !isCustomStart && !isTripReplay) {
      applyNavHeadingBearing();
    }
  }

  function initNavMapIfNeeded() {
    if (navMap || !navMapEl) return Boolean(navMap);

    if (typeof L === 'undefined') {
      showNavMapStatus(
        'Harita kütüphanesi yüklenemedi. İnternet bağlantınızı kontrol edin.'
      );
      return false;
    }

    const startLat = lastCoords ? lastCoords.lat : 39.0;
    const startLon = lastCoords ? lastCoords.lon : 35.0;
    const startZoom = lastCoords ? computeDynamicNavZoom(lastRawSpeedKmh, Infinity) : 6;

    navMap = L.map(navMapEl, {
      center: [startLat, startLon],
      zoom: startZoom,
      zoomSnap: 0.1,
      zoomDelta: 0.5,
      rotate: true,
      touchRotate: false,
      bearing: 0,
      zoomControl: false,
      attributionControl: true
    });

    navTileLayer = L.tileLayer(
      'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap'
      }
    ).addTo(navMap);

    navTileLayer.on('tileerror', () => {
      if (!navigator.onLine) {
        showNavMapStatus(
          'İnternet bağlantısı yok. Harita karoları ve rota için bağlantı gerekli.'
        );
      }
    });

    navMap.on('dragstart', () => {
      pauseNavAutoFollow();
    });

    navMap.on('zoomstart', () => {
      if (isProgrammaticMapMove || isTripReplay) return;
      pauseNavAutoFollow();
    });

    navMap.on('click', (e) => {
      if (!e || !e.latlng) return;
      if (isTripReplay) {
        jumpReplayToNearestLatLng(e.latlng.lat, e.latlng.lng);
        return;
      }
      // Canlı GPS sürüşündeyken yanlış dokunmayla aktif rotayı bozma
      if (navActive && !isCustomStart) return;

      const { lat, lng } = e.latlng;
      const coordLabel = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
      hideNavSearchResults();

      if (navActiveField === 'start') {
        setCustomStartPoint(lat, lng, `Seçilen Başlangıç (${coordLabel})`, true);
      } else {
        if (navDestInputEl) navDestInputEl.value = coordLabel;
        if (btnNavClearSearch) btnNavClearSearch.hidden = false;
        startNavigationTo(lat, lng, 'Haritada Seçilen Nokta');
      }
    });

    if (lastCoords) {
      updateNavVehicleMarker(lastCoords.lat, lastCoords.lon);
    }

    return true;
  }

  function updateNavVehicleMarker(lat, lon, forceCamera = false) {
    if (!navMap || typeof L === 'undefined') return;
    const heading =
      smoothedHeadingDeg !== null
        ? smoothedHeadingDeg
        : lastValidHeading !== null
          ? lastValidHeading
          : 0;
    const screenArrowDeg = heading + currentMapBearing;

    if (!navVehicleMarker) {
      navVehicleMarker = L.marker([lat, lon], {
        icon: L.divIcon({
          className: 'nav-vehicle-marker user-location-marker',
          html: buildVehicleMarkerHtml(screenArrowDeg, lastRawSpeedKmh),
          iconSize: [56, 56],
          iconAnchor: [28, 28]
        }),
        zIndexOffset: 500
      }).addTo(navMap);
    } else {
      navVehicleMarker.setLatLng([lat, lon]);
      const el = navVehicleMarker.getElement();
      const arrow = el ? el.querySelector('.nav-vehicle-arrow') : null;
      if (arrow) {
        const { glowOpacity, haloScale } = getVehicleGlowMetrics(lastRawSpeedKmh);
        arrow.style.transform = `rotate(${screenArrowDeg.toFixed(1)}deg)`;
        arrow.style.setProperty('--loc-glow-opacity', glowOpacity.toFixed(2));
        arrow.style.setProperty('--loc-halo-scale', haloScale.toFixed(2));
      }
    }

    if (isNavAutoFollow && navPageOpen && !isCustomStart && !isTripReplay) {
      applyDynamicNavCamera(lat, lon, forceCamera);
      applyNavHeadingBearing();
    }
  }

  function updateNavStartMarker() {
    if (!navMap || typeof L === 'undefined') return;

    if (navStartMarker) {
      navMap.removeLayer(navStartMarker);
      navStartMarker = null;
    }

    if (isCustomStart && navCustomStart) {
      navStartMarker = L.marker([navCustomStart.lat, navCustomStart.lon], {
        icon: L.divIcon({
          className: 'nav-start-marker',
          html: '<div class="nav-start-pin"></div>',
          iconSize: [22, 22],
          iconAnchor: [11, 11]
        }),
        zIndexOffset: 420
      }).addTo(navMap);
    }
  }

  function updateUseGpsButtonState() {
    if (!btnNavUseGps) return;
    btnNavUseGps.setAttribute('aria-pressed', String(!isCustomStart));
  }

  function useLiveGpsStart(recalculateIfDest = true) {
    isCustomStart = false;
    navCustomStart = null;
    updateUseGpsButtonState();
    updateNavStartMarker();
    if (navStartInputEl) {
      navStartInputEl.value = 'Mevcut Konumum';
    }
    hideNavSearchResults();

    if (recalculateIfDest && navDestination) {
      startNavigationTo(
        navDestination.lat,
        navDestination.lon,
        navDestination.name
      );
    } else if (navMap && lastCoords) {
      isNavAutoFollow = true;
      if (btnNavRecenter) btnNavRecenter.hidden = true;
      applyDynamicNavCamera(lastCoords.lat, lastCoords.lon, true);
      applyNavHeadingBearing();
    }
    updateMapPerspective();
  }

  function setCustomStartPoint(lat, lon, name, triggerRoute = true) {
    isCustomStart = true;
    navCustomStart = { lat, lon, name };
    isNavAutoFollow = false;
    resetNavMapToNorth();
    updateMapPerspective();
    updateUseGpsButtonState();
    if (navStartInputEl) {
      navStartInputEl.value = name;
    }
    updateNavStartMarker();

    if (triggerRoute && navDestination) {
      startNavigationTo(
        navDestination.lat,
        navDestination.lon,
        navDestination.name
      );
    } else if (navMap) {
      runProgrammaticMapAction(() => {
        navMap.setView([lat, lon], Math.max(navMap.getZoom(), 14), {
          animate: true
        });
      });
    }
  }

  function swapNavOriginAndDestination() {
    hideNavSearchResults();

    if (isCustomStart && navCustomStart && navDestination) {
      const oldStart = navCustomStart;
      const oldDest = navDestination;
      navCustomStart = oldDest;
      navDestination = oldStart;
      if (navStartInputEl) navStartInputEl.value = navCustomStart.name;
      if (navDestInputEl) navDestInputEl.value = navDestination.name;
      if (btnNavClearSearch) btnNavClearSearch.hidden = false;
      updateNavStartMarker();
      startNavigationTo(navDestination.lat, navDestination.lon, navDestination.name);
      return;
    }

    if (!isCustomStart && navDestination) {
      const oldDest = navDestination;
      isCustomStart = true;
      navCustomStart = oldDest;
      isNavAutoFollow = false;
      resetNavMapToNorth();
      updateMapPerspective();
      updateUseGpsButtonState();
      if (navStartInputEl) navStartInputEl.value = navCustomStart.name;
      updateNavStartMarker();

      if (lastCoords) {
        const gpsLabel = lastKnownLocation || 'Mevcut Konumum';
        navDestination = {
          lat: lastCoords.lat,
          lon: lastCoords.lon,
          name: gpsLabel
        };
        if (navDestInputEl) navDestInputEl.value = gpsLabel;
        if (btnNavClearSearch) btnNavClearSearch.hidden = false;
        startNavigationTo(navDestination.lat, navDestination.lon, navDestination.name);
      } else {
        navDestination = null;
        if (navDestInputEl) navDestInputEl.value = '';
        if (btnNavClearSearch) btnNavClearSearch.hidden = true;
      }
      return;
    }

    if (isCustomStart && navCustomStart && !navDestination) {
      const movedToDest = navCustomStart;
      isCustomStart = false;
      navCustomStart = null;
      navDestination = movedToDest;
      updateUseGpsButtonState();
      updateNavStartMarker();
      if (navStartInputEl) navStartInputEl.value = 'Mevcut Konumum';
      if (navDestInputEl) navDestInputEl.value = movedToDest.name;
      if (btnNavClearSearch) btnNavClearSearch.hidden = false;
      if (lastCoords) {
        startNavigationTo(movedToDest.lat, movedToDest.lon, movedToDest.name);
      }
      updateMapPerspective();
    }
  }

  function refreshNavThemeColors() {
    const accent = getActiveAccentColor();
    if (navRouteLine) navRouteLine.setStyle({ color: accent });
    if (navRouteGlow) navRouteGlow.setStyle({ color: accent });
    if (navVehicleMarker && lastCoords) {
      const heading =
        smoothedHeadingDeg !== null
          ? smoothedHeadingDeg
          : lastValidHeading !== null
            ? lastValidHeading
            : 0;
      const screenArrowDeg = heading + currentMapBearing;
      navVehicleMarker.setIcon(
        L.divIcon({
          className: 'nav-vehicle-marker user-location-marker',
          html: buildVehicleMarkerHtml(screenArrowDeg, lastRawSpeedKmh),
          iconSize: [56, 56],
          iconAnchor: [28, 28]
        })
      );
    }
  }

  function drawNavRouteOnMap(coords, dest) {
    if (!navMap || typeof L === 'undefined') return;

    if (navRouteGlow) {
      navMap.removeLayer(navRouteGlow);
      navRouteGlow = null;
    }
    if (navRouteLine) {
      navMap.removeLayer(navRouteLine);
      navRouteLine = null;
    }
    if (navDestMarker) {
      navMap.removeLayer(navDestMarker);
      navDestMarker = null;
    }

    const accent = getActiveAccentColor();

    if (Array.isArray(coords) && coords.length >= 2) {
      navRouteGlow = L.polyline(coords, {
        color: accent,
        weight: 11,
        opacity: 0.24,
        lineCap: 'round',
        lineJoin: 'round'
      }).addTo(navMap);

      navRouteLine = L.polyline(coords, {
        color: accent,
        weight: 5,
        opacity: 0.96,
        lineCap: 'round',
        lineJoin: 'round'
      }).addTo(navMap);
    }

    if (dest) {
      navDestMarker = L.marker([dest.lat, dest.lon], {
        icon: L.divIcon({
          className: 'nav-dest-marker',
          html: '<div class="nav-dest-pin"></div>',
          iconSize: [22, 22],
          iconAnchor: [11, 11]
        }),
        zIndexOffset: 400
      }).addTo(navMap);
    }
  }

  function distancePointToSegmentMeters(lat, lon, lat1, lon1, lat2, lon2) {
    const avgLatRad = (((lat1 + lat2) / 2) * Math.PI) / 180;
    const mPerDegLat = 111320;
    const mPerDegLon = 111320 * Math.cos(avgLatRad);

    const px = (lon - lon1) * mPerDegLon;
    const py = (lat - lat1) * mPerDegLat;
    const dx = (lon2 - lon1) * mPerDegLon;
    const dy = (lat2 - lat1) * mPerDegLat;

    const lenSq = dx * dx + dy * dy;
    let t = 0;
    if (lenSq > 0) {
      t = Math.max(0, Math.min(1, (px * dx + py * dy) / lenSq));
    }
    const projX = t * dx;
    const projY = t * dy;
    return Math.hypot(px - projX, py - projY);
  }

  function distanceToPolylineMeters(lat, lon, polyline) {
    if (!Array.isArray(polyline) || polyline.length < 2) return 0;
    let minDist = Infinity;
    for (let i = 0; i < polyline.length - 1; i++) {
      const a = polyline[i];
      const b = polyline[i + 1];
      const d = distancePointToSegmentMeters(lat, lon, a[0], a[1], b[0], b[1]);
      if (d < minDist) minDist = d;
    }
    return minDist;
  }

  function updateNavGuidanceUI(lat, lon, accuracy) {
    if (!navActive || navSteps.length === 0) {
      if (navMiniBannerEl) navMiniBannerEl.hidden = true;
      if (btnNav) btnNav.classList.remove('is-active');
      return;
    }

    if (btnNav) btnNav.classList.add('is-active');

    let step = navSteps[navCurrentStepIndex];
    let distToStep = haversineMeters(lat, lon, step.lat, step.lon);

    // Adım tamamlandıysa (< 35 m) sıradaki manevraya geç
    while (
      distToStep < NAV_STEP_ARRIVE_M &&
      navCurrentStepIndex < navSteps.length - 1
    ) {
      navCurrentStepIndex += 1;
      step = navSteps[navCurrentStepIndex];
      distToStep = haversineMeters(lat, lon, step.lat, step.lon);
    }

    navNextManeuverDistM = distToStep;

    const desc = describeOsrmStepTR(step);
    const svgPath = NAV_MANEUVER_SVG[desc.icon] || NAV_MANEUVER_SVG.straight;
    const isFinalStep =
      step.type === 'arrive' || navCurrentStepIndex === navSteps.length - 1;

    // Kalan toplam mesafe ve süre
    let totalRemDist = distToStep;
    let totalRemDur =
      step.distance > 0
        ? (Math.min(distToStep, step.distance) / step.distance) * step.duration
        : 0;
    for (let i = navCurrentStepIndex + 1; i < navSteps.length; i++) {
      totalRemDist += navSteps[i].distance;
      totalRemDur += navSteps[i].duration;
    }

    const distShort = formatNavDistanceShort(distToStep);
    const roadLabel =
      step.name || (navDestination ? navDestination.name : 'Rota');

    let primaryText;
    let miniText;
    if (isFinalStep && distToStep < NAV_STEP_ARRIVE_M) {
      primaryText = 'Hedefe ulaştınız';
      miniText = `Hedefe ulaştınız · ${roadLabel}`;
      if (!step.spokenArrive) {
        step.spokenArrive = true;
        speakNavTR('Hedefe ulaştınız');
      }
    } else {
      primaryText =
        step.type === 'arrive'
          ? `${distShort} sonra hedefe ulaşacaksınız`
          : `${distShort} sonra ${desc.action}`;
      miniText = step.name
        ? `${desc.shortAction} · ${step.name}`
        : desc.shortAction;

      // Sesli yaklaşma eşikleri (~300 m ve ~80 m)
      if (!step.spoken300 && distToStep <= 320 && distToStep > 120) {
        step.spoken300 = true;
        speakNavTR(
          step.type === 'arrive'
            ? '300 metre sonra hedefe ulaşacaksınız'
            : `300 metre sonra ${desc.action}`
        );
      } else if (!step.spoken80 && distToStep <= 95) {
        step.spoken80 = true;
        speakNavTR(
          step.type === 'arrive'
            ? '80 metre sonra hedefe ulaşacaksınız'
            : `80 metre sonra ${desc.action}`
        );
      }
    }

    // Navigasyon sayfası adım kartı ve alt özet
    if (navTurnSvgEl) navTurnSvgEl.innerHTML = svgPath;
    if (navTurnPrimaryEl) navTurnPrimaryEl.textContent = primaryText;
    if (navTurnRoadEl) navTurnRoadEl.textContent = roadLabel;
    if (navRemDistEl) navRemDistEl.textContent = formatNavDistanceShort(totalRemDist);
    if (navRemTimeEl) navRemTimeEl.textContent = formatNavDurationTR(totalRemDur);
    if (navEtaEl) navEtaEl.textContent = formatNavEta(totalRemDur);

    // Kokpit mini rota şeridi
    if (navMiniIconEl) navMiniIconEl.innerHTML = svgPath;
    if (navMiniDistEl) {
      navMiniDistEl.textContent =
        isFinalStep && distToStep < NAV_STEP_ARRIVE_M ? 'VARILDI' : distShort;
    }
    if (navMiniTextEl) navMiniTextEl.textContent = miniText;
    if (navMiniBannerEl) navMiniBannerEl.hidden = false;

    // Rotadan sapma kontrolü (> 60 m, en az 10 sn aralıkla otomatik yeniden rotalama)
    const hasGoodAcc =
      typeof accuracy === 'number' &&
      Number.isFinite(accuracy) &&
      accuracy < TRIP_MAX_ACCURACY_M;
    const now = Date.now();
    if (
      hasGoodAcc &&
      !navIsRouting &&
      navigator.onLine &&
      navDestination &&
      navRouteCoords.length >= 2 &&
      now - navLastRerouteTime >= NAV_REROUTE_COOLDOWN_MS &&
      !(isFinalStep && distToStep < NAV_STEP_ARRIVE_M)
    ) {
      const offDist = distanceToPolylineMeters(lat, lon, navRouteCoords);
      if (offDist > NAV_OFF_ROUTE_M) {
        navLastRerouteTime = now;
        speakNavTR('Rota yeniden hesaplanıyor');
        calculateOsrmRoute(lat, lon, navDestination, true);
      }
    }
  }

  async function calculateOsrmRoute(fromLat, fromLon, dest, isReroute = false) {
    if (!navigator.onLine) {
      showNavMapStatus(
        'İnternet bağlantısı yok. Rota hesaplamak için bağlantı gerekli.'
      );
      return;
    }

    navIsRouting = true;
    showNavMapStatus(
      isReroute ? 'Rota yeniden hesaplanıyor...' : 'Rota hesaplanıyor...'
    );

    try {
      const coordParts = [`${encodeURIComponent(fromLon)},${encodeURIComponent(fromLat)}`];
      if (activeWaypoint) {
        coordParts.push(
          `${encodeURIComponent(activeWaypoint.lon)},${encodeURIComponent(activeWaypoint.lat)}`
        );
      }
      coordParts.push(`${encodeURIComponent(dest.lon)},${encodeURIComponent(dest.lat)}`);

      const url =
        `https://router.project-osrm.org/route/v1/driving/` +
        coordParts.join(';') +
        `?overview=full&geometries=geojson&steps=true`;

      const data = await fetchJsonWithTimeout(url, 10000);
      const route = data?.routes?.[0];
      const allLegs = Array.isArray(route?.legs) ? route.legs : [];
      const rawCoords = route?.geometry?.coordinates;

      if (!route || allLegs.length === 0 || !Array.isArray(rawCoords) || rawCoords.length < 2) {
        throw new Error('Rota bulunamadı');
      }

      navRouteCoords = rawCoords.map((pair) => [pair[1], pair[0]]);
      navSteps = [];
      allLegs.forEach((legItem, legIdx) => {
        const legSteps = Array.isArray(legItem.steps) ? legItem.steps : [];
        const isLastLeg = legIdx === allLegs.length - 1;
        for (const st of legSteps) {
          const rawType = st.maneuver?.type || '';
          const stepType =
            !isLastLeg && rawType === 'arrive' ? 'waypoint' : rawType;
          navSteps.push({
            lat: st.maneuver?.location?.[1] ?? dest.lat,
            lon: st.maneuver?.location?.[0] ?? dest.lon,
            distance: typeof st.distance === 'number' ? st.distance : 0,
            duration: typeof st.duration === 'number' ? st.duration : 0,
            type: stepType,
            modifier: st.maneuver?.modifier || '',
            exit: st.maneuver?.exit || null,
            name:
              stepType === 'waypoint' && activeWaypoint
                ? activeWaypoint.name
                : st.name || '',
            spoken300: false,
            spoken80: false,
            spokenArrive: false
          });
        }
      });

      if (navSteps.length === 0) {
        navSteps.push({
          lat: dest.lat,
          lon: dest.lon,
          distance: route.distance || 0,
          duration: route.duration || 0,
          type: 'arrive',
          modifier: '',
          exit: null,
          name: dest.name,
          spoken300: false,
          spoken80: false,
          spokenArrive: false
        });
      }

      // Yeni rota hesaplandığında eski koridor pinlerini ve önbelleğini temizle
      invalidateCorridorForNewRoute();

      navDestination = dest;
      navActive = true;
      navCurrentStepIndex = navSteps.length > 1 ? 1 : 0;
      updateNavWaypointUi();
      updateCorridorButtonVisibility();

      if (isCustomStart) {
        // Özel başlangıç önizleme modu: arama kartı görünür kalsın, canlı GPS kadrajı bozmasın
        isNavAutoFollow = false;
        navNextManeuverDistM = Infinity;
        resetNavMapToNorth();
        updateMapPerspective();
        if (btnNavRecenter) btnNavRecenter.hidden = false;
        if (navSearchCardEl) navSearchCardEl.hidden = false;
        if (navTurnCardEl) navTurnCardEl.hidden = true;
        if (navBottomPanelEl) navBottomPanelEl.hidden = false;
        if (navMiniBannerEl) navMiniBannerEl.hidden = true;
        if (btnNav) btnNav.classList.add('is-active');
        showNavMapStatus('');

        drawNavRouteOnMap(navRouteCoords, dest);
        updateNavStartMarker();

        const totalDist = typeof route.distance === 'number' ? route.distance : 0;
        const totalDur = typeof route.duration === 'number' ? route.duration : 0;
        if (navRemDistEl) navRemDistEl.textContent = formatNavDistanceShort(totalDist);
        if (navRemTimeEl) navRemTimeEl.textContent = formatNavDurationTR(totalDur);
        if (navEtaEl) navEtaEl.textContent = formatNavEta(totalDur);

        if (navMap && navRouteLine) {
          runProgrammaticMapAction(() => {
            navMap.fitBounds(navRouteLine.getBounds(), { padding: [40, 40] });
          });
        }
      } else {
        isNavAutoFollow = true;
        if (btnNavRecenter) btnNavRecenter.hidden = true;
        if (navSearchCardEl) navSearchCardEl.hidden = true;
        if (navTurnCardEl) navTurnCardEl.hidden = false;
        if (navBottomPanelEl) navBottomPanelEl.hidden = false;
        showNavMapStatus('');
        updateMapPerspective();

        drawNavRouteOnMap(navRouteCoords, dest);
        updateNavStartMarker();
        updateNavGuidanceUI(fromLat, fromLon, 10);
        updateNavVehicleMarker(fromLat, fromLon, true);

        if (!isReroute && navMap && navRouteLine) {
          runProgrammaticMapAction(() => {
            navMap.fitBounds(navRouteLine.getBounds(), { padding: [36, 36] });
          });
          setTimeout(() => {
            if (
              navMap &&
              navPageOpen &&
              navActive &&
              !isCustomStart &&
              !isTripReplay &&
              lastCoords &&
              isNavAutoFollow
            ) {
              applyDynamicNavCamera(lastCoords.lat, lastCoords.lon, true);
            }
          }, 1600);
        }

        if (!isReroute) {
          const firstStep = navSteps[navCurrentStepIndex];
          const firstDesc = describeOsrmStepTR(firstStep);
          speakNavTR(`Rota başlatıldı. ${firstDesc.action}`);
        }
      }
    } catch (_) {
      showNavMapStatus(
        'Rota servisine ulaşılamadı. Bağlantınızı kontrol edip tekrar deneyin.'
      );
    } finally {
      navIsRouting = false;
    }
  }

  function startNavigationTo(lat, lon, name) {
    let fromLat;
    let fromLon;

    if (isCustomStart && navCustomStart) {
      fromLat = navCustomStart.lat;
      fromLon = navCustomStart.lon;
    } else if (lastCoords) {
      fromLat = lastCoords.lat;
      fromLon = lastCoords.lon;
    } else {
      showNavMapStatus(
        'Mevcut GPS konumunuz henüz alınamadı. Başlangıç noktasını elle seçebilir veya GPS kilidi bekleyebilirsiniz.'
      );
      return;
    }

    navLastRerouteTime = Date.now();
    calculateOsrmRoute(fromLat, fromLon, { lat, lon, name }, false);
  }

  function stopNavigation() {
    navActive = false;
    navDestination = null;
    activeWaypoint = null;
    navRouteCoords = [];
    navSteps = [];
    navCurrentStepIndex = 0;
    navNextManeuverDistM = Infinity;

    invalidateCorridorForNewRoute();
    updateNavWaypointUi();
    updateCorridorButtonVisibility();

    if (navMap) {
      if (navRouteGlow) {
        navMap.removeLayer(navRouteGlow);
        navRouteGlow = null;
      }
      if (navRouteLine) {
        navMap.removeLayer(navRouteLine);
        navRouteLine = null;
      }
      if (navDestMarker) {
        navMap.removeLayer(navDestMarker);
        navDestMarker = null;
      }
      if (navWaypointMarker) {
        navMap.removeLayer(navWaypointMarker);
        navWaypointMarker = null;
      }
    }

    if (navSearchCardEl) navSearchCardEl.hidden = false;
    if (navTurnCardEl) navTurnCardEl.hidden = true;
    if (navBottomPanelEl) navBottomPanelEl.hidden = true;
    if (navMiniBannerEl) navMiniBannerEl.hidden = true;
    if (btnNav) btnNav.classList.remove('is-active');
    showNavMapStatus('');

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch (_) {
        // Sessizce geç
      }
    }

    if (navMap && navPageOpen) {
      setTimeout(() => navMap && navMap.invalidateSize(), 120);
    }
    updateMapPerspective();
  }

  function hideNavSearchResults() {
    if (navSearchResultsEl) {
      navSearchResultsEl.hidden = true;
      navSearchResultsEl.innerHTML = '';
    }
  }

  function parsePhotonResults(data) {
    const features = Array.isArray(data?.features) ? data.features : [];
    const results = [];

    for (const feat of features) {
      const coords = feat?.geometry?.coordinates;
      const props = feat?.properties || {};
      if (!Array.isArray(coords) || coords.length < 2) continue;

      const lon = Number(coords[0]);
      const lat = Number(coords[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

      const streetLine = [props.street, props.housenumber]
        .filter(Boolean)
        .join(' ')
        .trim();
      const title = (
        props.name ||
        streetLine ||
        props.district ||
        props.city ||
        props.county ||
        props.state ||
        ''
      ).trim();
      if (!title) continue;

      const subParts = [];
      const seen = new Set([title.toLocaleLowerCase('tr-TR')]);
      const candidates = [
        props.name ? streetLine : '',
        props.district || props.locality || '',
        props.county || '',
        props.city || '',
        props.state || '',
        props.country || ''
      ];

      for (const raw of candidates) {
        const clean = typeof raw === 'string' ? raw.trim() : '';
        if (!clean) continue;
        const key = clean.toLocaleLowerCase('tr-TR');
        if (seen.has(key)) continue;
        seen.add(key);
        subParts.push(clean);
        if (subParts.length >= 3) break;
      }

      results.push({
        lat,
        lon,
        title,
        sub: subParts.join(', ')
      });
    }

    return results;
  }

  function parseNominatimResults(items) {
    if (!Array.isArray(items)) return [];
    const results = [];

    for (const item of items) {
      const lat = Number.parseFloat(item?.lat);
      const lon = Number.parseFloat(item?.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

      const full = typeof item.display_name === 'string' ? item.display_name : '';
      const parts = full
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean);
      const title = (item.name || parts[0] || '').trim();
      if (!title) continue;

      const sub = parts
        .filter(
          (p) => p.toLocaleLowerCase('tr-TR') !== title.toLocaleLowerCase('tr-TR')
        )
        .slice(0, 3)
        .join(', ');

      results.push({ lat, lon, title, sub });
    }

    return results;
  }

  function buildLiveGpsOptionMarkup() {
    return (
      `<button type="button" class="np-result-item np-result-gps" data-use-gps="true">` +
        `<svg class="icon icon-outline" viewBox="0 0 24 24" aria-hidden="true">` +
          `<circle cx="12" cy="12" r="3"/>` +
          `<path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>` +
        `</svg>` +
        `<span class="np-result-title">Mevcut Konumum (Canlı GPS)</span>` +
      `</button>`
    );
  }

  function showStartGpsOnlyDropdown() {
    if (!navSearchResultsEl) return;
    navSearchResultsEl.innerHTML = buildLiveGpsOptionMarkup();
    navSearchResultsEl.hidden = false;
  }

  async function searchPlaces(query, field = navActiveField) {
    if (!navSearchResultsEl) return;

    const isStartField = field === 'start';
    const gpsPrefix = isStartField ? buildLiveGpsOptionMarkup() : '';
    const cleanQuery = typeof query === 'string' ? query.trim() : '';

    if (
      cleanQuery.length < 2 ||
      (isStartField && cleanQuery.toLocaleLowerCase('tr-TR') === 'mevcut konumum')
    ) {
      if (isStartField) {
        showStartGpsOnlyDropdown();
      } else {
        hideNavSearchResults();
      }
      return;
    }

    if (!navigator.onLine) {
      navSearchResultsEl.innerHTML =
        `${gpsPrefix}<div class="np-result-empty">Arama servisine ulaşılamadı</div>`;
      navSearchResultsEl.hidden = false;
      return;
    }

    if (navSearchAbortController) {
      navSearchAbortController.abort();
    }
    const controller = new AbortController();
    navSearchAbortController = controller;

    navSearchResultsEl.innerHTML =
      `${gpsPrefix}<div class="np-result-empty">Aranıyor...</div>`;
    navSearchResultsEl.hidden = false;

    let results = [];
    let photonFailed = false;
    let nominatimFailed = false;

    // 1. Birincil arama motoru: Photon (Komoot) API
    try {
      let photonUrl =
        `https://photon.komoot.io/api/?q=${encodeURIComponent(cleanQuery)}&limit=6`;
      if (
        lastCoords &&
        Number.isFinite(lastCoords.lat) &&
        Number.isFinite(lastCoords.lon)
      ) {
        photonUrl +=
          `&lat=${encodeURIComponent(lastCoords.lat)}` +
          `&lon=${encodeURIComponent(lastCoords.lon)}`;
      }

      const photonResp = await fetch(photonUrl, {
        signal: controller.signal,
        headers: { Accept: 'application/json' }
      });
      if (!photonResp.ok) throw new Error(`HTTP ${photonResp.status}`);
      const photonData = await photonResp.json();
      results = parsePhotonResults(photonData);
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      photonFailed = true;
    }

    // 2. Yedek arama motoru: Photon başarısızsa veya boş döndüyse Nominatim
    if (results.length === 0) {
      try {
        const nomUrl =
          `https://nominatim.openstreetmap.org/search` +
          `?format=jsonv2&accept-language=tr&limit=6&q=${encodeURIComponent(cleanQuery)}`;

        const nomResp = await fetch(nomUrl, {
          signal: controller.signal,
          headers: { Accept: 'application/json' }
        });
        if (!nomResp.ok) throw new Error(`HTTP ${nomResp.status}`);
        const nomData = await nomResp.json();
        results = parseNominatimResults(nomData);
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        nominatimFailed = true;
      }
    }

    if (navSearchAbortController !== controller) return;

    if (results.length === 0) {
      const msg =
        photonFailed && nominatimFailed
          ? 'Arama servisine ulaşılamadı'
          : 'Sonuç bulunamadı';
      navSearchResultsEl.innerHTML =
        `${gpsPrefix}<div class="np-result-empty">${msg}</div>`;
      navSearchResultsEl.hidden = false;
      return;
    }

    navSearchResultsEl.innerHTML =
      gpsPrefix +
      results
        .map(
          (item) =>
            `<button type="button" class="np-result-item" data-lat="${item.lat}" data-lon="${item.lon}" data-name="${escapeHtml(item.title)}">` +
              `<span class="np-result-title">${escapeHtml(item.title)}</span>` +
              `<span class="np-result-sub">${escapeHtml(item.sub)}</span>` +
            `</button>`
        )
        .join('');
    navSearchResultsEl.hidden = false;
  }

  function openNavPage() {
    if (!navPageEl || navPageOpen) return;

    if (elevModalOpen) closeElevationModal();
    if (tripsPageOpen) closeTripsPage(false);
    if (weatherPageOpen) closeWeatherPage(false);

    navPageOpen = true;
    navPageEl.classList.add('is-open');
    navPageEl.setAttribute('aria-hidden', 'false');

    try {
      window.history.pushState({ telemetrixView: 'nav' }, '');
      navHistoryPushed = true;
    } catch (_) {
      navHistoryPushed = false;
    }

    updateUseGpsButtonState();

    if (!navigator.onLine) {
      showNavMapStatus(
        'İnternet bağlantısı yok. Çevrimdışı hız ve günlük takibi çalışmaya devam eder.'
      );
    } else if (!navIsRouting) {
      showNavMapStatus('');
    }

    requestAnimationFrame(() => {
      if (initNavMapIfNeeded()) {
        navMap.invalidateSize();
        updateNavStartMarker();
        setTimeout(() => {
          if (navMap && navPageOpen) {
            navMap.invalidateSize();
            if (isCustomStart && navActive && navRouteLine) {
              runProgrammaticMapAction(() => {
                navMap.fitBounds(navRouteLine.getBounds(), { padding: [40, 40] });
              });
            } else if (lastCoords && isNavAutoFollow && !isCustomStart && !isTripReplay) {
              updateNavVehicleMarker(lastCoords.lat, lastCoords.lon, true);
            }
            updateMapPerspective();
          }
        }, 280);
      }
    });
  }

  function closeNavPage(fromPopState = false) {
    if (!navPageEl || !navPageOpen) return;

    if (isTripReplay) {
      exitTripReplayMode(false);
    }

    hideNavSearchResults();
    navPageOpen = false;
    navPageEl.classList.remove('is-open');
    navPageEl.setAttribute('aria-hidden', 'true');

    if (!fromPopState && navHistoryPushed) {
      navHistoryPushed = false;
      try {
        window.history.back();
      } catch (_) {
        // Sessizce geç
      }
    } else if (fromPopState) {
      navHistoryPushed = false;
    }
  }

  function setupNavigation() {
    try {
      const savedVoice = window.localStorage.getItem(NAV_VOICE_STORAGE_KEY);
      if (savedVoice === 'false') navVoiceEnabled = false;
    } catch (_) {
      // Varsayılan açık
    }
    updateNavVoiceButton();

    if (btnNav) btnNav.addEventListener('click', openNavPage);
    if (navMiniBannerEl) navMiniBannerEl.addEventListener('click', openNavPage);
    if (btnNavBack) {
      btnNavBack.addEventListener('click', () => {
        if (isTripReplay && replayOpenedFromTrips) {
          exitTripReplayMode(true);
        } else {
          closeNavPage(false);
        }
      });
    }

    if (btnNavVoice) {
      btnNavVoice.addEventListener('click', () => {
        navVoiceEnabled = !navVoiceEnabled;
        updateNavVoiceButton();
        try {
          window.localStorage.setItem(NAV_VOICE_STORAGE_KEY, String(navVoiceEnabled));
        } catch (_) {
          // Sessizce geç
        }
        if (navVoiceEnabled) {
          speakNavTR('Sesli yönlendirme açıldı');
        } else if ('speechSynthesis' in window) {
          try {
            window.speechSynthesis.cancel();
          } catch (_) {
            // Sessizce geç
          }
        }
      });
    }

    if (navStartInputEl) {
      const triggerStartSearch = () => {
        navActiveField = 'start';
        if (navSearchDebounceTimer) clearTimeout(navSearchDebounceTimer);
        searchPlaces(navStartInputEl.value, 'start');
      };

      navStartInputEl.addEventListener('focus', () => {
        navActiveField = 'start';
        try {
          navStartInputEl.select();
        } catch (_) {
          // Sessizce geç
        }
        showStartGpsOnlyDropdown();
      });

      navStartInputEl.addEventListener('click', () => {
        navActiveField = 'start';
        if (!navSearchResultsEl || navSearchResultsEl.hidden) {
          showStartGpsOnlyDropdown();
        }
      });

      navStartInputEl.addEventListener('input', () => {
        navActiveField = 'start';
        if (navSearchDebounceTimer) clearTimeout(navSearchDebounceTimer);
        const q = navStartInputEl.value.trim();
        if (q.length < 2) {
          showStartGpsOnlyDropdown();
          return;
        }
        navSearchDebounceTimer = setTimeout(() => {
          searchPlaces(q, 'start');
        }, NAV_SEARCH_DEBOUNCE_MS);
      });

      navStartInputEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          triggerStartSearch();
        }
      });

      navStartInputEl.addEventListener('search', triggerStartSearch);
    }

    if (btnNavUseGps) {
      btnNavUseGps.addEventListener('click', () => {
        useLiveGpsStart(true);
      });
    }

    if (btnNavSwap) {
      btnNavSwap.addEventListener('click', swapNavOriginAndDestination);
    }

    if (navDestInputEl) {
      const triggerImmediateSearch = () => {
        navActiveField = 'dest';
        if (navSearchDebounceTimer) clearTimeout(navSearchDebounceTimer);
        const q = navDestInputEl.value.trim();
        if (btnNavClearSearch) btnNavClearSearch.hidden = q.length === 0;
        if (q.length < 2) {
          hideNavSearchResults();
          return;
        }
        searchPlaces(q, 'dest');
      };

      navDestInputEl.addEventListener('focus', () => {
        navActiveField = 'dest';
      });

      navDestInputEl.addEventListener('input', () => {
        navActiveField = 'dest';
        const q = navDestInputEl.value.trim();
        if (btnNavClearSearch) btnNavClearSearch.hidden = q.length === 0;
        if (navSearchDebounceTimer) clearTimeout(navSearchDebounceTimer);
        if (q.length < 2) {
          hideNavSearchResults();
          return;
        }
        navSearchDebounceTimer = setTimeout(() => {
          searchPlaces(q, 'dest');
        }, NAV_SEARCH_DEBOUNCE_MS);
      });

      navDestInputEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          triggerImmediateSearch();
        }
      });

      navDestInputEl.addEventListener('search', () => {
        triggerImmediateSearch();
      });
    }

    if (btnNavClearSearch) {
      btnNavClearSearch.addEventListener('click', () => {
        navActiveField = 'dest';
        if (navDestInputEl) {
          navDestInputEl.value = '';
          navDestInputEl.focus();
        }
        btnNavClearSearch.hidden = true;
        hideNavSearchResults();
      });
    }

    if (navSearchResultsEl) {
      navSearchResultsEl.addEventListener('click', (e) => {
        const item = e.target.closest('.np-result-item');
        if (!item) return;

        if (item.dataset.useGps === 'true') {
          useLiveGpsStart(true);
          return;
        }

        const lat = Number.parseFloat(item.dataset.lat);
        const lon = Number.parseFloat(item.dataset.lon);
        const name = item.dataset.name || 'Konum';
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;

        hideNavSearchResults();

        if (navActiveField === 'start') {
          setCustomStartPoint(lat, lon, name, true);
          if (!navDestination && navDestInputEl) {
            navDestInputEl.focus();
          }
        } else {
          if (navDestInputEl) navDestInputEl.value = name;
          if (btnNavClearSearch) btnNavClearSearch.hidden = false;
          startNavigationTo(lat, lon, name);
        }
      });
    }

    try {
      const savedHeadingUp = window.localStorage.getItem(NAV_HEADING_UP_STORAGE_KEY);
      if (savedHeadingUp === 'true') isHeadingUp = true;
    } catch (_) {
      // Varsayılan kuzey sabit
    }
    updateHeadingButtonUi();

    try {
      const saved25D = window.localStorage.getItem(NAV_25D_STORAGE_KEY);
      if (saved25D === 'false') {
        is25DEnabled = false;
      } else {
        is25DEnabled = true;
      }
    } catch (_) {
      is25DEnabled = true;
    }
    updateMapPerspective();

    if (btnNavPerspective) {
      btnNavPerspective.addEventListener('click', () => {
        is25DEnabled = !is25DEnabled;
        try {
          window.localStorage.setItem(NAV_25D_STORAGE_KEY, String(is25DEnabled));
        } catch (_) {
          // Sessizce geç
        }
        updateMapPerspective();
      });
    }

    if (btnNavHeading) {
      btnNavHeading.addEventListener('click', () => {
        isHeadingUp = !isHeadingUp;
        updateHeadingButtonUi();
        try {
          window.localStorage.setItem(NAV_HEADING_UP_STORAGE_KEY, String(isHeadingUp));
        } catch (_) {
          // Sessizce geç
        }

        if (isHeadingUp) {
          if (!isCustomStart && !isTripReplay) {
            isNavAutoFollow = true;
            if (btnNavRecenter) btnNavRecenter.hidden = true;
            applyNavHeadingBearing();
            if (lastCoords) {
              updateNavVehicleMarker(lastCoords.lat, lastCoords.lon, true);
            }
          }
        } else {
          resetNavMapToNorth();
          if (lastCoords) {
            updateNavVehicleMarker(lastCoords.lat, lastCoords.lon, false);
          }
        }
        updateMapPerspective();
      });
    }

    if (btnNavRecenter) {
      btnNavRecenter.addEventListener('click', () => {
        isNavAutoFollow = true;
        btnNavRecenter.hidden = true;
        if (navMap && lastCoords) {
          applyDynamicNavCamera(lastCoords.lat, lastCoords.lon, true);
          applyNavHeadingBearing();
          updateNavVehicleMarker(lastCoords.lat, lastCoords.lon, true);
        }
        updateMapPerspective();
      });
    }

    if (btnNavStop) {
      btnNavStop.addEventListener('click', stopNavigation);
    }

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (routeLaunchModalEl && !routeLaunchModalEl.hidden) {
        closeRouteLaunchModal();
      } else if (isTripReplay) {
        exitTripReplayMode(replayOpenedFromTrips);
      } else if (navPageOpen) {
        closeNavPage(false);
      }
    });

    window.addEventListener('resize', () => {
      if (navMap && navPageOpen) {
        navMap.invalidateSize();
      }
    });
  }

  // ===== Rota Koridoru Tarama Motoru: EV Şarj, Akaryakıt & Dinlenme Tesisleri (v30) =====
  function getRouteCorridorKey() {
    if (!Array.isArray(navRouteCoords) || navRouteCoords.length < 2) return '';
    const first = navRouteCoords[0];
    const mid = navRouteCoords[Math.floor(navRouteCoords.length / 2)];
    const last = navRouteCoords[navRouteCoords.length - 1];
    const wpKey = activeWaypoint
      ? `${activeWaypoint.lat.toFixed(4)},${activeWaypoint.lon.toFixed(4)}`
      : 'none';
    return `${navRouteCoords.length}|${first[0].toFixed(4)},${first[1].toFixed(4)}|${mid[0].toFixed(4)},${mid[1].toFixed(4)}|${last[0].toFixed(4)},${last[1].toFixed(4)}|${wpKey}`;
  }

  function updateCorridorButtonVisibility() {
    if (!btnNavCorridor) return;
    const canShow =
      navActive &&
      Array.isArray(navRouteCoords) &&
      navRouteCoords.length >= 2 &&
      !isTripReplay;
    btnNavCorridor.hidden = !canShow || corridorOpen;
    btnNavCorridor.setAttribute('aria-pressed', String(corridorOpen));
  }

  function updateNavWaypointUi() {
    if (navMap && typeof L !== 'undefined') {
      if (navWaypointMarker) {
        navMap.removeLayer(navWaypointMarker);
        navWaypointMarker = null;
      }
      if (activeWaypoint) {
        navWaypointMarker = L.marker([activeWaypoint.lat, activeWaypoint.lon], {
          icon: L.divIcon({
            className: 'nav-waypoint-marker',
            html: '<div class="nav-waypoint-pin">ARA DURAK</div>',
            iconSize: [78, 22],
            iconAnchor: [39, 11]
          }),
          zIndexOffset: 430
        }).addTo(navMap);
      }
    }

    if (navWaypointBarEl) {
      navWaypointBarEl.hidden = !activeWaypoint;
    }
    if (navWaypointTextEl && activeWaypoint) {
      navWaypointTextEl.textContent = `Ara Durak: ${activeWaypoint.name}`;
    }
  }

  function clearCorridorMapPins() {
    if (navMap && corridorLayerGroup) {
      navMap.removeLayer(corridorLayerGroup);
      corridorLayerGroup = null;
    }
  }

  function hideCorridorPoiCard() {
    corridorSelectedPoi = null;
    if (corridorPoiCardEl) corridorPoiCardEl.hidden = true;
    if (corridorPoiStripEl) {
      corridorPoiStripEl
        .querySelectorAll('.corridor-strip-item.is-selected')
        .forEach((el) => el.classList.remove('is-selected'));
    }
  }

  function closeCorridorScanner(clearCache = false) {
    corridorOpen = false;
    clearCorridorMapPins();
    hideCorridorPoiCard();
    if (corridorFilterBarEl) corridorFilterBarEl.hidden = true;
    if (clearCache) {
      corridorCache = { key: '', items: null };
    }
    updateCorridorButtonVisibility();
  }

  function invalidateCorridorForNewRoute() {
    closeCorridorScanner(true);
  }

  function sampleRouteForOverpass(coords, maxCount = CORRIDOR_MAX_SAMPLE_PTS) {
    if (!Array.isArray(coords) || coords.length === 0) return [];
    if (coords.length <= maxCount) return coords;
    const sampled = [coords[0]];
    const step = (coords.length - 1) / (maxCount - 1);
    for (let i = 1; i < maxCount - 1; i++) {
      sampled.push(coords[Math.round(i * step)]);
    }
    sampled.push(coords[coords.length - 1]);
    return sampled;
  }

  function buildRouteCumulativeSamples(coords, maxSamples = 160) {
    const sampled = sampleRouteForOverpass(coords, maxSamples);
    const result = [];
    let cumM = 0;
    for (let i = 0; i < sampled.length; i++) {
      if (i > 0) {
        cumM += haversineMeters(
          sampled[i - 1][0],
          sampled[i - 1][1],
          sampled[i][0],
          sampled[i][1]
        );
      }
      result.push({ lat: sampled[i][0], lon: sampled[i][1], cumM });
    }
    return result;
  }

  function projectPoiOntoRoute(lat, lon, routeSamples) {
    if (!routeSamples || routeSamples.length === 0) {
      return { routeKm: 0, detourMeters: 0 };
    }
    let bestDetourM = Infinity;
    let bestRouteM = 0;
    for (let i = 0; i < routeSamples.length; i++) {
      const s = routeSamples[i];
      const d = haversineMeters(lat, lon, s.lat, s.lon);
      if (d < bestDetourM) {
        bestDetourM = d;
        bestRouteM = s.cumM;
      }
    }
    return {
      routeKm: bestRouteM / 1000,
      detourMeters: Math.round(bestDetourM)
    };
  }

  function parseOverpassPoiElement(el, routeSamples) {
    const tags = el?.tags || {};
    const lat = typeof el.lat === 'number' ? el.lat : el.center?.lat;
    const lon = typeof el.lon === 'number' ? el.lon : el.center?.lon;
    if (typeof lat !== 'number' || typeof lon !== 'number') return null;

    let category = null;
    if (tags.amenity === 'charging_station') {
      category = 'ev';
    } else if (tags.amenity === 'fuel') {
      category = 'fuel';
    } else if (
      tags.highway === 'rest_area' ||
      tags.highway === 'services' ||
      tags.amenity === 'rest_area' ||
      tags.amenity === 'services'
    ) {
      category = 'rest';
    }
    if (!category) return null;

    const defaultLabel =
      category === 'ev'
        ? 'EV Şarj İstasyonu'
        : category === 'fuel'
          ? 'Akaryakıt İstasyonu'
          : 'Dinlenme Tesisi';

    const primaryName = (
      tags.operator ||
      tags.brand ||
      tags.network ||
      tags.name ||
      defaultLabel
    ).trim();
    const extraName =
      tags.name &&
      tags.name.trim().toLocaleLowerCase('tr-TR') !==
        primaryName.toLocaleLowerCase('tr-TR')
        ? tags.name.trim()
        : '';
    const displayName = extraName ? `${primaryName} · ${extraName}` : primaryName;

    const badges = [];
    if (category === 'ev') {
      const hasCcs =
        (tags['socket:type2_combo'] && tags['socket:type2_combo'] !== 'no') ||
        (tags['socket:ccs'] && tags['socket:ccs'] !== 'no');
      if (hasCcs) {
        const ccsPower =
          tags['socket:type2_combo:output'] ||
          tags['socket:ccs:output'] ||
          tags['charging_station:output'] ||
          tags.output ||
          '';
        badges.push(ccsPower ? `CCS2 ${ccsPower}` : 'CCS2 (DC)');
      }

      if (tags['socket:type2'] && tags['socket:type2'] !== 'no') {
        const t2Power = tags['socket:type2:output'] || '';
        badges.push(t2Power ? `Type 2 ${t2Power}` : 'Type 2 (AC)');
      }

      if (tags['socket:chademo'] && tags['socket:chademo'] !== 'no') {
        badges.push('CHAdeMO');
      }

      if (tags.capacity) {
        badges.push(`${tags.capacity} Soket`);
      }

      if (badges.length === 0) {
        badges.push('EV Şarj');
      }
    } else {
      if (
        tags.brand &&
        tags.brand.trim().toLocaleLowerCase('tr-TR') !==
          primaryName.toLocaleLowerCase('tr-TR')
      ) {
        badges.push(tags.brand.trim());
      }
      if (tags.opening_hours === '24/7') {
        badges.push('24 Saat Açık');
      }
      if (
        tags.shop ||
        tags.convenience === 'yes' ||
        tags['fuel:shop'] === 'yes'
      ) {
        badges.push('Market');
      }
      if (
        tags.cafe === 'yes' ||
        tags.restaurant === 'yes' ||
        tags.food === 'yes' ||
        tags.highway === 'services' ||
        tags.amenity === 'services'
      ) {
        badges.push('Kafe / Mola');
      }
      if (tags.toilets === 'yes') {
        badges.push('WC');
      }
    }

    const { routeKm, detourMeters } = projectPoiOntoRoute(lat, lon, routeSamples);

    return {
      id: `${el.type || 'n'}_${el.id}`,
      lat,
      lon,
      category,
      name: displayName,
      shortName: primaryName,
      badges,
      routeKm,
      detourMeters
    };
  }

  async function fetchOverpassCorridorPois(coords) {
    const samplePts = sampleRouteForOverpass(coords, CORRIDOR_MAX_SAMPLE_PTS);
    if (samplePts.length === 0) return [];

    const coordCsv = samplePts
      .map((p) => `${p[0].toFixed(5)},${p[1].toFixed(5)}`)
      .join(',');

    const ql =
      `[out:json][timeout:20];` +
      `(` +
      `nwr["amenity"="charging_station"](around:${CORRIDOR_RADIUS_M},${coordCsv});` +
      `nwr["amenity"="fuel"](around:${CORRIDOR_RADIUS_M},${coordCsv});` +
      `nwr["highway"~"^(rest_area|services)$"](around:${CORRIDOR_RADIUS_M},${coordCsv});` +
      `nwr["amenity"~"^(rest_area|services)$"](around:${CORRIDOR_RADIUS_M},${coordCsv});` +
      `);` +
      `out center 180;`;

    const postOverpass = async (endpoint) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 16000);
      try {
        const resp = await fetch(endpoint, {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
            Accept: 'application/json'
          },
          body: `data=${encodeURIComponent(ql)}`
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        return await resp.json();
      } finally {
        clearTimeout(timer);
      }
    };

    let json = null;
    try {
      json = await postOverpass(OVERPASS_PRIMARY_URL);
    } catch (_) {
      json = await postOverpass(OVERPASS_FALLBACK_URL);
    }

    const elements = Array.isArray(json?.elements) ? json.elements : [];
    const routeSamples = buildRouteCumulativeSamples(coords, 160);
    const parsed = [];

    for (const el of elements) {
      const poi = parseOverpassPoiElement(el, routeSamples);
      if (!poi) continue;
      // 40 m içindeki aynı kategori çift kayıtları (node+way) tekilleştir
      const dup = parsed.some(
        (existing) =>
          existing.category === poi.category &&
          haversineMeters(existing.lat, existing.lon, poi.lat, poi.lon) < 40
      );
      if (!dup) parsed.push(poi);
    }

    parsed.sort((a, b) => a.routeKm - b.routeKm);
    return parsed;
  }

  function showCorridorPoiCard(poi) {
    if (!poi || !corridorPoiCardEl) return;
    corridorSelectedPoi = poi;

    const catText =
      poi.category === 'ev'
        ? '⚡ EV Şarj'
        : poi.category === 'fuel'
          ? '⛽ Akaryakıt'
          : '☕ Dinlenme Tesisi';

    if (poiCardCatEl) {
      poiCardCatEl.textContent = catText;
      poiCardCatEl.dataset.cat = poi.category;
    }
    if (poiCardNameEl) poiCardNameEl.textContent = poi.name;

    const detourText =
      poi.detourMeters <= 120
        ? 'Rota üzerinde'
        : `+${poi.detourMeters} m sapma`;
    if (poiCardDistEl) {
      poiCardDistEl.textContent = `${poi.routeKm.toFixed(1)} km sonra · ${detourText}`;
    }

    if (poiCardBadgesEl) {
      poiCardBadgesEl.innerHTML = poi.badges
        .map((b) => `<span class="corridor-meta-badge">${escapeHtml(b)}</span>`)
        .join('');
    }

    if (poiCardNoteEl) {
      poiCardNoteEl.hidden = poi.category !== 'ev';
    }

    corridorPoiCardEl.hidden = false;

    if (corridorPoiStripEl) {
      corridorPoiStripEl
        .querySelectorAll('.corridor-strip-item')
        .forEach((btn) => {
          btn.classList.toggle('is-selected', btn.dataset.poiId === poi.id);
        });
    }

    if (navMap) {
      pauseNavAutoFollow();
      runProgrammaticMapAction(() => {
        navMap.setView([poi.lat, poi.lon], Math.max(navMap.getZoom(), 14.5), {
          animate: true
        });
      });
    }
  }

  function renderCorridorMarkersAndStrip() {
    clearCorridorMapPins();
    if (!corridorOpen || !navMap || typeof L === 'undefined') return;

    const allItems = Array.isArray(corridorCache.items) ? corridorCache.items : [];
    const filtered =
      corridorActiveCategory === 'all'
        ? allItems
        : allItems.filter((item) => item.category === corridorActiveCategory);

    corridorLayerGroup = L.layerGroup().addTo(navMap);

    for (const poi of filtered) {
      const symbol =
        poi.category === 'ev' ? '⚡' : poi.category === 'fuel' ? '⛽' : '☕';
      const pinClass =
        poi.category === 'ev'
          ? 'corridor-pin-ev'
          : poi.category === 'fuel'
            ? 'corridor-pin-fuel'
            : 'corridor-pin-rest';

      L.marker([poi.lat, poi.lon], {
        icon: L.divIcon({
          className: 'corridor-pin-marker',
          html: `<div class="corridor-pin ${pinClass}">${symbol}</div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14]
        }),
        zIndexOffset: 380
      })
        .on('click', () => showCorridorPoiCard(poi))
        .addTo(corridorLayerGroup);
    }

    if (corridorPoiStripEl) {
      if (filtered.length === 0) {
        corridorPoiStripEl.innerHTML =
          '<span class="corridor-strip-empty">Bu kategoride rota koridorunda tesis bulunamadı.</span>';
      } else {
        corridorPoiStripEl.innerHTML = filtered
          .map((poi) => {
            const sym =
              poi.category === 'ev' ? '⚡' : poi.category === 'fuel' ? '⛽' : '☕';
            const sel =
              corridorSelectedPoi && corridorSelectedPoi.id === poi.id
                ? ' is-selected'
                : '';
            return (
              `<button type="button" class="corridor-strip-item${sel}" data-poi-id="${escapeHtml(poi.id)}">` +
                `<span>${sym}</span>` +
                `<span>${escapeHtml(poi.shortName)}</span>` +
                `<span>· ${poi.routeKm.toFixed(1)} km</span>` +
              `</button>`
            );
          })
          .join('');
      }
    }
  }

  async function openCorridorScanner() {
    if (!navActive || navRouteCoords.length < 2 || isTripReplay) return;

    corridorOpen = true;
    if (corridorFilterBarEl) corridorFilterBarEl.hidden = false;
    updateCorridorButtonVisibility();

    const routeKey = getRouteCorridorKey();
    if (corridorCache.key === routeKey && Array.isArray(corridorCache.items)) {
      renderCorridorMarkersAndStrip();
      return;
    }

    if (!navigator.onLine) {
      if (corridorPoiStripEl) {
        corridorPoiStripEl.innerHTML =
          '<span class="corridor-strip-empty">Çevrimdışı modda koridor taraması yapılamıyor.</span>';
      }
      return;
    }

    if (corridorIsLoading) return;
    corridorIsLoading = true;
    if (corridorPoiStripEl) {
      corridorPoiStripEl.innerHTML =
        '<span class="corridor-strip-empty">Rota koridoru taranıyor...</span>';
    }

    try {
      const items = await fetchOverpassCorridorPois(navRouteCoords);
      corridorCache = { key: routeKey, items };
      if (corridorOpen) {
        renderCorridorMarkersAndStrip();
      }
    } catch (_) {
      if (corridorOpen && corridorPoiStripEl) {
        corridorPoiStripEl.innerHTML =
          '<span class="corridor-strip-empty">Tesis servisine ulaşılamadı. Tekrar deneyin.</span>';
      }
    } finally {
      corridorIsLoading = false;
    }
  }

  function addCorridorPoiAsWaypoint(poi) {
    if (!poi || !navDestination) return;
    activeWaypoint = {
      lat: poi.lat,
      lon: poi.lon,
      name: poi.name,
      category: poi.category
    };
    closeCorridorScanner(true);
    updateNavWaypointUi();
    startNavigationTo(navDestination.lat, navDestination.lon, navDestination.name);
  }

  function removeActiveWaypoint() {
    if (!activeWaypoint) return;
    activeWaypoint = null;
    updateNavWaypointUi();
    if (navDestination) {
      startNavigationTo(navDestination.lat, navDestination.lon, navDestination.name);
    }
  }

  function setupCorridorScanner() {
    if (btnNavCorridor) {
      btnNavCorridor.addEventListener('click', () => {
        if (corridorOpen) {
          closeCorridorScanner(false);
        } else {
          openCorridorScanner();
        }
      });
    }

    if (btnCorridorClose) {
      btnCorridorClose.addEventListener('click', () => {
        closeCorridorScanner(false);
      });
    }

    if (corridorFilterBarEl) {
      corridorFilterBarEl.addEventListener('click', (e) => {
        const chip = e.target.closest('.corridor-chip');
        if (!chip) return;
        const cat = chip.dataset.corridorCat || 'all';
        corridorActiveCategory = cat;
        corridorFilterBarEl
          .querySelectorAll('.corridor-chip')
          .forEach((btn) => btn.classList.toggle('is-active', btn === chip));
        hideCorridorPoiCard();
        renderCorridorMarkersAndStrip();
      });
    }

    if (corridorPoiStripEl) {
      corridorPoiStripEl.addEventListener('click', (e) => {
        const itemBtn = e.target.closest('.corridor-strip-item');
        if (!itemBtn || !Array.isArray(corridorCache.items)) return;
        const found = corridorCache.items.find(
          (p) => p.id === itemBtn.dataset.poiId
        );
        if (found) showCorridorPoiCard(found);
      });
    }

    if (btnPoiCardClose) {
      btnPoiCardClose.addEventListener('click', hideCorridorPoiCard);
    }

    if (btnPoiAddWaypoint) {
      btnPoiAddWaypoint.addEventListener('click', () => {
        if (corridorSelectedPoi) {
          addCorridorPoiAsWaypoint(corridorSelectedPoi);
        }
      });
    }

    if (btnPoiOpenGmaps) {
      btnPoiOpenGmaps.addEventListener('click', () => {
        if (!corridorSelectedPoi) return;
        const destStr = `${corridorSelectedPoi.lat.toFixed(6)},${corridorSelectedPoi.lon.toFixed(6)}`;
        const url = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destStr)}&travelmode=driving`;
        const win = window.open(url, '_blank', 'noopener,noreferrer');
        if (!win) window.location.href = url;
      });
    }

    if (btnNavRemoveWaypoint) {
      btnNavRemoveWaypoint.addEventListener('click', removeActiveWaypoint);
    }
  }

  // ===== Otomatik Aktif Oturum Koruma (localStorage Yedekleme & Geri Yükleme) =====
  function hasActiveSessionToBackup() {
    return (
      tripStartTime !== null ||
      activeSessionStartTime !== null ||
      activeSessionPoints.length > 0 ||
      elevationPoints.length > 0 ||
      (navActive && navDestination !== null)
    );
  }

  function saveActiveSessionBackup() {
    if (!hasActiveSessionToBackup()) return;

    const payload = {
      v: 28,
      savedAt: Date.now(),
      startTime: tripStartTime !== null ? tripStartTime : activeSessionStartTime,
      activeSessionStartTime,
      distance: activeSessionDistanceM,
      maxSpeed: Math.max(tripMaxSpeedKmh, activeSessionMaxSpeedKmh),
      totalClimbM: activeSessionTotalClimbM,
      tripMaxAltitude,
      tripMinAltitude,
      startAltitude,
      smoothedAltitude,
      elevationCumDistM,
      elevationPoints: compactTripPoints(elevationPoints, 600),
      points: compactTripPoints(activeSessionPoints, SAVED_TRIP_MAX_POINTS),
      navDestination: navActive && navDestination ? navDestination : null,
      isCustomStart: Boolean(isCustomStart),
      navCustomStart: isCustomStart && navCustomStart ? navCustomStart : null,
      keepAwake: Boolean(wakeLockWanted)
    };

    try {
      window.localStorage.setItem(
        ACTIVE_SESSION_STORAGE_KEY,
        JSON.stringify(payload)
      );
    } catch (_) {
      // Depolama kotası dolarsa nokta sayısını azaltarak temel verileri koru
      try {
        payload.points = compactTripPoints(activeSessionPoints, 300);
        payload.elevationPoints = compactTripPoints(elevationPoints, 150);
        window.localStorage.setItem(
          ACTIVE_SESSION_STORAGE_KEY,
          JSON.stringify(payload)
        );
      } catch (__) {
        // Sessizce geç
      }
    }
  }

  function clearActiveSessionBackup() {
    pendingRestoredNav = null;
    try {
      window.localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
    } catch (_) {
      // Sessizce geç
    }
  }

  function restoreActiveSession() {
    let raw = null;
    try {
      raw = window.localStorage.getItem(ACTIVE_SESSION_STORAGE_KEY);
    } catch (_) {
      return;
    }
    if (!raw) return;

    let data = null;
    try {
      data = JSON.parse(raw);
    } catch (_) {
      clearActiveSessionBackup();
      return;
    }
    if (!data || typeof data !== 'object') return;

    if (typeof data.keepAwake === 'boolean') {
      wakeLockWanted = data.keepAwake;
    }

    if (typeof data.startTime === 'number' && Number.isFinite(data.startTime)) {
      tripStartTime = data.startTime;
    }
    if (
      typeof data.activeSessionStartTime === 'number' &&
      Number.isFinite(data.activeSessionStartTime)
    ) {
      activeSessionStartTime = data.activeSessionStartTime;
    } else if (tripStartTime !== null) {
      activeSessionStartTime = tripStartTime;
    }

    if (typeof data.distance === 'number' && Number.isFinite(data.distance) && data.distance >= 0) {
      activeSessionDistanceM = data.distance;
    }
    if (typeof data.maxSpeed === 'number' && Number.isFinite(data.maxSpeed) && data.maxSpeed >= 0) {
      tripMaxSpeedKmh = Math.round(data.maxSpeed);
      activeSessionMaxSpeedKmh = Math.round(data.maxSpeed);
    }
    if (typeof data.totalClimbM === 'number' && Number.isFinite(data.totalClimbM) && data.totalClimbM >= 0) {
      activeSessionTotalClimbM = data.totalClimbM;
    }
    if (typeof data.tripMaxAltitude === 'number' && Number.isFinite(data.tripMaxAltitude)) {
      tripMaxAltitude = Math.round(data.tripMaxAltitude);
    }
    if (typeof data.tripMinAltitude === 'number' && Number.isFinite(data.tripMinAltitude)) {
      tripMinAltitude = Math.round(data.tripMinAltitude);
    }
    if (typeof data.startAltitude === 'number' && Number.isFinite(data.startAltitude)) {
      startAltitude = Math.round(data.startAltitude);
    }
    if (typeof data.smoothedAltitude === 'number' && Number.isFinite(data.smoothedAltitude)) {
      smoothedAltitude = data.smoothedAltitude;
      activeSessionClimbAnchorAlt = data.smoothedAltitude;
      if (altitudeValueEl) {
        altitudeValueEl.textContent = formatAltitude(Math.round(smoothedAltitude));
      }
    }
    if (typeof data.elevationCumDistM === 'number' && Number.isFinite(data.elevationCumDistM)) {
      elevationCumDistM = data.elevationCumDistM;
    }

    if (Array.isArray(data.points) && data.points.length > 0) {
      activeSessionPoints = data.points.filter(
        (p) =>
          p &&
          typeof p.lat === 'number' &&
          typeof p.lon === 'number' &&
          Number.isFinite(p.lat) &&
          Number.isFinite(p.lon)
      );
    }

    if (Array.isArray(data.elevationPoints) && data.elevationPoints.length > 0) {
      elevationPoints = data.elevationPoints.filter(
        (p) => p && typeof p.alt === 'number' && Number.isFinite(p.alt)
      );
    }

    // Aktif navigasyon hedefini geri yükle
    if (
      data.navDestination &&
      typeof data.navDestination.lat === 'number' &&
      typeof data.navDestination.lon === 'number'
    ) {
      navDestination = data.navDestination;
      if (navDestInputEl) navDestInputEl.value = navDestination.name || '';
      if (btnNavClearSearch) btnNavClearSearch.hidden = !navDestination.name;

      if (
        data.isCustomStart &&
        data.navCustomStart &&
        typeof data.navCustomStart.lat === 'number' &&
        typeof data.navCustomStart.lon === 'number'
      ) {
        isCustomStart = true;
        navCustomStart = data.navCustomStart;
        if (navStartInputEl) navStartInputEl.value = navCustomStart.name || '';
        updateUseGpsButtonState();
      }

      pendingRestoredNav = {
        dest: navDestination,
        isCustomStart,
        customStart: navCustomStart
      };
    }

    renderTripMetrics();
    renderElevationUI();
    updateLiveSessionSummary();
  }

  function setupSessionAutoBackup() {
    setInterval(() => {
      saveActiveSessionBackup();
    }, SESSION_BACKUP_INTERVAL_MS);

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        saveActiveSessionBackup();
      }
    });

    window.addEventListener('pagehide', () => {
      saveActiveSessionBackup();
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
    clearActiveSessionBackup();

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
    if (navSpeedValEl) navSpeedValEl.textContent = String(speedKmh);
    updateSpeedGauge(speedKmh);

    // 0–100 Performans Ölçer güncelleme
    updatePerfFromSpeed(lastRawSpeedKmh, speedKmh);

    // Pusula / Yön güncelleme
    updateCompass(heading, speed);
    updateHeadingFromGps(latitude, longitude, heading, lastRawSpeedKmh);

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

    // Uygulama içi navigasyon harita ve adım takibi
    if (pendingRestoredNav && navigator.onLine && !navIsRouting) {
      const restored = pendingRestoredNav;
      pendingRestoredNav = null;
      if (restored.isCustomStart && restored.customStart) {
        calculateOsrmRoute(
          restored.customStart.lat,
          restored.customStart.lon,
          restored.dest,
          false
        );
      } else {
        calculateOsrmRoute(latitude, longitude, restored.dest, false);
      }
    }

    if (navActive && !isCustomStart && !isTripReplay) {
      updateNavGuidanceUI(latitude, longitude, accuracy);
    }
    if (navMap) {
      updateNavVehicleMarker(latitude, longitude);
    }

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

    window.addEventListener('focus', () => {
      if (document.visibilityState === 'visible' && wakeLockWanted && !wakeLockSentinel) {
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
      saveActiveSessionBackup();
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
      if (navPageOpen) {
        showNavMapStatus(
          'İnternet bağlantısı kesildi. Çevrimdışı hız ve günlük takibi çalışmaya devam eder.'
        );
      }
    });

    window.addEventListener('online', () => {
      updateOnlineIndicator(false);
      if (weatherPageOpen) renderWeatherPage();
      if (navPageOpen && !navIsRouting) {
        showNavMapStatus('');
      }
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
      } else if (navPageOpen) {
        closeNavPage(true);
      } else if (tripsPageOpen) {
        closeTripsPage(true);
      } else if (weatherPageOpen) {
        closeWeatherPage(true);
      }
    });

    setupThemeSwitcher();
    initSpeedGauge();
    setupElevationProfile();
    setupNavigation();
    setupCorridorScanner();
    setupTripsPage();
    setupGpxAndReplayControls();
    setupWeatherPage();
    restoreActiveSession();
    setupSessionAutoBackup();
    startClockAndTripTicker();
    setupWakeLock();
    setupFullscreen();
    setupPerfMode();
    registerServiceWorker();
    startGpsWatch();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
