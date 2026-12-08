import { MODES, buildLevelColliders, createFreeRoamLevel } from './levels.js';
import {
  getVehicleSpec,
  syncTrailerPose,
  stepVehiclePhysics,
  evaluateParking,
  sampleGhostPose,
} from './physics.js';
import {
  getTodayUTCKey,
  generateDailyLevel,
} from './daily.js';
import {
  bootstrapPlayerData,
  getRivalNamesForToday,
  getDailyLeaderboard,
  fetchDailyLeaderboard,
  getTotalLeaderboard,
  fetchTotalLeaderboard,
  getDailyProgress,
  getPlayerDailyResult,
  getPlayerTotals,
  consumeDailyAbortedAttempt,
  getStreakState,
  submitDailyRun,
  submitPracticeRun,
  syncShopEquip,
  saveGhostRecording,
  loadGhostRecording,
  fetchGhostRecording,
  buildShareScorecard,
  shareScorecard,
} from './community.js';
import {
  SHOP_CATALOG,
  MAX_DAILY_ATTEMPTS,
  loadEconomy,
  getEquippedSkins,
  calculateCoinReward,
  calculateLevelPoints,
  awardCoins,
  applyServerEconomy,
  purchaseOrEquipSkin,
} from './shop.js';
import { tryExpandOnUserAction, toggleExpandView, consumePendingLaunch } from './devvitMode.js';
import { GameScene } from './scene.js';
import { ShopPreviewStage } from './shopPreview.js';
import { SoundEngine } from './audio.js';

const STORAGE_KEY = 'parkit_time_records_v2';
const STICKY_STORAGE_KEY = 'parkit_sticky_steer_v2';
const CONTROL_MODE_KEY = 'parkit_control_mode_v2';
const GHOST_PREF_KEY = 'parkit_ghost_enabled_v1';
const BUMP_PENALTY_SEC = 5;

function renderStarsSvg(count, size = 16) {
  const starPath = 'M12 2l2.9 6.26L22 9.27l-5 4.87L18.18 22 12 18.56 5.82 22 7 14.14 2 9.27l7.1-1.01L12 2z';
  let html = '';
  for (let i = 0; i < 3; i++) {
    const cls = i < count ? 'star-svg filled' : 'star-svg empty';
    html += `<svg class="${cls}" viewBox="0 0 24 24" width="${size}" height="${size}" fill="currentColor" aria-hidden="true"><path d="${starPath}"/></svg>`;
  }
  return html;
}

function loadRecords() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveRecords(records) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch {
  }
}

function loadStickyPref() {
  try {
    const val = localStorage.getItem(STICKY_STORAGE_KEY);
    return val === null ? false : val === 'true';
  } catch {
    return false;
  }
}

function loadControlMode() {
  try {
    return localStorage.getItem(CONTROL_MODE_KEY) === 'wheel' ? 'wheel' : 'arrows';
  } catch {
    return 'arrows';
  }
}

function loadGhostPref() {
  try {
    const val = localStorage.getItem(GHOST_PREF_KEY);
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

function formatTime(sec) {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  const whole = Math.floor(rem);
  const hundredths = Math.floor((rem - whole) * 100);
  return `${String(mins).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

function computeStars(level, totalTime, bumps) {
  if (totalTime <= level.parTime && bumps <= 1) return 3;
  if (totalTime <= level.parTime * 1.45) return 2;
  return 1;
}

class ParkItGame {
  constructor() {
    this.container = document.getElementById('canvas-container');
    this.gameScene = new GameScene(this.container);
    this.sound = new SoundEngine();
    this.records = loadRecords();
    this.economy = loadEconomy();
    this.shopTab = 'car';

    this.gameScene.applyPlayerSkins(getEquippedSkins(this.economy));

    this.todayKey = getTodayUTCKey();
    this.modeId = 'car';
    this.isDailySession = false;
    this.levelIndex = 0;
    this.level = MODES.car.levels[0];
    this.colliders = [];
    this.cones = [];
    this.inMenu = true;
    this.lbTabMode = 'car';

    this.car = this._makeVehicleState(this.level);
    this.elapsed = 0;
    this.penaltySec = 0;
    this.timerRunning = false;
    this.completed = false;
    this.bumps = 0;
    this.bumpCooldown = 0;
    this.parkHoldTime = 0;
    this.PARK_HOLD_REQUIRED = 0.55;
    this.tireMarkAccum = 0;
    this.jackknifeWarnTimer = 0;
    this.lastAlignPct = 0;
    this.lastShareText = '';
    this.toastTimer = null;

    this.ghostEnabled = loadGhostPref();
    this.activeGhost = null;
    this.recordingFrames = [];
    this.ghostSampleAccum = 0;

    this.keys = new Set();
    this.canvasPointers = new Map();
    this.pinchLastDist = null;
    this.touchPedals = { fwd: false, rev: false, brake: false };

    this.WHEEL_DRAG_DEG = 210;
    this.WHEEL_CAR_DISPLAY_DEG = 360;
    this.WHEEL_TRUCK_DISPLAY_DEG = 360;
    this.wheelDragging = false;
    this.wheelPointerId = null;
    this.wheelLastAngle = 0;
    this.wheelLastX = 0;
    this.wheelDownPos = { x: 0, y: 0 };
    this.wheelMoved = false;
    this.wheelLastTapTime = 0;
    this.wheelDragDeg = 0;
    this.centeringSteer = false;
    this.stickySteer = loadStickyPref();
    this.controlMode = loadControlMode();
    this.touchSteer = { left: false, right: false };

    this.menuFlow = 'play';
    this.practiceVehicle = 'car';
    this.isFreeRoamSession = false;
    this.freeRoamCompletedBays = new Set();
    this.freeRoamActiveBayId = null;
    this._truckWasMoving = false;
    this._truckWasStopped = true;
    this._airBrakeStopCd = 0;
    this._airBrakeGoCd = 0;
    this.freeRoamJustParkedBayId = null;
    this._hudCache = {};

    this.dom = {
      mainMenu: document.getElementById('main-menu'),
      gameHud: document.getElementById('game-hud'),
      menuHomeView: document.getElementById('menu-home-view'),
      menuPlayView: document.getElementById('menu-play-view'),
      menuModeView: document.getElementById('menu-mode-view'),
      menuPracticeTypeView: document.getElementById('menu-practice-type-view'),
      menuModeTitle: document.getElementById('menu-mode-title'),
      menuPracticeVehicleCrumb: document.getElementById('menu-practice-vehicle-crumb'),
      menuPracticeLotsBtn: document.getElementById('menu-practice-lots-btn'),
      modeLabel: document.getElementById('hud-mode-label'),
      levelName: document.getElementById('hud-level-name'),
      difficulty: document.getElementById('hud-difficulty'),
      parWrap: document.getElementById('hud-par-wrap'),
      bestDot: document.getElementById('hud-best-dot'),
      bestLabel: document.getElementById('hud-best-label'),
      timerVal: document.getElementById('hud-timer'),
      penaltyPop: document.getElementById('penalty-pop'),
      targetLabel: document.getElementById('hud-target-label'),
      targetTimeVal: document.getElementById('hud-target-time'),
      bumpsBlock: document.getElementById('bumps-block'),
      bumpsVal: document.getElementById('hud-bumps'),
      hudPenaltyPill: document.getElementById('hud-penalty-pill'),
      parkStatus: document.getElementById('park-status'),
      parkStatusText: document.getElementById('park-status-text'),
      parkProgressFill: document.getElementById('park-progress-fill'),
      tipBanner: document.getElementById('tip-banner'),
      tipText: document.getElementById('tip-text'),
      wheelHit: document.getElementById('steer-wheel-hit'),
      wheelSvg: document.getElementById('steer-wheel-svg'),
      steerArcPath: document.getElementById('steer-arc-path'),
      steerAngleVal: document.getElementById('hud-steer-angle'),
      steerDirTag: document.getElementById('hud-steer-dir'),
      cockpitCard: document.getElementById('cockpit-card'),
      arrowsCard: document.getElementById('arrows-card'),
      miniWheelHit: document.getElementById('mini-wheel-hit'),
      miniWheelSvg: document.getElementById('mini-wheel-svg'),
      miniSteerArc: document.getElementById('mini-steer-arc'),
      arrowsAngleVal: document.getElementById('arrows-angle-val'),
      btnSteerLeft: document.getElementById('btn-steer-left'),
      btnSteerRight: document.getElementById('btn-steer-right'),
      pedalFwd: document.getElementById('pedal-fwd'),
      pedalRev: document.getElementById('pedal-rev'),
      pedalBrake: document.getElementById('pedal-brake'),
      gearP: document.getElementById('gear-P'),
      gearR: document.getElementById('gear-R'),
      gearD: document.getElementById('gear-D'),
      speedVal: document.getElementById('hud-speed'),
      offscreen: document.getElementById('offscreen-indicator'),
      offscreenArrow: document.querySelector('#offscreen-indicator .offscreen-arrow'),
      settingsModal: document.getElementById('settings-modal'),
      settingsFooter: document.getElementById('settings-footer'),
      settingsMenuBtn: document.getElementById('settings-menu-btn'),
      optCtrlWheel: document.getElementById('opt-ctrl-wheel'),
      optCtrlArrows: document.getElementById('opt-ctrl-arrows'),
      optStickyOn: document.getElementById('opt-sticky-on'),
      optStickyOff: document.getElementById('opt-sticky-off'),
      optGhostOn: document.getElementById('opt-ghost-on'),
      optGhostOff: document.getElementById('opt-ghost-off'),
      optSoundOn: document.getElementById('opt-sound-on'),
      optSoundOff: document.getElementById('opt-sound-off'),
      levelsModal: document.getElementById('levels-modal'),
      levelsModalTitle: document.getElementById('levels-modal-title'),
      levelsModalSub: document.getElementById('levels-modal-sub'),
      levelsFilterBar: document.getElementById('levels-filter-bar'),
      levelsGrid: document.getElementById('levels-grid'),
      leaderboardModal: document.getElementById('leaderboard-modal'),
      lbModalSub: document.getElementById('lb-modal-sub'),
      lbScopeDaily: document.getElementById('lb-scope-daily'),
      lbScopeTotal: document.getElementById('lb-scope-total'),
      lbTabCar: document.getElementById('lb-tab-car'),
      lbTabTruck: document.getElementById('lb-tab-truck'),
      lbProgressBanner: document.getElementById('lb-progress-banner'),
      lbPlayBtn: document.getElementById('lb-play-btn'),
      lbList: document.getElementById('lb-list'),
      shopModal: document.getElementById('shop-modal'),
      shopCoinsVal: document.getElementById('shop-coins-val'),
      shopHeaderCoinIcon: document.getElementById('shop-header-coin-icon'),
      shopCoinsAmount: document.getElementById('shop-coins-amount'),
      shopTabCar: document.getElementById('shop-tab-car'),
      shopTabTruck: document.getElementById('shop-tab-truck'),
      shopTabTrailer: document.getElementById('shop-tab-trailer'),
      shopPreviewCanvas: document.getElementById('shop-preview-canvas'),
      shopPreviewName: document.getElementById('shop-preview-name'),
      shopGrid: document.getElementById('shop-grid'),
      shopConfirmModal: document.getElementById('shop-confirm-modal'),
      shopConfirmThumb: document.getElementById('shop-confirm-thumb'),
      shopConfirmName: document.getElementById('shop-confirm-name'),
      shopConfirmDesc: document.getElementById('shop-confirm-desc'),
      shopConfirmCoinIcon: document.getElementById('shop-confirm-coin-icon'),
      shopConfirmPrice: document.getElementById('shop-confirm-price'),
      shopConfirmBalance: document.getElementById('shop-confirm-balance'),
      shopConfirmCancel: document.getElementById('shop-confirm-cancel'),
      shopConfirmClose: document.getElementById('shop-confirm-close'),
      shopConfirmBuy: document.getElementById('shop-confirm-buy'),
      victoryModal: document.getElementById('victory-modal'),
      victoryStars: document.getElementById('victory-stars'),
      victoryTitle: document.getElementById('victory-title'),
      victorySub: document.getElementById('victory-subtitle'),
      victoryBadges: document.getElementById('victory-badges'),
      vPointsEarned: document.getElementById('v-points-earned'),
      vPointsMeta: document.getElementById('v-points-meta'),
      vPointsBreakdown: document.getElementById('v-points-breakdown'),
      vCoinsEarned: document.getElementById('v-coins-earned'),
      vCoinsWallet: document.getElementById('v-coins-wallet'),
      vTime: document.getElementById('v-time'),
      vTimePar: document.getElementById('v-time-par'),
      vAlign: document.getElementById('v-align'),
      vAlignNote: document.getElementById('v-align-note'),
      vBumps: document.getElementById('v-bumps'),
      vBumpsNote: document.getElementById('v-bumps-note'),
      victoryLb: document.getElementById('victory-lb'),
      victoryLbRank: document.getElementById('victory-lb-rank'),
      victoryLbStreak: document.getElementById('victory-lb-streak'),
      victoryLbRows: document.getElementById('victory-lb-rows'),
      btnVictoryRetry: document.getElementById('btn-victory-retry'),
      btnVictoryNext: document.getElementById('btn-victory-next'),
      pickCarProgress: document.getElementById('pick-car-progress'),
      pickTruckProgress: document.getElementById('pick-truck-progress'),
      menuScrollFeaturedBtn: document.getElementById('menu-scroll-featured-btn'),
      menuFeaturedDaily: document.getElementById('menu-featured-daily'),
      featuredCarCard: document.getElementById('featured-car-card'),
      featuredTruckCard: document.getElementById('featured-truck-card'),
      featuredCarTitle: document.getElementById('featured-car-title'),
      featuredCarMeta: document.getElementById('featured-car-meta'),
      featuredCarImg: document.getElementById('featured-car-img'),
      featuredCarProgress: document.getElementById('featured-car-progress'),
      featuredCarTotal: document.getElementById('featured-car-total'),
      featuredCarPlayBtn: document.getElementById('featured-car-play-btn'),
      featuredTruckTitle: document.getElementById('featured-truck-title'),
      featuredTruckMeta: document.getElementById('featured-truck-meta'),
      featuredTruckImg: document.getElementById('featured-truck-img'),
      featuredTruckProgress: document.getElementById('featured-truck-progress'),
      featuredTruckTotal: document.getElementById('featured-truck-total'),
      featuredTruckPlayBtn: document.getElementById('featured-truck-play-btn'),
      mapExplorerHud: document.getElementById('map-explorer-hud'),
      explorerTabCar: document.getElementById('explorer-tab-car'),
      explorerTabTruck: document.getElementById('explorer-tab-truck'),
      explorerMapTitle: document.getElementById('explorer-map-title'),
      explorerMapMeta: document.getElementById('explorer-map-meta'),
      explorerViewToggle: document.getElementById('explorer-view-toggle'),
      explorerPlayBtn: document.getElementById('explorer-play-btn'),
      toastMsg: document.getElementById('toast-msg'),
    };

    this.inMapExplorer = false;
    this.explorerModeId = 'car';
    this.explorerTopDown = false;
    this.levelsFilter = 'all';
    this.lbScope = 'daily';
    this._featuredPreviewCacheKey = null;
    this._featuredPreviewUrls = { car: null, truck: null };
    this._featuredPreviewDirty = { car: false, truck: false };
    this._featuredRefreshTimer = null;
    this._pendingPurchase = null;
    this._canvasPanMode = false;
    this._pinchLastMid = null;

    this._bindEvents();
    this._syncSettingsUI();
    this._updateMenuUI();

    this._loadDailyLevel('car', true);
    this.showMainMenu();

    const pendingLaunch = consumePendingLaunch();
    if (pendingLaunch?.action === 'play_menu') {
      this._showMenuPlay();
    } else if (pendingLaunch?.action === 'daily') {
      this.startDaily(pendingLaunch.modeId || 'car');
    } else if (pendingLaunch?.action === 'explorer') {
      this._openMapExplorer(pendingLaunch.modeId || 'car');
    }

    this._hydrateFromBackend();

    this.lastFrame = performance.now();
    this.simTime = 0;
    requestAnimationFrame((t) => this._loop(t));
  }

  async _hydrateFromBackend() {
    const data = await bootstrapPlayerData();
    if (!data?.ok) return;

    if (data.economy) {
      const prevEq = { ...this.economy.equipped };
      applyServerEconomy(this.economy, data.economy);
      this.gameScene.applyPlayerSkins(getEquippedSkins(this.economy));
      if (this.economy.equipped.car !== prevEq.car) this._featuredPreviewDirty.car = true;
      if (
        this.economy.equipped.truck !== prevEq.truck ||
        this.economy.equipped.trailer !== prevEq.trailer
      ) {
        this._featuredPreviewDirty.truck = true;
      }
      this._scheduleFeaturedPreviewRefresh();
    }

    if (data.records && typeof data.records === 'object') {
      let changed = false;
      for (const [k, serverRec] of Object.entries(data.records)) {
        if (!serverRec || typeof serverRec.bestTime !== 'number') continue;
        const localRec = this.records[k];
        const merged = {
          bestTime: localRec ? Math.min(localRec.bestTime, serverRec.bestTime) : serverRec.bestTime,
          stars: localRec ? Math.max(localRec.stars || 0, serverRec.stars || 0) : serverRec.stars || 0,
        };
        if (!localRec || merged.bestTime !== localRec.bestTime || merged.stars !== localRec.stars) {
          this.records[k] = merged;
          changed = true;
        }
      }
      if (changed) saveRecords(this.records);
    }

    this._updateMenuUI();
    this._updateLevelHUD();
    if (!this.activeGhost) {
      const stageKey = this._currentStageKey();
      const frames = await fetchGhostRecording(stageKey);
      if (frames && this._currentStageKey() === stageKey) {
        this.activeGhost = frames;
        this._syncGhostUI();
      }
    }
  }

  _recordKey(modeId, levelId) {
    return `${modeId}_${levelId}`;
  }

  _currentStageKey() {
    if (this.isDailySession) {
      return `${this.modeId}_${this.todayKey}`;
    }
    return this._recordKey(this.modeId, this.level.id);
  }

  _getCurrentMode() {
    return MODES[this.modeId] || MODES.car;
  }

  _makeVehicleState(level) {
    const start = level.start;
    const isTruck = Boolean(level.isTruck);
    const veh = {
      isTruck,
      x: start.x,
      z: start.z,
      heading: start.heading,
      trailerHeading: start.heading,
      trailerX: start.x,
      trailerZ: start.z,
      hitchX: start.x,
      hitchZ: start.z,
      speed: 0,
      steerAngle: 0,
      wheelSpin: 0,
      isBraking: false,
      isReversing: false,
    };
    if (isTruck) syncTrailerPose(veh);
    return veh;
  }

  _showToast(msg) {
    if (!this.dom.toastMsg) return;
    this.dom.toastMsg.textContent = msg;
    this.dom.toastMsg.classList.remove('hidden');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.dom.toastMsg.classList.add('hidden');
    }, 2400);
  }

  showMainMenu() {
    if (!this.inMenu && this.isDailySession && !this.completed && this.timerRunning && this.elapsed > 0.5) {
      consumeDailyAbortedAttempt(this.modeId, this.todayKey).then(() => {
        this._updateMenuUI();
      });
    }
    this.inMenu = true;
    this.timerRunning = false;
    this._resetAllInputs();
    this._hideAllModals();
    this._updateMenuUI();
    this._showMenuHome();
    this.inMapExplorer = false;
    this.gameScene.setFreeExploreMode(false);
    if (this.dom.mapExplorerHud) this.dom.mapExplorerHud.classList.add('hidden');
    this.dom.gameHud.classList.add('hidden');
    this.dom.mainMenu.classList.remove('hidden');
    this.dom.mainMenu.scrollTop = 0;
    this._ensureFeatured3DPreviews();
  }

  _formatDailyProgressLabel(prog) {
    if (prog.attemptsUsed >= MAX_DAILY_ATTEMPTS) {
      return prog.bestPoints > 0
        ? `${prog.attemptsUsed}/${MAX_DAILY_ATTEMPTS} Done · Best ${prog.bestPoints} pts`
        : `${prog.attemptsUsed}/${MAX_DAILY_ATTEMPTS} Attempts Used`;
    }
    if (prog.attemptsUsed > 0) {
      return prog.bestPoints > 0
        ? `${prog.attemptsUsed}/${MAX_DAILY_ATTEMPTS} · Best ${prog.bestPoints} pts`
        : `${prog.attemptsUsed}/${MAX_DAILY_ATTEMPTS} Attempts`;
    }
    return `0/${MAX_DAILY_ATTEMPTS} Attempts`;
  }

  _updateFeaturedDailyMaps() {
    const carDaily = generateDailyLevel('car', this.todayKey);
    const truckDaily = generateDailyLevel('truck', this.todayKey);
    this._dailyCarPreviewLevel = carDaily;
    this._dailyTruckPreviewLevel = truckDaily;

    const carProg = getDailyProgress('car', this.todayKey);
    const truckProg = getDailyProgress('truck', this.todayKey);
    const totals = getPlayerTotals();

    if (this.dom.featuredCarTitle) this.dom.featuredCarTitle.textContent = carDaily.name;
    if (this.dom.featuredCarMeta) this.dom.featuredCarMeta.textContent = carDaily.difficulty;
    if (this.dom.featuredCarProgress) {
      this.dom.featuredCarProgress.textContent = this._formatDailyProgressLabel(carProg);
      this.dom.featuredCarProgress.className = `featured-progress-pill mono${
        carProg.attemptsUsed >= MAX_DAILY_ATTEMPTS
          ? ' is-done'
          : carProg.attemptsUsed > 0
            ? ' has-progress'
            : ''
      }`;
    }
    if (this.dom.featuredCarTotal) {
      this.dom.featuredCarTotal.textContent = `Total ${totals.car.totalPoints.toLocaleString()} pts`;
    }
    if (this.dom.featuredCarPlayBtn) {
      const rem = MAX_DAILY_ATTEMPTS - carProg.attemptsUsed;
      this.dom.featuredCarPlayBtn.textContent =
        rem <= 0
          ? 'View Daily Car Score'
          : carProg.attemptsUsed > 0
            ? `Play Daily Car (${rem} left)`
            : 'Play Daily Car';
    }

    if (this.dom.featuredTruckTitle) this.dom.featuredTruckTitle.textContent = truckDaily.name;
    if (this.dom.featuredTruckMeta) this.dom.featuredTruckMeta.textContent = truckDaily.difficulty;
    if (this.dom.featuredTruckProgress) {
      this.dom.featuredTruckProgress.textContent = this._formatDailyProgressLabel(truckProg);
      this.dom.featuredTruckProgress.className = `featured-progress-pill mono${
        truckProg.attemptsUsed >= MAX_DAILY_ATTEMPTS
          ? ' is-done'
          : truckProg.attemptsUsed > 0
            ? ' has-progress'
            : ''
      }`;
    }
    if (this.dom.featuredTruckTotal) {
      this.dom.featuredTruckTotal.textContent = `Total ${totals.truck.totalPoints.toLocaleString()} pts`;
    }
    if (this.dom.featuredTruckPlayBtn) {
      const rem = MAX_DAILY_ATTEMPTS - truckProg.attemptsUsed;
      this.dom.featuredTruckPlayBtn.textContent =
        rem <= 0
          ? 'View Daily Truck Score'
          : truckProg.attemptsUsed > 0
            ? `Play Daily Truck (${rem} left)`
            : 'Play Daily Truck';
    }
  }

  _ensureFeatured3DPreviews(onlyMode = null) {
    if (!this.inMenu || this.inMapExplorer) return;
    const needCar =
      onlyMode === 'car'
        ? true
        : onlyMode === 'truck'
          ? false
          : this._featuredPreviewCacheKey !== this.todayKey || !this._featuredPreviewUrls.car || this._featuredPreviewDirty.car;
    const needTruck =
      onlyMode === 'truck'
        ? true
        : onlyMode === 'car'
          ? false
          : this._featuredPreviewCacheKey !== this.todayKey || !this._featuredPreviewUrls.truck || this._featuredPreviewDirty.truck;

    if (!needCar && !needTruck) {
      if (this.dom.featuredCarImg && this.dom.featuredCarImg.src !== this._featuredPreviewUrls.car) {
        this.dom.featuredCarImg.src = this._featuredPreviewUrls.car;
      }
      if (this.dom.featuredTruckImg && this.dom.featuredTruckImg.src !== this._featuredPreviewUrls.truck) {
        this.dom.featuredTruckImg.src = this._featuredPreviewUrls.truck;
      }
      return;
    }

    if (needTruck) {
      this._loadDailyLevel('truck', true);
      const truckUrl = this.gameScene.captureCurrentLevelOverview(this.level, this.car);
      this._featuredPreviewUrls.truck = truckUrl;
      this._featuredPreviewDirty.truck = false;
      if (truckUrl && this.dom.featuredTruckImg) this.dom.featuredTruckImg.src = truckUrl;
    }

    if (needCar || this.modeId !== 'car') {
      this._loadDailyLevel('car', true);
      if (needCar) {
        const carUrl = this.gameScene.captureCurrentLevelOverview(this.level, this.car);
        this._featuredPreviewUrls.car = carUrl;
        this._featuredPreviewDirty.car = false;
        if (carUrl && this.dom.featuredCarImg) this.dom.featuredCarImg.src = carUrl;
      }
    }

    this._featuredPreviewCacheKey = this.todayKey;
  }

  _scheduleFeaturedPreviewRefresh() {
    if (!this.inMenu || this.inMapExplorer) return;
    if (!this._featuredPreviewDirty.car && !this._featuredPreviewDirty.truck) return;
    clearTimeout(this._featuredRefreshTimer);
    this._featuredRefreshTimer = setTimeout(() => {
      this._featuredRefreshTimer = null;
      if (!this.inMenu || this.inMapExplorer || this._isModalOpen()) return;
      this._ensureFeatured3DPreviews();
    }, 60);
  }

  _openMapExplorer(modeId) {
    this._hideAllModals();
    this._resetAllInputs();
    this.inMenu = true;
    this.inMapExplorer = true;
    this.explorerModeId = modeId === 'truck' ? 'truck' : 'car';
    this.explorerTopDown = false;
    const isTruck = this.explorerModeId === 'truck';

    this._loadDailyLevel(this.explorerModeId, true);
    this.gameScene.setFreeExploreMode(true, this.level);

    if (this.dom.explorerTabCar) this.dom.explorerTabCar.classList.toggle('active', !isTruck);
    if (this.dom.explorerTabTruck) this.dom.explorerTabTruck.classList.toggle('active', isTruck);
    if (this.dom.explorerMapTitle) this.dom.explorerMapTitle.textContent = this.level.name;
    if (this.dom.explorerMapMeta) {
      this.dom.explorerMapMeta.textContent = this.level.difficulty;
    }
    if (this.dom.explorerViewToggle) {
      this.dom.explorerViewToggle.textContent = 'Top View';
      this.dom.explorerViewToggle.classList.remove('active');
    }
    if (this.dom.explorerPlayBtn) {
      const prog = getDailyProgress(this.explorerModeId, this.todayKey);
      const rem = MAX_DAILY_ATTEMPTS - prog.attemptsUsed;
      const modeLabel = isTruck ? 'Daily Truck' : 'Daily Car';
      this.dom.explorerPlayBtn.textContent =
        rem <= 0
          ? `View ${modeLabel} Score`
          : prog.attemptsUsed > 0
            ? `Play ${modeLabel} (${rem} left)`
            : `Play ${modeLabel}`;
      this.dom.explorerPlayBtn.className = isTruck
        ? 'menu-btn menu-btn-gold explorer-play-btn'
        : 'menu-btn menu-btn-hero explorer-play-btn';
    }

    this.dom.mainMenu.classList.add('hidden');
    this.dom.gameHud.classList.add('hidden');
    if (this.dom.mapExplorerHud) this.dom.mapExplorerHud.classList.remove('hidden');
  }

  _closeMapExplorer(scrollToFeatured = true) {
    this.inMapExplorer = false;
    this._resetAllInputs();
    this.gameScene.setFreeExploreMode(false);
    if (this.dom.mapExplorerHud) this.dom.mapExplorerHud.classList.add('hidden');
    this.dom.mainMenu.classList.remove('hidden');
    if (scrollToFeatured && this.dom.menuFeaturedDaily) {
      this.dom.menuFeaturedDaily.scrollIntoView({ behavior: 'auto', block: 'start' });
    }
  }

  _showMenuHome() {
    this.dom.menuPlayView.classList.add('hidden');
    this.dom.menuModeView.classList.add('hidden');
    this.dom.menuPracticeTypeView.classList.add('hidden');
    this.dom.menuHomeView.classList.remove('hidden');
  }

  _showMenuPlay() {
    this.dom.menuHomeView.classList.add('hidden');
    this.dom.menuModeView.classList.add('hidden');
    this.dom.menuPracticeTypeView.classList.add('hidden');
    this.dom.menuPlayView.classList.remove('hidden');
  }

  _showMenuModePicker(flow) {
    this.menuFlow = flow === 'practice' ? 'practice' : 'play';
    this._updateMenuPickerUI();
    this.dom.menuHomeView.classList.add('hidden');
    this.dom.menuPlayView.classList.add('hidden');
    this.dom.menuPracticeTypeView.classList.add('hidden');
    this.dom.menuModeView.classList.remove('hidden');
  }

  _showMenuPracticeType(vehicleMode) {
    this.practiceVehicle = vehicleMode === 'truck' ? 'truck' : 'car';
    this.dom.menuPracticeVehicleCrumb.textContent = this.practiceVehicle === 'truck' ? 'Truck' : 'Car';
    this.dom.menuPracticeLotsBtn.textContent =
      this.practiceVehicle === 'truck' ? 'Freight Docks' : 'Parking Lots';
    this.dom.menuHomeView.classList.add('hidden');
    this.dom.menuPlayView.classList.add('hidden');
    this.dom.menuModeView.classList.add('hidden');
    this.dom.menuPracticeTypeView.classList.remove('hidden');
  }

  _updateMenuPickerUI() {
    const isPractice = this.menuFlow === 'practice';
    this.dom.menuModeTitle.textContent = isPractice ? 'Practice' : 'Daily Challenge';
    if (this.dom.pickCarProgress && this.dom.pickTruckProgress) {
      if (isPractice) {
        this.dom.pickCarProgress.classList.add('hidden');
        this.dom.pickTruckProgress.classList.add('hidden');
      } else {
        const carProg = getDailyProgress('car', this.todayKey);
        const truckProg = getDailyProgress('truck', this.todayKey);
        this.dom.pickCarProgress.textContent = this._formatDailyProgressLabel(carProg);
        this.dom.pickTruckProgress.textContent = this._formatDailyProgressLabel(truckProg);
        this.dom.pickCarProgress.classList.remove('hidden');
        this.dom.pickTruckProgress.classList.remove('hidden');
      }
    }
  }

  startDaily(modeId) {
    const mode = modeId === 'truck' ? 'truck' : 'car';
    this.todayKey = getTodayUTCKey();
    const prog = getDailyProgress(mode, this.todayKey);
    if (prog.attemptsUsed >= MAX_DAILY_ATTEMPTS) {
      const label = mode === 'truck' ? 'Daily Truck' : 'Daily Car';
      this._showToast(
        prog.bestPoints > 0
          ? `All ${MAX_DAILY_ATTEMPTS} ${label} attempts used · Best ${prog.bestPoints} pts`
          : `All ${MAX_DAILY_ATTEMPTS} ${label} attempts used today`
      );
      this._openLeaderboardModal(mode, 'daily');
      return;
    }

    this.inMenu = false;
    this.inMapExplorer = false;
    this.gameScene.setFreeExploreMode(false);
    this.isFreeRoamSession = false;
    if (this.dom.mapExplorerHud) this.dom.mapExplorerHud.classList.add('hidden');
    this.dom.mainMenu.classList.add('hidden');
    this.dom.gameHud.classList.remove('hidden');
    this._loadDailyLevel(mode, false);
  }

  startMode(modeId, levelIdx = 0) {
    if (this.modeId !== modeId) this.levelsFilter = 'all';
    this.inMenu = false;
    this.isDailySession = false;
    this.isFreeRoamSession = false;
    this.dom.mainMenu.classList.add('hidden');
    this.dom.gameHud.classList.remove('hidden');
    this.loadLevel(levelIdx, modeId, false);
  }

  startFreeRoam(modeId = 'car') {
    const nextMode = modeId === 'truck' ? 'truck' : 'car';
    if (this.modeId !== nextMode) this.levelsFilter = 'all';
    this.inMenu = false;
    this.isDailySession = false;
    this.isFreeRoamSession = true;
    this.modeId = nextMode;
    this.dom.mainMenu.classList.add('hidden');
    this.dom.gameHud.classList.remove('hidden');
    const frLevel = createFreeRoamLevel(this.modeId);
    this._applyLoadedLevel(frLevel, false);
  }

  _updateMenuUI() {
    this.todayKey = getTodayUTCKey();
    this._updateMenuPickerUI();
    this._updateFeaturedDailyMaps();
  }

  _loadDailyLevel(modeId, keepMenu = false) {
    this.todayKey = getTodayUTCKey();
    this.modeId = modeId === 'truck' ? 'truck' : 'car';
    this.isDailySession = true;
    const rivals = getRivalNamesForToday(this.modeId, this.todayKey);
    const dailyLevel = generateDailyLevel(this.modeId, this.todayKey, rivals);
    this._applyLoadedLevel(dailyLevel, keepMenu);
  }

  loadLevel(index, modeId = this.modeId, keepMenu = false) {
    this.isDailySession = false;
    this.isFreeRoamSession = false;
    this.modeId = MODES[modeId] ? modeId : 'car';
    const levels = this._getCurrentMode().levels;
    this.levelIndex = ((index % levels.length) + levels.length) % levels.length;
    this._applyLoadedLevel(levels[this.levelIndex], keepMenu);
  }

  async _restartCurrent() {
    if (this.isFreeRoamSession) {
      this.startFreeRoam(this.modeId);
    } else if (this.isDailySession) {
      if (!this.completed && this.timerRunning && this.elapsed > 0.5) {
        const updated = await consumeDailyAbortedAttempt(this.modeId, this.todayKey);
        this._updateMenuUI();
        if (updated.attemptsUsed >= MAX_DAILY_ATTEMPTS) {
          this._showToast(`All ${MAX_DAILY_ATTEMPTS} daily attempts used today`);
          this.showMainMenu();
          this._openLeaderboardModal(this.modeId, 'daily');
          return;
        }
      } else {
        const prog = getDailyProgress(this.modeId, this.todayKey);
        if (prog.attemptsUsed >= MAX_DAILY_ATTEMPTS) {
          this._showToast(`All ${MAX_DAILY_ATTEMPTS} daily attempts used today`);
          this.showMainMenu();
          this._openLeaderboardModal(this.modeId, 'daily');
          return;
        }
      }
      this._loadDailyLevel(this.modeId, false);
    } else {
      this.loadLevel(this.levelIndex, this.modeId, false);
    }
  }

  _applyLoadedLevel(levelObj, keepMenu = false) {
    this.level = levelObj;
    this.colliders = buildLevelColliders(this.level);
    this.cones = (this.level.cones || []).map((c) => ({
      x: c.x,
      z: c.z,
      knocked: false,
      justKnocked: false,
      vx: 0,
      vz: 0,
      tilt: 0,
      tiltAxisX: 1,
      tiltAxisZ: 0,
    }));

    this.car = this._makeVehicleState(this.level);
    this.wheelDragging = false;
    this.wheelPointerId = null;
    this.wheelDragDeg = 0;
    this.centeringSteer = false;
    this._resetTouchPedals();
    this._resetTouchSteer();
    this.dom.wheelHit.classList.remove('grabbing');
    this.elapsed = 0;
    this.penaltySec = 0;
    this.timerRunning = false;
    this.completed = false;
    this.bumps = 0;
    this.bumpCooldown = 0;
    this.parkHoldTime = 0;
    this.tireMarkAccum = 0;
    this.jackknifeWarnTimer = 0;
    this.lastAlignPct = 0;
    this.freeRoamCompletedBays = new Set();
    this.freeRoamActiveBayId = null;
    this._truckWasMoving = false;
    this._truckWasStopped = true;
    this._airBrakeStopCd = 0;
    this._airBrakeGoCd = 0;
    this.freeRoamJustParkedBayId = null;
    this._hudCache = {};

    const stageKey = this._currentStageKey();
    this.activeGhost = this.isFreeRoamSession ? null : loadGhostRecording(stageKey);
    this.recordingFrames = [];
    this.ghostSampleAccum = 0;
    this._syncGhostUI();

    if (!this.isFreeRoamSession && !this.activeGhost) {
      fetchGhostRecording(stageKey).then((frames) => {
        if (frames && this._currentStageKey() === stageKey && !this.completed) {
          this.activeGhost = frames;
          this._syncGhostUI();
        }
      });
    }

    this.gameScene.loadLevel(this.level);
    if (!keepMenu) {
      this._hideAllModals();
    }
    this._updateLevelHUD();
    this._updateMetricHUD();
    this.dom.parkStatus.classList.add('hidden');
    this.dom.penaltyPop.classList.add('hidden');
    this.dom.tipText.textContent = this.level.tip;
    this.dom.tipBanner.classList.remove('faded');
  }

  _updateLevelHUD() {
    const lv = this.level;
    const mode = this._getCurrentMode();
    if (this.isFreeRoamSession) {
      const totalSpots = lv.freeRoamBays?.length || 0;
      this.dom.modeLabel.textContent = `FREE ROAM · ${mode.id === 'truck' ? 'TRUCK' : 'CAR'}`;
      this.dom.levelName.textContent = lv.name;
      this.dom.difficulty.textContent = 'Open';
      this.dom.difficulty.className = 'level-pill open';
      if (this.dom.parWrap) {
        const spotUnit = lv.isPortFreeRoam ? 'Port Bays' : 'City Spots';
        this.dom.parWrap.style.display = 'inline';
        this.dom.parWrap.innerHTML = `<strong>${totalSpots} ${spotUnit}</strong>`;
      }
      if (this.dom.targetLabel) this.dom.targetLabel.textContent = 'SPOTS';
      this.dom.targetTimeVal.textContent = `${this.freeRoamCompletedBays.size} / ${totalSpots}`;
      this.dom.bestDot.style.display = 'none';
      this.dom.bestLabel.textContent = '';
      return;
    }

    if (this.isDailySession) {
      this.dom.modeLabel.textContent = `DAILY ${mode.id === 'truck' ? 'TRUCK' : 'CAR'}`;
      this.dom.levelName.textContent = lv.name;
    } else {
      this.dom.modeLabel.textContent = mode.title;
      this.dom.levelName.textContent = lv.name;
    }
    this.dom.difficulty.textContent = lv.difficulty;
    this.dom.difficulty.className = `level-pill ${lv.difficulty.toLowerCase()}`;
    if (this.dom.targetLabel) this.dom.targetLabel.textContent = 'TARGET';
    this.dom.targetTimeVal.textContent = `${lv.parTime.toFixed(1)}s`;

    if (this.isDailySession) {
      const prog = getDailyProgress(this.modeId, this.todayKey);
      const currentAttempt = Math.min(MAX_DAILY_ATTEMPTS, prog.attemptsUsed + (this.completed ? 0 : 1));
      if (this.dom.parWrap) {
        this.dom.parWrap.style.display = 'inline';
        this.dom.parWrap.innerHTML = `Attempt <strong>${currentAttempt}/${MAX_DAILY_ATTEMPTS}</strong>`;
      }
      if (prog.bestPoints > 0) {
        this.dom.bestDot.style.display = 'inline';
        this.dom.bestLabel.textContent = `Best ${prog.bestPoints} pts`;
      } else {
        this.dom.bestDot.style.display = 'none';
        this.dom.bestLabel.textContent = '';
      }
    } else {
      if (this.dom.parWrap) {
        this.dom.parWrap.style.display = 'none';
        this.dom.parWrap.textContent = '';
      }
      const rec = this.records[this._recordKey(this.modeId, lv.id)];
      this.dom.bestDot.style.display = 'none';
      if (rec) {
        this.dom.bestLabel.textContent = rec.bestPoints
          ? `Best ${rec.bestPoints} pts`
          : `Best ${formatTime(rec.bestTime)}`;
      } else {
        this.dom.bestLabel.textContent = '';
      }
    }
  }

  _updateMetricHUD() {
    const cache = this._hudCache || (this._hudCache = {});
    const timeStr = formatTime(this.elapsed);
    if (cache.timeStr !== timeStr) {
      cache.timeStr = timeStr;
      this.dom.timerVal.textContent = timeStr;
    }
    const bumpsStr = String(this.bumps);
    if (cache.bumpsStr !== bumpsStr) {
      cache.bumpsStr = bumpsStr;
      this.dom.bumpsVal.textContent = bumpsStr;
    }
    if (this.isFreeRoamSession) {
      const totalSpots = this.level?.freeRoamBays?.length || 0;
      const frStr = `${this.freeRoamCompletedBays.size} / ${totalSpots}`;
      if (cache.frStr !== frStr) {
        cache.frStr = frStr;
        this.dom.targetTimeVal.textContent = frStr;
      }
      if (this.dom.hudPenaltyPill && cache.penShown !== false) {
        cache.penShown = false;
        this.dom.hudPenaltyPill.classList.add('hidden');
      }
      return;
    }
    if (this.dom.hudPenaltyPill) {
      const showPen = this.penaltySec > 0;
      if (showPen) {
        const penTxt = `+${this.penaltySec}s`;
        if (cache.penTxt !== penTxt) {
          cache.penTxt = penTxt;
          this.dom.hudPenaltyPill.textContent = penTxt;
        }
        if (cache.penShown !== true) {
          cache.penShown = true;
          this.dom.hudPenaltyPill.classList.remove('hidden');
        }
      } else if (cache.penShown !== false) {
        cache.penShown = false;
        this.dom.hudPenaltyPill.classList.add('hidden');
      }
    }
  }

  _flashBumpCounter(penaltyAdded) {
    if (this.dom.bumpsBlock) {
      this.dom.bumpsBlock.classList.remove('bump-flash');
      void this.dom.bumpsBlock.offsetWidth;
      this.dom.bumpsBlock.classList.add('bump-flash');
      setTimeout(() => this.dom.bumpsBlock?.classList.remove('bump-flash'), 260);
    }
    if (this.dom.penaltyPop) {
      this.dom.penaltyPop.textContent = `+${penaltyAdded}s PENALTY`;
      this.dom.penaltyPop.classList.remove('hidden');
      this.dom.penaltyPop.style.animation = 'none';
      void this.dom.penaltyPop.offsetWidth;
      this.dom.penaltyPop.style.animation = '';
    }
  }

  _isModalOpen() {
    return (
      !this.dom.settingsModal.classList.contains('hidden') ||
      !this.dom.levelsModal.classList.contains('hidden') ||
      !this.dom.leaderboardModal.classList.contains('hidden') ||
      !this.dom.shopModal.classList.contains('hidden') ||
      (this.dom.shopConfirmModal && !this.dom.shopConfirmModal.classList.contains('hidden')) ||
      !this.dom.victoryModal.classList.contains('hidden')
    );
  }

  _hideAllModals() {
    const shopWasOpen = !this.dom.shopModal.classList.contains('hidden');
    this.dom.settingsModal.classList.add('hidden');
    this.dom.levelsModal.classList.add('hidden');
    this.dom.leaderboardModal.classList.add('hidden');
    this.dom.shopModal.classList.add('hidden');
    if (this.dom.shopConfirmModal) this.dom.shopConfirmModal.classList.add('hidden');
    this._pendingPurchase = null;
    this.dom.victoryModal.classList.add('hidden');
    if (this.shopPreview) this.shopPreview.stop();
    if (shopWasOpen) this._scheduleFeaturedPreviewRefresh();
  }

  _openSettingsModal() {
    this._hideAllModals();
    this._syncSettingsUI();
    if (this.dom.settingsFooter) {
      this.dom.settingsFooter.classList.toggle('hidden', this.inMenu);
    }
    this.dom.settingsModal.classList.remove('hidden');
  }

  _ensureShopPreviewStage() {
    if (!this.shopPreview && this.dom.shopPreviewCanvas) {
      this.shopPreview = new ShopPreviewStage(this.dom.shopPreviewCanvas);
    }
    return this.shopPreview;
  }

  _getCoinIconUrl() {
    const stage = this._ensureShopPreviewStage();
    return stage ? stage.getCoinIconUrl() : '';
  }

  _formatCoinButtonHtml(price) {
    const iconUrl = this._getCoinIconUrl();
    return iconUrl
      ? `<img class="shop-coin-icon" src="${iconUrl}" alt="" aria-hidden="true" /><span>${price}</span>`
      : `<span>${price}</span>`;
  }

  _openShopConfirm(cat, item) {
    this._pendingPurchase = { cat, item };
    const coinUrl = this._getCoinIconUrl();
    const stage = this._ensureShopPreviewStage();
    const thumbUrl = stage ? stage.getCachedThumbnail(cat, item) : '';
    const remaining = Math.max(0, this.economy.coins - item.price);

    if (this.dom.shopConfirmThumb) {
      this.dom.shopConfirmThumb.src = thumbUrl;
    }
    if (this.dom.shopConfirmName) this.dom.shopConfirmName.textContent = item.name;
    if (this.dom.shopConfirmDesc) this.dom.shopConfirmDesc.textContent = item.desc;
    if (this.dom.shopConfirmCoinIcon && coinUrl) this.dom.shopConfirmCoinIcon.src = coinUrl;
    if (this.dom.shopConfirmPrice) this.dom.shopConfirmPrice.textContent = String(item.price);
    if (this.dom.shopConfirmBalance) {
      this.dom.shopConfirmBalance.textContent = `After purchase: ${remaining.toLocaleString()} coins`;
    }
    if (this.dom.shopConfirmModal) {
      this.dom.shopConfirmModal.classList.remove('hidden');
    }
  }

  _closeShopConfirm() {
    this._pendingPurchase = null;
    if (this.dom.shopConfirmModal) {
      this.dom.shopConfirmModal.classList.add('hidden');
    }
  }

  _confirmPendingPurchase() {
    if (!this._pendingPurchase) return;
    const { cat, item } = this._pendingPurchase;
    this._closeShopConfirm();

    const res = purchaseOrEquipSkin(this.economy, cat, item.id);
    if (!res.ok) {
      this._showToast(`Need ${res.needed} more coins`);
      return;
    }

    this._syncShopCardsState();
    this._showToast(`Purchased ${res.skin.name}`);

    syncShopEquip({ category: cat, skinId: item.id }).then((srv) => {
      if (srv?.synced && srv.economy) {
        applyServerEconomy(this.economy, srv.economy);
        this._syncShopCardsState();
      }
    });
  }

  _previewShopItem(category, item) {
    const stage = this._ensureShopPreviewStage();
    this.shopPreviewItemId = item.id;
    if (this.dom.shopPreviewName) this.dom.shopPreviewName.textContent = item.name;
    if (this.dom.shopGrid) {
      this.dom.shopGrid.querySelectorAll('.shop-item').forEach((el) => {
        el.classList.toggle('previewing', el.dataset.itemId === item.id);
      });
    }
    if (stage) {
      stage.showItem(category, item);
      stage.start();
    }
  }

  _syncShopCardsState() {
    if (!this.dom.shopGrid) return;
    const cat = this.shopTab;
    const items = SHOP_CATALOG[cat] || [];
    const owned = this.economy.owned[cat] || [];
    const equippedId = this.economy.equipped[cat];
    if (this.dom.shopCoinsAmount) {
      this.dom.shopCoinsAmount.textContent = this.economy.coins.toLocaleString();
    }

    this.dom.shopGrid.querySelectorAll('.shop-item').forEach((card) => {
      const id = card.dataset.itemId;
      const item = items.find((it) => it.id === id);
      if (!item) return;
      const isOwned = owned.includes(id);
      const isEquipped = equippedId === id;
      const canAfford = this.economy.coins >= item.price;

      card.classList.toggle('equipped', isEquipped);
      card.classList.toggle('previewing', this.shopPreviewItemId === id);

      const badge = card.querySelector('.shop-icon-badge');
      if (badge) {
        badge.classList.toggle('hidden', !isEquipped);
      }

      const btn = card.querySelector('button');
      if (btn) {
        if (isEquipped) {
          btn.className = 'shop-action-btn is-equipped';
          btn.textContent = 'Equipped';
          btn.disabled = true;
        } else if (isOwned) {
          btn.className = 'shop-action-btn equip';
          btn.textContent = 'Equip';
          btn.disabled = false;
        } else {
          btn.className = `shop-action-btn ${canAfford ? 'buy' : 'buy locked'}`;
          btn.innerHTML = this._formatCoinButtonHtml(item.price);
          btn.disabled = false;
        }
      }
    });
  }

  _openShopModal(tab = this.shopTab, focusItemId = null) {
    const alreadyOpen = !this.dom.shopModal.classList.contains('hidden');
    if (!alreadyOpen) {
      this._hideAllModals();
    }
    this.shopTab = SHOP_CATALOG[tab] ? tab : 'car';
    this.dom.shopTabCar.classList.toggle('active', this.shopTab === 'car');
    this.dom.shopTabTruck.classList.toggle('active', this.shopTab === 'truck');
    this.dom.shopTabTrailer.classList.toggle('active', this.shopTab === 'trailer');

    const stage = this._ensureShopPreviewStage();
    if (stage) stage.clearThumbQueue();

    const coinUrl = this._getCoinIconUrl();
    if (this.dom.shopHeaderCoinIcon && coinUrl && this.dom.shopHeaderCoinIcon.src !== coinUrl) {
      this.dom.shopHeaderCoinIcon.src = coinUrl;
    }
    if (this.dom.shopCoinsAmount) {
      this.dom.shopCoinsAmount.textContent = this.economy.coins.toLocaleString();
    }

    const items = SHOP_CATALOG[this.shopTab];
    const owned = this.economy.owned[this.shopTab];
    const equippedId = this.economy.equipped[this.shopTab];
    const initialPreviewItem =
      items.find((it) => it.id === focusItemId) ||
      items.find((it) => it.id === equippedId) ||
      items[0];

    this.dom.shopGrid.innerHTML = '';
    const frag = document.createDocumentFragment();
    for (const item of items) {
      const isOwned = owned.includes(item.id);
      const isEquipped = equippedId === item.id;
      const canAfford = this.economy.coins >= item.price;

      const card = document.createElement('div');
      card.className = `shop-item${isEquipped ? ' equipped' : ''}${initialPreviewItem?.id === item.id ? ' previewing' : ''}`;
      card.dataset.itemId = item.id;
      card.title = `${item.name} — ${item.desc}`;

      let btnClass = 'shop-action-btn ';
      let btnInner = '';
      if (isEquipped) {
        btnClass += 'is-equipped';
        btnInner = 'Equipped';
      } else if (isOwned) {
        btnClass += 'equip';
        btnInner = 'Equip';
      } else {
        btnClass += canAfford ? 'buy' : 'buy locked';
        btnInner = this._formatCoinButtonHtml(item.price);
      }

      card.innerHTML = `
        <div class="shop-icon-box">
          <span class="shop-icon-badge${isEquipped ? '' : ' hidden'}">ON</span>
          <img class="shop-thumb-img" alt="${item.name}" draggable="false" />
        </div>
        <div class="shop-item-name">${item.name}</div>
        <button class="${btnClass}" type="button" ${isEquipped ? 'disabled' : ''}>${btnInner}</button>
      `;

      const thumbImg = card.querySelector('.shop-thumb-img');
      if (stage && thumbImg) {
        const catForThumb = this.shopTab;
        stage.requestThumbnail(catForThumb, item, (url) => {
          thumbImg.src = url;
          thumbImg.classList.add('loaded');
        });
      }

      card.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        this._previewShopItem(this.shopTab, item);
      });
      card.addEventListener('pointerenter', (e) => {
        if (e.pointerType === 'mouse' && this.shopPreviewItemId !== item.id) {
          this._previewShopItem(this.shopTab, item);
        }
      });

      const btn = card.querySelector('button');
      btn.addEventListener('click', () => {
        this.sound.unlock();
        const cat = this.shopTab;
        const ownedList = this.economy.owned[cat] || [];
        if (!ownedList.includes(item.id)) {
          this._previewShopItem(cat, item);
          if (this.economy.coins < item.price) {
            this._showToast(`Need ${item.price - this.economy.coins} more coins`);
            return;
          }
          this._openShopConfirm(cat, item);
          return;
        }

        const res = purchaseOrEquipSkin(this.economy, cat, item.id);
        if (!res.ok) return;

        this.gameScene.applyPlayerSkins({ [cat]: res.skin });
        this._featuredPreviewDirty[cat === 'car' ? 'car' : 'truck'] = true;
        this._previewShopItem(cat, item);
        this._syncShopCardsState();
        this._showToast(`Equipped ${res.skin.name}`);

        syncShopEquip({ category: cat, skinId: item.id }).then((srv) => {
          if (srv?.synced && srv.economy) {
            applyServerEconomy(this.economy, srv.economy);
            this._syncShopCardsState();
          }
        });
      });

      frag.appendChild(card);
    }
    this.dom.shopGrid.appendChild(frag);

    this.dom.shopModal.classList.remove('hidden');
    if (initialPreviewItem) {
      requestAnimationFrame(() => this._previewShopItem(this.shopTab, initialPreviewItem));
    }
  }

  _renderLeaderboardRows(board, scope = this.lbScope) {
    this.dom.lbList.innerHTML = '';
    if (!Array.isArray(board) || board.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'lb-empty';
      empty.textContent =
        scope === 'total'
          ? 'No cumulative scores yet. Complete a Daily Challenge to claim #1.'
          : 'No scores yet today. Be the first on the board!';
      this.dom.lbList.appendChild(empty);
      return;
    }
    board.forEach((entry, i) => {
      const row = document.createElement('div');
      row.className = `lb-row${entry.isPlayer ? ' is-me' : ''}`;
      if (scope === 'total') {
        const days = entry.daysPlayed || 1;
        row.innerHTML = `
          <div class="lb-left">
            <span class="lb-rank">#${i + 1}</span>
            <span class="lb-user">${entry.username}</span>
          </div>
          <div class="lb-right">
            <span class="lb-meta">${days} ${days === 1 ? 'daily' : 'dailies'}</span>
            <span class="lb-time">${(entry.totalPoints || 0).toLocaleString()} pts</span>
          </div>
        `;
      } else {
        row.innerHTML = `
          <div class="lb-left">
            <span class="lb-rank">#${i + 1}</span>
            <span class="lb-user">${entry.username}</span>
          </div>
          <div class="lb-right">
            <span class="lb-meta">${formatTime(entry.totalTime)} · ${entry.alignPct}%</span>
            <span class="lb-time">${(entry.points || 0).toLocaleString()} pts</span>
          </div>
        `;
      }
      this.dom.lbList.appendChild(row);
    });
  }

  _openLeaderboardModal(modeId = this.lbTabMode, scope = this.lbScope) {
    this._hideAllModals();
    this.lbTabMode = modeId === 'truck' ? 'truck' : 'car';
    this.lbScope = scope === 'total' ? 'total' : 'daily';

    this.dom.lbScopeDaily?.classList.toggle('active', this.lbScope === 'daily');
    this.dom.lbScopeTotal?.classList.toggle('active', this.lbScope === 'total');
    this.dom.lbTabCar.classList.toggle('active', this.lbTabMode === 'car');
    this.dom.lbTabTruck.classList.toggle('active', this.lbTabMode === 'truck');

    const requestedMode = this.lbTabMode;
    const requestedScope = this.lbScope;
    const modeLabel = requestedMode === 'truck' ? 'Truck' : 'Car';
    const prog = getDailyProgress(requestedMode, this.todayKey);
    const totals = getPlayerTotals()[requestedMode];
    const rem = MAX_DAILY_ATTEMPTS - prog.attemptsUsed;

    if (this.dom.lbModalSub) {
      this.dom.lbModalSub.textContent =
        requestedScope === 'total'
          ? `Cumulative ${modeLabel} points across all Daily Challenges.`
          : `Today's best ${modeLabel} score (max ${MAX_DAILY_ATTEMPTS} attempts).`;
    }
    if (this.dom.lbProgressBanner) {
      if (requestedScope === 'total') {
        this.dom.lbProgressBanner.textContent = `Your ${modeLabel} Total: ${totals.totalPoints.toLocaleString()} pts · ${totals.daysPlayed} ${totals.daysPlayed === 1 ? 'Daily' : 'Dailies'}`;
      } else {
        this.dom.lbProgressBanner.textContent = `Today (${modeLabel}): ${this._formatDailyProgressLabel(prog)}`;
      }
    }
    if (this.dom.lbPlayBtn) {
      if (rem <= 0) {
        this.dom.lbPlayBtn.textContent = `All ${MAX_DAILY_ATTEMPTS} ${modeLabel} Attempts Used`;
        this.dom.lbPlayBtn.disabled = true;
      } else {
        this.dom.lbPlayBtn.textContent =
          prog.attemptsUsed > 0
            ? `Play Daily ${modeLabel} (${rem} left)`
            : `Play Daily ${modeLabel}`;
        this.dom.lbPlayBtn.disabled = false;
      }
    }

    if (requestedScope === 'total') {
      const localBoard = getTotalLeaderboard(requestedMode);
      this._renderLeaderboardRows(localBoard, 'total');
      this.dom.leaderboardModal.classList.remove('hidden');

      fetchTotalLeaderboard(requestedMode).then((res) => {
        if (
          res?.synced &&
          this.lbTabMode === requestedMode &&
          this.lbScope === 'total' &&
          !this.dom.leaderboardModal.classList.contains('hidden')
        ) {
          this._renderLeaderboardRows(res.entries, 'total');
        }
      });
    } else {
      const dailyLv = generateDailyLevel(requestedMode, this.todayKey);
      const localBoard = getDailyLeaderboard(requestedMode, dailyLv.parTime, this.todayKey);
      this._renderLeaderboardRows(localBoard, 'daily');
      this.dom.leaderboardModal.classList.remove('hidden');

      fetchDailyLeaderboard(requestedMode, dailyLv.parTime, this.todayKey).then((res) => {
        if (
          res?.synced &&
          this.lbTabMode === requestedMode &&
          this.lbScope === 'daily' &&
          !this.dom.leaderboardModal.classList.contains('hidden')
        ) {
          this._renderLeaderboardRows(res.entries, 'daily');
        }
      });
    }
  }

  _openLevelsModal(filter = this.levelsFilter || 'all') {
    if (this.isDailySession) {
      this._openLeaderboardModal(this.modeId);
      return;
    }
    this._hideAllModals();
    this.levelsFilter = filter;

    const isTruck = this.modeId === 'truck';
    const mode = this._getCurrentMode();
    this.dom.levelsModalTitle.textContent = isTruck ? 'Select Truck Level' : 'Select Car Level';
    if (this.dom.levelsModalSub) {
      this.dom.levelsModalSub.textContent = `${mode.levels.length} levels`;
    }
    if (this.dom.levelsFilterBar) {
      this.dom.levelsFilterBar.querySelectorAll('.levels-filter-btn').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.filter === this.levelsFilter);
      });
    }
    this.dom.levelsGrid.innerHTML = '';

    if (this.levelsFilter === 'all') {
      const frTile = document.createElement('button');
      frTile.className = `level-tile freeroam-tile${this.isFreeRoamSession ? ' current' : ''}`;
      const frTitle = isTruck ? 'Free Roam · Harbor Port' : 'Free Roam · Downtown City';
      const frCount = isTruck ? '6 Port Bays' : '8 City Spots';
      const frSub = this.isFreeRoamSession
        ? 'Current Map'
        : isTruck
          ? 'Open Port & Warehouse Yard'
          : 'Open City Playground';
      frTile.innerHTML = `
        <div class="tile-top">
          <span class="tile-title">${frTitle}</span>
        </div>
        <div class="tile-meta">
          <span>Open</span>
          <span>${frCount}</span>
        </div>
        <div class="tile-best">${frSub}</div>
      `;
      frTile.addEventListener('click', () => this.startFreeRoam(this.modeId));
      this.dom.levelsGrid.appendChild(frTile);
    }

    let activeTileEl = null;
    mode.levels.forEach((lv, idx) => {
      if (this.levelsFilter !== 'all' && lv.difficulty !== this.levelsFilter) return;
      const rec = this.records[this._recordKey(this.modeId, lv.id)];
      const stars = rec ? rec.stars : 0;
      const starHtml = renderStarsSvg(stars, 15);
      const isCurrent = !this.isFreeRoamSession && idx === this.levelIndex;

      const tile = document.createElement('button');
      tile.className = `level-tile${isCurrent ? ' current' : ''}`;
      tile.innerHTML = `
        <div class="tile-top">
          <span class="tile-title">${lv.name}</span>
          <span class="tile-stars">${starHtml}</span>
        </div>
        <div class="tile-meta">
          <span>${lv.difficulty}</span>
        </div>
        ${
          rec
            ? `<div class="tile-best">Best ${formatTime(rec.bestTime)}</div>`
            : `<div class="tile-best unplayed">Unplayed</div>`
        }
      `;
      tile.addEventListener('click', () => this.startMode(this.modeId, idx));
      this.dom.levelsGrid.appendChild(tile);
      if (isCurrent) activeTileEl = tile;
    });

    this.dom.levelsModal.classList.remove('hidden');
    if (activeTileEl) {
      requestAnimationFrame(() => activeTileEl.scrollIntoView({ block: 'nearest' }));
    }
  }

  async _showVictory(alignPct) {
    this.completed = true;
    this.timerRunning = false;
    this.sound.playVictory();

    this._pushGhostFrame(this.elapsed);

    const lv = this.level;
    const mode = this._getCurrentMode();
    const rawTime = Number(this.elapsed.toFixed(2));
    const totalTime = Number((rawTime + this.penaltySec).toFixed(2));
    const stars = computeStars(lv, totalTime, this.bumps);
    const isBullseye = alignPct >= 92;

    let pointsBreakdown = calculateLevelPoints({
      totalTime,
      parTime: lv.parTime,
      alignPct,
      bumps: this.bumps,
    });
    let points = pointsBreakdown.total;
    let bestPoints = points;
    let attemptsUsed = 0;
    let attemptsRemaining = MAX_DAILY_ATTEMPTS;

    let reward = calculateCoinReward({
      totalTime,
      parTime: lv.parTime,
      bumps: this.bumps,
      alignPct,
      isDaily: this.isDailySession,
      isTruck: Boolean(lv.isTruck),
    });
    let newWallet = awardCoins(this.economy, reward.total);

    let rank = null;
    let streakCount = getStreakState(this.todayKey).count;
    let isNewBestTime = false;
    let board = null;

    if (this.isDailySession) {
      const res = await submitDailyRun({
        modeId: this.modeId,
        dateKey: this.todayKey,
        totalTime,
        rawTime,
        penaltySec: this.penaltySec,
        bumps: this.bumps,
        alignPct,
        stars,
        parTime: lv.parTime,
        ghostFrames: this.recordingFrames,
      });
      points = res.points ?? points;
      if (res.pointsBreakdown) pointsBreakdown = res.pointsBreakdown;
      bestPoints = res.bestPoints ?? points;
      attemptsUsed = res.attemptsUsed ?? 1;
      attemptsRemaining = res.attemptsRemaining ?? Math.max(0, MAX_DAILY_ATTEMPTS - attemptsUsed);
      rank = res.rank;
      streakCount = res.streak;
      board = res.board;
      isNewBestTime = res.isNewBest;
      if (res.synced && res.economy) {
        applyServerEconomy(this.economy, res.economy);
        newWallet = this.economy.coins;
        if (res.reward) reward = res.reward;
      }
    } else {
      const key = this._recordKey(this.modeId, lv.id);
      const prev = this.records[key];
      const prevPts = Number(prev?.bestPoints) || 0;
      isNewBestTime = !prev || points > prevPts || (points === prevPts && totalTime < prev.bestTime);
      bestPoints = Math.max(prevPts, points);
      this.records[key] = {
        bestTime: prev ? Math.min(prev.bestTime, totalTime) : totalTime,
        bestPoints,
        stars: prev ? Math.max(prev.stars, stars) : stars,
      };
      saveRecords(this.records);
      if (isNewBestTime && this.recordingFrames.length > 2) {
        saveGhostRecording(key, this.recordingFrames);
      }

      const srv = await submitPracticeRun({
        modeId: this.modeId,
        levelId: lv.id,
        rawTime,
        totalTime,
        bumps: this.bumps,
        alignPct,
        stars,
        ghostFrames: isNewBestTime ? this.recordingFrames : undefined,
      });
      if (srv?.synced) {
        if (srv.economy) {
          applyServerEconomy(this.economy, srv.economy);
          newWallet = this.economy.coins;
        }
        if (srv.reward) reward = srv.reward;
        if (srv.points) points = srv.points;
        if (srv.pointsBreakdown) pointsBreakdown = srv.pointsBreakdown;
        if (srv.record) {
          this.records[key] = srv.record;
          bestPoints = Math.max(bestPoints, Number(srv.record.bestPoints) || 0);
          saveRecords(this.records);
        }
      }
    }

    if (this.dom.vPointsEarned) {
      this.dom.vPointsEarned.textContent = `${points.toLocaleString()} PTS`;
      if (this.isDailySession) {
        this.dom.vPointsMeta.textContent = `Attempt ${attemptsUsed}/${MAX_DAILY_ATTEMPTS} · Best ${bestPoints.toLocaleString()} pts`;
      } else {
        this.dom.vPointsMeta.textContent = `Best: ${bestPoints.toLocaleString()} pts`;
      }
      const bumpPtsStr =
        pointsBreakdown.cleanPts >= 0
          ? `No Bumps +${pointsBreakdown.cleanPts}`
          : `Bumps ${pointsBreakdown.cleanPts}`;
      this.dom.vPointsBreakdown.textContent = `Finish ${pointsBreakdown.base} · Time +${pointsBreakdown.speedPts} · Parking +${pointsBreakdown.qualityPts} · ${bumpPtsStr}`;
    }

    if (this.dom.vCoinsEarned) {
      this.dom.vCoinsEarned.textContent = `+${reward.total} COINS`;
      this.dom.vCoinsWallet.textContent = `Balance: ${newWallet.toLocaleString()}`;
    }

    this._updateLevelHUD();
    this._updateMenuUI();

    this.dom.victoryStars.innerHTML = renderStarsSvg(stars, 34);
    this.dom.victoryTitle.textContent =
      stars === 3 ? 'Flawless Park' : stars === 2 ? 'Clean Park' : 'Parked';
    this.dom.victorySub.textContent = this.isDailySession
      ? `${lv.name} · ${lv.theme?.name || 'Daily'}`
      : lv.name;

    const badges = [];
    if (totalTime <= lv.parTime) badges.push('<span class="vbadge gold">Beat Target Time</span>');
    if (isBullseye) badges.push('<span class="vbadge gold">Perfect Park</span>');
    if (this.bumps === 0) badges.push('<span class="vbadge">No Bumps</span>');
    if (isNewBestTime) badges.push('<span class="vbadge">New Best</span>');
    this.dom.victoryBadges.innerHTML = badges.join('');

    this.dom.vTime.textContent = formatTime(totalTime);
    this.dom.vTimePar.textContent =
      this.penaltySec > 0 ? `+${this.penaltySec}s from bumps` : `Target ${lv.parTime}s`;
    this.dom.vAlign.textContent = `${alignPct}%`;
    this.dom.vAlignNote.textContent = isBullseye ? 'Perfect' : alignPct >= 82 ? 'Good' : 'Pass';
    this.dom.vBumps.textContent = String(this.bumps);
    this.dom.vBumpsNote.textContent =
      this.bumps === 0 ? 'No penalty' : `+${this.penaltySec}s penalty`;

    if (this.isDailySession) {
      if (board) {
        this.dom.victoryLb.classList.remove('hidden');
        this.dom.victoryLbRank.textContent = `Rank #${rank}`;
        this.dom.victoryLbStreak.textContent = `${streakCount}d Streak`;
        this.dom.victoryLbRows.innerHTML = '';
        board.slice(0, 5).forEach((entry, idx) => {
          const r = document.createElement('div');
          r.className = `lb-row${entry.isPlayer ? ' is-me' : ''}`;
          r.innerHTML = `
            <div class="lb-left">
              <span class="lb-rank">#${idx + 1}</span>
              <span class="lb-user">${entry.username}</span>
            </div>
            <div class="lb-right">
              <span class="lb-meta">${formatTime(entry.totalTime)}</span>
              <span class="lb-time">${(entry.points || 0).toLocaleString()} pts</span>
            </div>
          `;
          this.dom.victoryLbRows.appendChild(r);
        });
      } else {
        this.dom.victoryLb.classList.add('hidden');
      }
      this.dom.btnVictoryNext.classList.add('hidden');
      if (this.dom.btnVictoryRetry) {
        if (attemptsRemaining <= 0) {
          this.dom.btnVictoryRetry.classList.add('hidden');
        } else {
          this.dom.btnVictoryRetry.classList.remove('hidden');
          this.dom.btnVictoryRetry.textContent = `Retry (${attemptsRemaining} left)`;
        }
      }
    } else {
      this.dom.victoryLb.classList.add('hidden');
      this.dom.btnVictoryNext.classList.remove('hidden');
      if (this.dom.btnVictoryRetry) {
        this.dom.btnVictoryRetry.classList.remove('hidden');
        this.dom.btnVictoryRetry.textContent = 'Retry';
      }
      const hasNext = this.levelIndex < mode.levels.length - 1;
      const unit = this.modeId === 'truck' ? 'Dock' : 'Lot';
      this.dom.btnVictoryNext.textContent = hasNext ? `Next ${unit}` : `Replay ${unit} 1`;
    }

    this.lastShareText = buildShareScorecard({
      modeId: this.modeId,
      levelName: lv.name,
      isDaily: this.isDailySession,
      dateKey: this.todayKey,
      points,
      attemptsUsed: this.isDailySession ? attemptsUsed : undefined,
      totalTime,
      bumps: this.bumps,
      alignPct,
      stars,
      rank,
      streak: streakCount,
    });

    this.dom.parkStatus.classList.add('hidden');
    this.dom.victoryModal.classList.remove('hidden');
  }

  _pushGhostFrame(t) {
    if (this.recordingFrames.length >= 1500) return;
    const f = this.car.isTruck
      ? [
          Number(t.toFixed(2)),
          Number(this.car.x.toFixed(2)),
          Number(this.car.z.toFixed(2)),
          Number(this.car.heading.toFixed(3)),
          Number(this.car.trailerHeading.toFixed(3)),
        ]
      : [
          Number(t.toFixed(2)),
          Number(this.car.x.toFixed(2)),
          Number(this.car.z.toFixed(2)),
          Number(this.car.heading.toFixed(3)),
        ];
    this.recordingFrames.push(f);
  }

  _resetAllInputs() {
    this.keys.clear();
    this.canvasPointers.clear();
    this.pinchLastDist = null;
    this.wheelDragging = false;
    this.wheelPointerId = null;
    this._resetTouchPedals();
    this._resetTouchSteer();
    this.container.classList.remove('dragging');
    this.dom.wheelHit.classList.remove('grabbing');
  }

  _bindEvents() {
    const UI_CLICK_SELECTOR =
      'button:not(.pedal-btn):not(.steer-arrow-btn), .level-card, .shop-item';
    document.addEventListener(
      'click',
      (e) => {
        const el = e.target?.closest?.(UI_CLICK_SELECTOR);
        if (!el || el.disabled) return;
        if (el.id === 'opt-sound-off' || el.id === 'opt-sound-on') return;
        if (
          el.classList.contains('close-btn') ||
          el.classList.contains('crumb-link') ||
          el.classList.contains('menu-return-btn') ||
          el.id === 'explorer-back-btn' ||
          el.id === 'btn-victory-menu'
        ) {
          this.sound.playUiPop('back');
        } else if (
          el.classList.contains('menu-btn-hero') ||
          el.classList.contains('menu-btn-gold') ||
          el.classList.contains('primary-btn') ||
          el.classList.contains('shop-action-btn')
        ) {
          this.sound.playUiPop('primary');
        } else if (
          el.classList.contains('seg-btn') ||
          el.classList.contains('shop-tab') ||
          el.classList.contains('lb-tab') ||
          el.classList.contains('explorer-tab') ||
          el.classList.contains('levels-filter-btn')
        ) {
          this.sound.playUiPop('tab');
        } else {
          this.sound.playUiPop('click');
        }
      },
      true
    );

    let lastHoverBtn = null;
    document.addEventListener('pointerover', (e) => {
      if (e.pointerType !== 'mouse') return;
      const el = e.target?.closest?.(UI_CLICK_SELECTOR);
      if (!el || el === lastHoverBtn || el.disabled) return;
      lastHoverBtn = el;
      this.sound.playUiPop('hover');
    });
    document.addEventListener('pointerout', (e) => {
      if (e.target === lastHoverBtn) lastHoverBtn = null;
    });

    document.getElementById('menu-expand-btn')?.addEventListener('click', (e) => {
      toggleExpandView(e);
    });
    document.getElementById('btn-expand')?.addEventListener('click', (e) => {
      toggleExpandView(e);
    });

    document.getElementById('menu-play-btn').addEventListener('click', (e) => {
      this.sound.unlock();
      if (tryExpandOnUserAction(e, { action: 'play_menu' })) return;
      this._showMenuPlay();
    });
    document.getElementById('menu-daily-btn').addEventListener('click', () => {
      this.sound.unlock();
      this._showMenuModePicker('play');
    });
    document.getElementById('menu-practice-btn').addEventListener('click', () => {
      this.sound.unlock();
      this._showMenuModePicker('practice');
    });
    document.querySelectorAll('#main-menu [data-crumb]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dest = btn.dataset.crumb;
        if (dest === 'home') this._showMenuHome();
        else if (dest === 'play') this._showMenuPlay();
        else if (dest === 'practice') this._showMenuModePicker('practice');
      });
    });
    document.getElementById('menu-pick-car').addEventListener('click', (e) => {
      this.sound.unlock();
      if (this.menuFlow === 'play') {
        const prog = getDailyProgress('car', this.todayKey);
        if (prog.attemptsUsed < MAX_DAILY_ATTEMPTS && tryExpandOnUserAction(e, { action: 'daily', modeId: 'car' })) return;
        this.startDaily('car');
      } else {
        this._showMenuPracticeType('car');
      }
    });
    document.getElementById('menu-pick-truck').addEventListener('click', (e) => {
      this.sound.unlock();
      if (this.menuFlow === 'play') {
        const prog = getDailyProgress('truck', this.todayKey);
        if (prog.attemptsUsed < MAX_DAILY_ATTEMPTS && tryExpandOnUserAction(e, { action: 'daily', modeId: 'truck' })) return;
        this.startDaily('truck');
      } else {
        this._showMenuPracticeType('truck');
      }
    });
    document.getElementById('menu-practice-lots-btn').addEventListener('click', () => {
      this.sound.unlock();
      this.startMode(this.practiceVehicle, 0);
    });
    document.getElementById('menu-practice-freeroam-btn').addEventListener('click', () => {
      this.sound.unlock();
      this.startFreeRoam(this.practiceVehicle);
    });
    document.getElementById('menu-shop-btn').addEventListener('click', () => {
      this.sound.unlock();
      this._openShopModal(this.modeId === 'truck' ? 'truck' : 'car');
    });
    document.getElementById('menu-settings-btn').addEventListener('click', () => {
      this._openSettingsModal();
    });
    document.getElementById('menu-leaderboard-btn').addEventListener('click', () => {
      this._openLeaderboardModal('car');
    });

    if (this.dom.menuScrollFeaturedBtn && this.dom.menuFeaturedDaily) {
      this.dom.menuScrollFeaturedBtn.addEventListener('click', () => {
        this.dom.menuFeaturedDaily.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
    document.getElementById('featured-car-explore-btn')?.addEventListener('click', (e) => {
      this.sound.unlock();
      if (tryExpandOnUserAction(e, { action: 'explorer', modeId: 'car' })) return;
      this._openMapExplorer('car');
    });
    document.getElementById('featured-truck-explore-btn')?.addEventListener('click', (e) => {
      this.sound.unlock();
      if (tryExpandOnUserAction(e, { action: 'explorer', modeId: 'truck' })) return;
      this._openMapExplorer('truck');
    });
    document.getElementById('featured-car-play-btn')?.addEventListener('click', (e) => {
      this.sound.unlock();
      const prog = getDailyProgress('car', this.todayKey);
      if (prog.attemptsUsed < MAX_DAILY_ATTEMPTS && tryExpandOnUserAction(e, { action: 'daily', modeId: 'car' })) return;
      this.startDaily('car');
    });
    document.getElementById('featured-truck-play-btn')?.addEventListener('click', (e) => {
      this.sound.unlock();
      const prog = getDailyProgress('truck', this.todayKey);
      if (prog.attemptsUsed < MAX_DAILY_ATTEMPTS && tryExpandOnUserAction(e, { action: 'daily', modeId: 'truck' })) return;
      this.startDaily('truck');
    });

    document.getElementById('explorer-back-btn')?.addEventListener('click', () => this._closeMapExplorer(true));
    this.dom.explorerTabCar?.addEventListener('click', () => this._openMapExplorer('car'));
    this.dom.explorerTabTruck?.addEventListener('click', () => this._openMapExplorer('truck'));
    this.dom.explorerViewToggle?.addEventListener('click', () => {
      this.explorerTopDown = !this.explorerTopDown;
      this.gameScene.setExplorePitch(this.explorerTopDown ? 0.04 : 0.54);
      this.dom.explorerViewToggle.textContent = this.explorerTopDown ? '3D View' : 'Top View';
      this.dom.explorerViewToggle.classList.toggle('active', this.explorerTopDown);
    });
    document.getElementById('explorer-zoom-in')?.addEventListener('click', () => this.gameScene.zoomBy(-7.5));
    document.getElementById('explorer-zoom-out')?.addEventListener('click', () => this.gameScene.zoomBy(7.5));
    document.getElementById('explorer-reset-btn')?.addEventListener('click', () => {
      this.explorerTopDown = false;
      this.gameScene.resetExploreCamera(this.level, false);
      if (this.dom.explorerViewToggle) {
        this.dom.explorerViewToggle.textContent = 'Top View';
        this.dom.explorerViewToggle.classList.remove('active');
      }
    });
    this.dom.explorerPlayBtn?.addEventListener('click', (e) => {
      this.sound.unlock();
      const prog = getDailyProgress(this.explorerModeId, this.todayKey);
      if (prog.attemptsUsed < MAX_DAILY_ATTEMPTS && tryExpandOnUserAction(e, { action: 'daily', modeId: this.explorerModeId })) return;
      this.startDaily(this.explorerModeId);
    });

    document.getElementById('close-settings-btn').addEventListener('click', () => this._hideAllModals());
    this.dom.settingsMenuBtn.addEventListener('click', () => this.showMainMenu());
    this.dom.optCtrlWheel.addEventListener('click', () => this._setControlMode('wheel'));
    this.dom.optCtrlArrows.addEventListener('click', () => this._setControlMode('arrows'));
    this.dom.optStickyOn.addEventListener('click', () => this._setStickySteer(true));
    this.dom.optStickyOff.addEventListener('click', () => this._setStickySteer(false));
    this.dom.optGhostOn.addEventListener('click', () => this._setGhostEnabled(true));
    this.dom.optGhostOff.addEventListener('click', () => this._setGhostEnabled(false));
    this.dom.optSoundOn.addEventListener('click', () => this._setMuted(false));
    this.dom.optSoundOff.addEventListener('click', () => this._setMuted(true));

    document.getElementById('close-shop-btn').addEventListener('click', () => this._hideAllModals());
    this.dom.shopTabCar.addEventListener('click', () => this._openShopModal('car'));
    this.dom.shopTabTruck.addEventListener('click', () => this._openShopModal('truck'));
    this.dom.shopTabTrailer.addEventListener('click', () => this._openShopModal('trailer'));
    this.dom.shopConfirmCancel?.addEventListener('click', () => this._closeShopConfirm());
    this.dom.shopConfirmClose?.addEventListener('click', () => this._closeShopConfirm());
    this.dom.shopConfirmBuy?.addEventListener('click', () => this._confirmPendingPurchase());
    this.dom.shopConfirmModal?.addEventListener('click', (e) => {
      if (e.target === this.dom.shopConfirmModal) this._closeShopConfirm();
    });

    this.dom.levelsFilterBar?.querySelectorAll('.levels-filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this._openLevelsModal(btn.dataset.filter || 'all');
      });
    });

    document.getElementById('close-lb-btn').addEventListener('click', () => this._hideAllModals());
    this.dom.lbScopeDaily?.addEventListener('click', () => this._openLeaderboardModal(this.lbTabMode, 'daily'));
    this.dom.lbScopeTotal?.addEventListener('click', () => this._openLeaderboardModal(this.lbTabMode, 'total'));
    this.dom.lbTabCar.addEventListener('click', () => this._openLeaderboardModal('car', this.lbScope));
    this.dom.lbTabTruck.addEventListener('click', () => this._openLeaderboardModal('truck', this.lbScope));
    document.getElementById('lb-play-btn').addEventListener('click', (e) => {
      this.sound.unlock();
      const prog = getDailyProgress(this.lbTabMode, this.todayKey);
      if (prog.attemptsUsed < MAX_DAILY_ATTEMPTS && tryExpandOnUserAction(e, { action: 'daily', modeId: this.lbTabMode })) return;
      this.startDaily(this.lbTabMode);
    });

    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }
      this.sound.unlock();

      if (code === 'Escape') {
        if (this.dom.shopConfirmModal && !this.dom.shopConfirmModal.classList.contains('hidden')) {
          this._closeShopConfirm();
        } else if (this._isModalOpen()) this._hideAllModals();
        else if (this.inMapExplorer) this._closeMapExplorer(true);
        else if (this.inMenu && !this.dom.menuPracticeTypeView.classList.contains('hidden')) {
          this._showMenuModePicker('practice');
        } else if (this.inMenu && !this.dom.menuModeView.classList.contains('hidden')) this._showMenuPlay();
        else if (this.inMenu && !this.dom.menuPlayView.classList.contains('hidden')) this._showMenuHome();
        else if (!this.inMenu) this._openSettingsModal();
        return;
      }
      if (this.inMenu) return;

      if (code === 'KeyR' && !e.repeat) {
        this._restartCurrent();
        return;
      }
      if (code === 'KeyC' && !e.repeat && !this._isModalOpen()) {
        this.gameScene.resetCamera(this.car.heading);
        return;
      }
      if (code === 'KeyM' && !e.repeat) {
        this._toggleMute();
        return;
      }
      if (code === 'KeyT' && !e.repeat && !this._isModalOpen()) {
        this._toggleStickySteer();
        return;
      }
      if (code === 'KeyJ' && !e.repeat && !this._isModalOpen()) {
        this._toggleControlMode();
        return;
      }
      if (code === 'KeyG' && !e.repeat && !this._isModalOpen()) {
        this._setGhostEnabled(!this.ghostEnabled);
        return;
      }
      if (code === 'KeyO' && !e.repeat) {
        if (!this.dom.settingsModal.classList.contains('hidden')) this._hideAllModals();
        else this._openSettingsModal();
        return;
      }
      this.keys.add(code);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => this._resetAllInputs());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this._resetAllInputs();
    });

    const bindPedal = (el, key) => {
      const activeIds = new Set();
      const setState = () => {
        const pressed = activeIds.size > 0;
        this.touchPedals[key] = pressed;
        el.classList.toggle('pressed', pressed);
      };
      el.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        this.sound.unlock();
        activeIds.add(e.pointerId);
        try {
          el.setPointerCapture(e.pointerId);
        } catch {
        }
        setState();
      });
      const release = (e) => {
        if (activeIds.delete(e.pointerId)) setState();
      };
      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
      el.addEventListener('lostpointercapture', release);
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    };
    bindPedal(this.dom.pedalFwd, 'fwd');
    bindPedal(this.dom.pedalRev, 'rev');
    bindPedal(this.dom.pedalBrake, 'brake');

    const wheelHit = this.dom.wheelHit;
    const getWheelCenter = () => {
      const rect = wheelHit.getBoundingClientRect();
      return { cx: rect.left + rect.width * 0.5, cy: rect.top + rect.height * 0.5 };
    };

    wheelHit.addEventListener('pointerdown', (e) => {
      if (this.inMenu || this.completed || this._isModalOpen()) return;
      e.stopPropagation();
      e.preventDefault();
      this.sound.unlock();
      const spec = getVehicleSpec(this.car.isTruck);
      this.centeringSteer = false;
      this.wheelDragging = true;
      this.wheelPointerId = e.pointerId;
      this.wheelDownPos = { x: e.clientX, y: e.clientY };
      this.wheelMoved = false;
      this.wheelDragDeg = -(this.car.steerAngle / spec.maxSteer) * this.WHEEL_DRAG_DEG;
      const { cx, cy } = getWheelCenter();
      this.wheelLastAngle = Math.atan2(e.clientY - cy, e.clientX - cx);
      this.wheelLastX = e.clientX;
      wheelHit.classList.add('grabbing');
      try {
        wheelHit.setPointerCapture(e.pointerId);
      } catch {
      }
    });

    wheelHit.addEventListener('pointermove', (e) => {
      if (!this.wheelDragging || e.pointerId !== this.wheelPointerId) return;
      e.stopPropagation();
      if (Math.hypot(e.clientX - this.wheelDownPos.x, e.clientY - this.wheelDownPos.y) > 6) {
        this.wheelMoved = true;
      }
      const { cx, cy } = getWheelCenter();
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy);

      let deltaDeg = 0;
      if (dist >= 14) {
        const angle = Math.atan2(dy, dx);
        let dRad = angle - this.wheelLastAngle;
        if (dRad > Math.PI) dRad -= Math.PI * 2;
        if (dRad < -Math.PI) dRad += Math.PI * 2;
        deltaDeg = (dRad * 180) / Math.PI;
        this.wheelLastAngle = angle;
      } else {
        deltaDeg = (e.clientX - this.wheelLastX) * 1.6;
      }
      this.wheelLastX = e.clientX;

      const spec = getVehicleSpec(this.car.isTruck);
      this.wheelDragDeg = Math.max(
        -this.WHEEL_DRAG_DEG,
        Math.min(this.WHEEL_DRAG_DEG, this.wheelDragDeg + deltaDeg)
      );
      this.car.steerAngle = -(this.wheelDragDeg / this.WHEEL_DRAG_DEG) * spec.maxSteer;
    });

    const endWheelDrag = (e) => {
      if (!this.wheelDragging) return;
      if (e && e.pointerId !== undefined && e.pointerId !== this.wheelPointerId) return;
      this.wheelDragging = false;
      this.wheelPointerId = null;
      wheelHit.classList.remove('grabbing');

      if (Math.abs(this.wheelDragDeg) < 7) {
        this.wheelDragDeg = 0;
        this.car.steerAngle = 0;
      }
    };
    wheelHit.addEventListener('pointerup', endWheelDrag);
    wheelHit.addEventListener('pointercancel', endWheelDrag);
    wheelHit.addEventListener('contextmenu', (e) => e.preventDefault());

    const bindSteerArrow = (el, key) => {
      const activeIds = new Set();
      const setState = () => {
        const pressed = activeIds.size > 0;
        this.touchSteer[key] = pressed;
        el.classList.toggle('pressed', pressed);
      };
      el.addEventListener('pointerdown', (e) => {
        if (this.inMenu || this.completed || this._isModalOpen()) return;
        e.stopPropagation();
        e.preventDefault();
        this.sound.unlock();
        activeIds.add(e.pointerId);
        try {
          el.setPointerCapture(e.pointerId);
        } catch {
        }
        setState();
      });
      const release = (e) => {
        if (activeIds.delete(e.pointerId)) setState();
      };
      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
      el.addEventListener('lostpointercapture', release);
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    };
    bindSteerArrow(this.dom.btnSteerLeft, 'left');
    bindSteerArrow(this.dom.btnSteerRight, 'right');

    const canvas = this.gameScene.renderer.domElement;
    canvas.addEventListener('pointerdown', (e) => {
      if (this.inMenu && !this.inMapExplorer) return;
      if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 2) return;
      this.sound.unlock();
      this._canvasPanMode = this.inMapExplorer && e.pointerType === 'mouse' && (e.button === 2 || e.shiftKey);
      this.canvasPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.canvasPointers.size === 2) {
        const pts = [...this.canvasPointers.values()];
        this.pinchLastDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        this._pinchLastMid = { x: (pts[0].x + pts[1].x) * 0.5, y: (pts[0].y + pts[1].y) * 0.5 };
      } else {
        this.pinchLastDist = null;
        this._pinchLastMid = null;
      }
      this.container.classList.add('dragging');
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      const prev = this.canvasPointers.get(e.pointerId);
      if (!prev) return;
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      prev.x = e.clientX;
      prev.y = e.clientY;

      if (this.canvasPointers.size === 1) {
        if (this.inMapExplorer && this._canvasPanMode) {
          this.gameScene.panExploreBy(dx, dy);
        } else {
          this.gameScene.orbitBy(-dx * 0.0115, -dy * 0.0088);
        }
      } else if (this.canvasPointers.size === 2) {
        const pts = [...this.canvasPointers.values()];
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        const mid = { x: (pts[0].x + pts[1].x) * 0.5, y: (pts[0].y + pts[1].y) * 0.5 };
        if (this.pinchLastDist !== null) {
          this.gameScene.zoomBy((this.pinchLastDist - dist) * 0.085);
        }
        if (this.inMapExplorer && this._pinchLastMid) {
          this.gameScene.panExploreBy(mid.x - this._pinchLastMid.x, mid.y - this._pinchLastMid.y);
        }
        this.pinchLastDist = dist;
        this._pinchLastMid = mid;
      }
    });

    const endCanvasPointer = (e) => {
      this.canvasPointers.delete(e.pointerId);
      if (this.canvasPointers.size < 2) {
        this.pinchLastDist = null;
        this._pinchLastMid = null;
      }
      if (this.canvasPointers.size === 0) {
        this._canvasPanMode = false;
        this.container.classList.remove('dragging');
      }
    };
    canvas.addEventListener('pointerup', endCanvasPointer);
    canvas.addEventListener('pointercancel', endCanvasPointer);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.inMenu && !this.inMapExplorer) return;
        e.preventDefault();
        this.gameScene.zoomBy(Math.sign(e.deltaY) * 2.4);
      },
      { passive: false }
    );

    document.getElementById('open-levels-btn').addEventListener('click', () => this._openLevelsModal());
    document.getElementById('close-levels-btn').addEventListener('click', () => this._hideAllModals());
    document.getElementById('btn-options').addEventListener('click', () => this._openSettingsModal());
    document.getElementById('btn-restart').addEventListener('click', () => this._restartCurrent());
    document.getElementById('btn-camera-reset').addEventListener('click', () => {
      this.gameScene.resetCamera(this.car.heading);
    });

    document.getElementById('btn-victory-menu').addEventListener('click', () => this.showMainMenu());
    document.getElementById('btn-victory-retry').addEventListener('click', () => this._restartCurrent());
    document.getElementById('btn-victory-next').addEventListener('click', () => {
      if (this.isDailySession) {
        this.startDaily(this.modeId === 'car' ? 'truck' : 'car');
      } else {
        const len = this._getCurrentMode().levels.length;
        this.loadLevel((this.levelIndex + 1) % len);
      }
    });

    document.getElementById('btn-victory-share').addEventListener('click', async () => {
      const res = await shareScorecard(this.lastShareText);
      if (res.ok) {
        this._showToast(res.method === 'reddit' ? 'Score posted' : 'Score copied');
      } else {
        this._showToast('Copy failed');
      }
    });

    [
      this.dom.settingsModal,
      this.dom.levelsModal,
      this.dom.leaderboardModal,
      this.dom.shopModal,
    ].forEach((m) => {
      if (!m) return;
      m.addEventListener('click', (e) => {
        if (e.target === m) this._hideAllModals();
      });
    });
  }

  _resetTouchPedals() {
    this.touchPedals.fwd = false;
    this.touchPedals.rev = false;
    this.touchPedals.brake = false;
    this.dom.pedalFwd.classList.remove('pressed');
    this.dom.pedalRev.classList.remove('pressed');
    this.dom.pedalBrake.classList.remove('pressed');
  }

  _resetTouchSteer() {
    this.touchSteer.left = false;
    this.touchSteer.right = false;
    if (this.dom.btnSteerLeft) this.dom.btnSteerLeft.classList.remove('pressed');
    if (this.dom.btnSteerRight) this.dom.btnSteerRight.classList.remove('pressed');
  }

  _setGhostEnabled(enabled) {
    this.ghostEnabled = Boolean(enabled);
    try {
      localStorage.setItem(GHOST_PREF_KEY, String(this.ghostEnabled));
    } catch {
    }
    this._syncSettingsUI();
  }

  _syncGhostUI() {
    this._syncSettingsUI();
  }

  _setControlMode(mode) {
    this.controlMode = mode === 'arrows' ? 'arrows' : 'wheel';
    this._resetTouchPedals();
    this._resetTouchSteer();
    this.wheelDragging = false;
    this.wheelPointerId = null;
    this.dom.wheelHit.classList.remove('grabbing');
    try {
      localStorage.setItem(CONTROL_MODE_KEY, this.controlMode);
    } catch {
    }
    this._syncSettingsUI();
  }

  _toggleControlMode() {
    this._setControlMode(this.controlMode === 'wheel' ? 'arrows' : 'wheel');
  }

  _setStickySteer(sticky) {
    this.stickySteer = Boolean(sticky);
    try {
      localStorage.setItem(STICKY_STORAGE_KEY, String(this.stickySteer));
    } catch {
    }
    this._syncSettingsUI();
  }

  _toggleStickySteer() {
    this._setStickySteer(!this.stickySteer);
  }

  _setMuted(muted) {
    this.sound.unlock();
    this.sound.setMuted(Boolean(muted));
    this._syncSettingsUI();
    if (!muted) this.sound.playUiPop('tab');
  }

  _toggleMute() {
    this._setMuted(!this.sound.muted);
  }

  _syncSettingsUI() {
    const isArrows = this.controlMode === 'arrows';
    this.dom.cockpitCard.classList.toggle('hidden', isArrows);
    this.dom.arrowsCard.classList.toggle('hidden', !isArrows);

    if (this.dom.optCtrlWheel) {
      this.dom.optCtrlWheel.classList.toggle('active', !isArrows);
      this.dom.optCtrlArrows.classList.toggle('active', isArrows);
      this.dom.optStickyOn.classList.toggle('active', this.stickySteer);
      this.dom.optStickyOff.classList.toggle('active', !this.stickySteer);
      this.dom.optGhostOn.classList.toggle('active', this.ghostEnabled);
      this.dom.optGhostOff.classList.toggle('active', !this.ghostEnabled);
      this.dom.optSoundOn.classList.toggle('active', !this.sound.muted);
      this.dom.optSoundOff.classList.toggle('active', this.sound.muted);
    }
  }

  _readInput(dt) {
    if (this.inMenu || this.completed || this._isModalOpen()) {
      return {
        throttle: 0,
        brake: 0,
        steerInput: 0,
        handbrake: true,
        centeringSteer: false,
        autoCenter: false,
      };
    }

    const fwd = this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.touchPedals.fwd;
    const rev = this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touchPedals.rev;
    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.touchSteer.left;
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.touchSteer.right;
    const handbrake = this.keys.has('Space') || this.touchPedals.brake;

    if (this.keys.has('KeyQ')) this.gameScene.orbitBy(2.7 * dt, 0);
    if (this.keys.has('KeyE')) this.gameScene.orbitBy(-2.7 * dt, 0);

    const steerInput = (left ? 1 : 0) - (right ? 1 : 0);
    if (steerInput !== 0 || this.wheelDragging) {
      this.centeringSteer = false;
    }
    if (this.centeringSteer && Math.abs(this.car.steerAngle) < 0.002) {
      this.car.steerAngle = 0;
      this.centeringSteer = false;
    }

    const autoCenter = !this.stickySteer && !this.wheelDragging && steerInput === 0;

    return {
      throttle: fwd ? 1 : 0,
      brake: rev ? 1 : 0,
      steerInput: this.wheelDragging ? 0 : steerInput,
      handbrake,
      centeringSteer: this.centeringSteer,
      autoCenter,
    };
  }

  _updateTelemetryHUD() {
    const cache = this._hudCache || (this._hudCache = {});
    const spec = getVehicleSpec(this.car.isTruck);
    const ratio = this.car.steerAngle / spec.maxSteer;
    const maxWheelDeg = this.car.isTruck ? this.WHEEL_TRUCK_DISPLAY_DEG : this.WHEEL_CAR_DISPLAY_DEG;
    const wheelDeg = -ratio * maxWheelDeg;
    const wheelDegFixed = wheelDeg.toFixed(1);

    if (cache.wheelDegFixed !== wheelDegFixed) {
      cache.wheelDegFixed = wheelDegFixed;
      const rotTransform = `rotate(${wheelDegFixed}deg)`;
      this.dom.wheelSvg.style.transform = rotTransform;
      if (this.dom.miniWheelSvg) {
        this.dom.miniWheelSvg.style.transform = rotTransform;
      }

      const arcSpanDeg = -ratio * 160;
      if (Math.abs(arcSpanDeg) < 1.5) {
        if (cache.arcEmpty !== true) {
          cache.arcEmpty = true;
          this.dom.steerArcPath.setAttribute('d', '');
          if (this.dom.miniSteerArc) this.dom.miniSteerArc.setAttribute('d', '');
        }
      } else {
        cache.arcEmpty = false;
        const makeArc = (cx, cy, r) => {
          const startRad = -Math.PI / 2;
          const endRad = startRad + (arcSpanDeg * Math.PI) / 180;
          const x1 = cx + r * Math.cos(startRad);
          const y1 = cy + r * Math.sin(startRad);
          const x2 = cx + r * Math.cos(endRad);
          const y2 = cy + r * Math.sin(endRad);
          const sweep = arcSpanDeg > 0 ? 1 : 0;
          const largeArc = Math.abs(arcSpanDeg) > 180 ? 1 : 0;
          return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 ${largeArc} ${sweep} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
        };
        this.dom.steerArcPath.setAttribute('d', makeArc(66, 66, 60));
        if (this.dom.miniSteerArc) {
          this.dom.miniSteerArc.setAttribute('d', makeArc(27, 27, 24));
        }
      }

      const wheelReadoutDeg = Math.round(Math.abs(wheelDeg));
      const angleTxt = `${wheelReadoutDeg}°`;
      if (cache.angleTxt !== angleTxt) {
        cache.angleTxt = angleTxt;
        this.dom.steerAngleVal.textContent = angleTxt;
      }
      const dirState = wheelReadoutDeg < 8 ? 'S' : this.car.steerAngle > 0 ? 'L' : 'R';
      if (cache.dirState !== dirState || (dirState !== 'S' && cache.arrowsDeg !== wheelReadoutDeg)) {
        cache.dirState = dirState;
        cache.arrowsDeg = wheelReadoutDeg;
        if (dirState === 'S') {
          this.dom.steerDirTag.textContent = 'STRAIGHT';
          this.dom.steerDirTag.className = 'steer-dir-tag';
          if (this.dom.arrowsAngleVal) this.dom.arrowsAngleVal.textContent = '0°';
        } else {
          const dirTxt = dirState === 'L' ? 'LEFT' : 'RIGHT';
          this.dom.steerDirTag.textContent = dirTxt;
          this.dom.steerDirTag.className = 'steer-dir-tag angled';
          if (this.dom.arrowsAngleVal) {
            this.dom.arrowsAngleVal.textContent = `${wheelReadoutDeg}° ${dirTxt[0]}`;
          }
        }
      }
    }

    const kmh = Math.round(Math.abs(this.car.speed) * 3.6);
    if (cache.kmh !== kmh) {
      cache.kmh = kmh;
      this.dom.speedVal.textContent = String(kmh);
    }

    const isStopped = Math.abs(this.car.speed) < 0.08;
    const isRev = this.car.isReversing;
    const gearState = this.completed || isStopped ? 'P' : isRev ? 'R' : 'D';
    if (cache.gearState !== gearState) {
      cache.gearState = gearState;
      this.dom.gearP.className = `gear-tag${gearState === 'P' ? ' active park' : ''}`;
      this.dom.gearR.className = `gear-tag${gearState === 'R' ? ' active rev' : ''}`;
      this.dom.gearD.className = `gear-tag${gearState === 'D' ? ' active' : ''}`;
    }
  }

  _updateOffscreenIndicator() {
    if (this.inMenu || this.completed || this.isFreeRoamSession) {
      this.dom.offscreen.classList.add('hidden');
      return;
    }
    const t = this.level.target;
    const proj = this.gameScene.projectToScreen(t.x, 1.0, t.z);
    const inView =
      proj.z < 1 &&
      Math.abs(proj.x) <= 0.92 &&
      Math.abs(proj.y) <= 0.88;

    if (inView) {
      this.dom.offscreen.classList.add('hidden');
      return;
    }

    let sx = proj.x;
    let sy = proj.y;
    if (proj.z > 1) {
      sx = -sx;
      sy = -sy;
    }
    const angle = Math.atan2(sy, sx);
    const maxR = Math.max(Math.abs(sx) / 0.88, Math.abs(sy) / 0.82, 1);
    const nx = sx / maxR;
    const ny = sy / maxR;

    const px = (nx * 0.5 + 0.5) * window.innerWidth;
    const py = (-ny * 0.5 + 0.5) * window.innerHeight;

    this.dom.offscreen.classList.remove('hidden');
    this.dom.offscreen.style.left = `${px}px`;
    this.dom.offscreen.style.top = `${py}px`;
    const deg = (-angle * 180) / Math.PI + 90;
    this.dom.offscreenArrow.style.transform = `rotate(${deg.toFixed(0)}deg)`;
  }

  _loop(now) {
    requestAnimationFrame((t) => this._loop(t));

    const rawDt = (now - this.lastFrame) / 1000;
    this.lastFrame = now;
    const dt = Number.isFinite(rawDt) ? Math.max(0, Math.min(0.05, rawDt)) : 0.016;
    if (dt === 0) return;

    try {
      this._stepFrame(dt);
    } catch (err) {
      console.error('ParkIt frame error:', err);
    }
  }

  _stepFrame(dt) {
    if (this._isModalOpen()) {
      return;
    }

    this.simTime += dt;

    if (this.inMenu) {
      const idleEval = { nearBay: false, insideCount: 0, allInside: false, angleOk: false, readyToPark: false };
      this.gameScene.update(dt, this.simTime, this.car, this.cones, idleEval, 0, !this.inMapExplorer, null);
      return;
    }

    const input = this._readInput(dt);

    if (!this.timerRunning && !this.completed && (input.throttle > 0 || input.brake > 0)) {
      this.timerRunning = true;
      this.dom.tipBanner.classList.add('faded');
      this._pushGhostFrame(0);
    }

    if (this.timerRunning && !this.completed && !this._isModalOpen()) {
      this.elapsed += dt;
      this.ghostSampleAccum += dt;
      if (this.ghostSampleAccum >= 0.08) {
        this.ghostSampleAccum = 0;
        this._pushGhostFrame(this.elapsed);
      }
    }

    if (this.bumpCooldown > 0) this.bumpCooldown -= dt;
    if (this.jackknifeWarnTimer > 0) this.jackknifeWarnTimer -= dt;
    if (this._airBrakeStopCd > 0) this._airBrakeStopCd -= dt;
    if (this._airBrakeGoCd > 0) this._airBrakeGoCd -= dt;

    const subSteps = 2;
    const subDt = dt / subSteps;
    let totalDist = 0;
    let bumped = false;
    let bumpKind = null;
    let maxBumpInt = 0;
    let lastHit = null;
    let hitJackknife = false;

    if (!this.completed) {
      for (let s = 0; s < subSteps; s++) {
        const res = stepVehiclePhysics(this.car, input, subDt, this.colliders, this.level.lot, this.cones);
        totalDist += res.distMoved;
        if (res.jackknifed) hitJackknife = true;
        if (res.bumped) {
          bumped = true;
          if (!bumpKind || bumpKind === 'cone') bumpKind = res.bumpKind;
          if (res.bumpIntensity > maxBumpInt) {
            maxBumpInt = res.bumpIntensity;
            lastHit = res.hitPoint;
          }
        }
      }
    }

    if (hitJackknife) {
      this.jackknifeWarnTimer = 0.8;
    }

    if (bumped && this.bumpCooldown <= 0) {
      this.bumps += 1;
      this.bumpCooldown = 0.45;
      this.sound.playBump(maxBumpInt);
      if (lastHit) this.gameScene.spawnBumpFX(lastHit.x, lastHit.z, maxBumpInt);
      if (!this.isFreeRoamSession) {
        this.penaltySec += BUMP_PENALTY_SEC;
        this._flashBumpCounter(BUMP_PENALTY_SEC);
      } else if (this.dom.bumpsBlock) {
        this.dom.bumpsBlock.classList.remove('bump-flash');
        void this.dom.bumpsBlock.offsetWidth;
        this.dom.bumpsBlock.classList.add('bump-flash');
        setTimeout(() => this.dom.bumpsBlock?.classList.remove('bump-flash'), 260);
      }
    }

    if (totalDist > 0.005 && Math.abs(this.car.steerAngle) > 0.24 && Math.abs(this.car.speed) > 1.8) {
      this.tireMarkAccum += totalDist;
      if (this.tireMarkAccum > 0.45) {
        this.tireMarkAccum = 0;
        this.gameScene.addTireMark(this.car.x, this.car.z, this.car.heading, Math.sign(this.car.steerAngle));
      }
    }

    let parkEval;
    let activeFreeRoamBay = null;
    if (this.isFreeRoamSession && this.level.freeRoamBays?.length) {
      let bestScore = -1;
      for (const bay of this.level.freeRoamBays) {
        const ev = evaluateParking(this.car, bay);
        const priority = (ev.readyToPark ? 10 : 0) + ev.insideCount * 2 + (ev.nearBay ? 1 : 0) + ev.score;
        if (priority > bestScore && (ev.nearBay || ev.insideCount > 0)) {
          bestScore = priority;
          parkEval = ev;
          activeFreeRoamBay = bay;
        }
      }
      if (!parkEval) {
        parkEval = {
          nearBay: false,
          insideCount: 0,
          totalCorners: this.car.isTruck ? 8 : 4,
          allInside: false,
          angleOk: false,
          readyToPark: false,
          alignedMoving: false,
          alignPct: 0,
          score: 0,
        };
      }
      this.freeRoamActiveBayId = activeFreeRoamBay?.id || null;
      if (!activeFreeRoamBay || activeFreeRoamBay.id !== this.freeRoamJustParkedBayId) {
        if (!activeFreeRoamBay || parkEval.insideCount === 0) {
          this.freeRoamJustParkedBayId = null;
        }
      }
    } else {
      parkEval = evaluateParking(this.car, this.level.target);
    }
    this.lastAlignPct = parkEval.alignPct;

    if (!this.completed) {
      if (parkEval.readyToPark) {
        if (this.isFreeRoamSession && activeFreeRoamBay) {
          if (this.freeRoamJustParkedBayId === activeFreeRoamBay.id) {
            this.dom.parkStatus.classList.remove('hidden');
            this.dom.parkStatus.classList.add('ready');
            this.dom.parkStatusText.textContent = `PARKED · ${activeFreeRoamBay.label.toUpperCase()} (${parkEval.alignPct}%)`;
            this.dom.parkProgressFill.style.width = '100%';
          } else {
            this.parkHoldTime += dt;
            const pct = Math.min(1, this.parkHoldTime / this.PARK_HOLD_REQUIRED);
            this.dom.parkStatus.classList.remove('hidden');
            this.dom.parkStatus.classList.add('ready');
            this.dom.parkStatusText.textContent = `PARKING IN ${activeFreeRoamBay.label.toUpperCase()} (${parkEval.alignPct}%)...`;
            this.dom.parkProgressFill.style.width = `${Math.round(pct * 100)}%`;

            if (this.parkHoldTime >= this.PARK_HOLD_REQUIRED) {
              this.parkHoldTime = 0;
              this.freeRoamJustParkedBayId = activeFreeRoamBay.id;
              this.freeRoamCompletedBays.add(activeFreeRoamBay.id);
              this.sound.playVictory();
              const doneCount = this.freeRoamCompletedBays.size;
              const totalCount = this.level.freeRoamBays.length;
              const unit = this.level.isPortFreeRoam ? 'port bays' : 'city spots';
              this._showToast(
                doneCount === totalCount
                  ? `All ${totalCount} ${unit} parked! (${parkEval.alignPct}%)`
                  : `Parked · ${activeFreeRoamBay.label} (${parkEval.alignPct}%)`
              );
            }
          }
        } else {
          this.parkHoldTime += dt;
          const pct = Math.min(1, this.parkHoldTime / this.PARK_HOLD_REQUIRED);
          this.dom.parkStatus.classList.remove('hidden');
          this.dom.parkStatus.classList.add('ready');
          this.dom.parkStatusText.textContent = `LOCKING PARK (${parkEval.alignPct}% ALIGNED)...`;
          this.dom.parkProgressFill.style.width = `${Math.round(pct * 100)}%`;

          if (this.parkHoldTime >= this.PARK_HOLD_REQUIRED) {
            this._showVictory(parkEval.alignPct);
          }
        }
      } else {
        this.parkHoldTime = Math.max(0, this.parkHoldTime - dt * 2.5);
        if (parkEval.nearBay && parkEval.insideCount >= 1) {
          this.dom.parkStatus.classList.remove('hidden');
          if (parkEval.alignedMoving) {
            this.dom.parkStatus.classList.add('ready');
            this.dom.parkStatusText.textContent = `PERFECT (${parkEval.alignPct}%) — STOP TO PARK!`;
            this.dom.parkProgressFill.style.width = '100%';
          } else {
            this.dom.parkStatus.classList.remove('ready');
            if (parkEval.wrongDirection) {
              this.dom.parkStatusText.textContent = 'BACK IN ONLY — FACE FRONT OUT OF BAY!';
            } else if (!parkEval.allInside) {
              this.dom.parkStatusText.textContent = this.car.isTruck
                ? `FIT TRUCK & TRAILER IN DOCK (${parkEval.insideCount}/${parkEval.totalCorners})`
                : `FIT ALL 4 CORNERS IN BAY (${parkEval.insideCount}/4)`;
            } else if (parkEval.trailerCrooked) {
              this.dom.parkStatusText.textContent = 'STRAIGHTEN CAB & TRAILER!';
            } else {
              this.dom.parkStatusText.textContent = `STRAIGHTEN VEHICLE (${Math.round(parkEval.angleErrDeg)}° OFF)`;
            }
            this.dom.parkProgressFill.style.width = `${Math.round(parkEval.score * 85)}%`;
          }
        } else if (this.jackknifeWarnTimer > 0) {
          this.dom.parkStatus.classList.remove('hidden');
          this.dom.parkStatus.classList.remove('ready');
          this.dom.parkStatusText.textContent = 'JACKKNIFE LIMIT — PULL FORWARD TO STRAIGHTEN!';
          this.dom.parkProgressFill.style.width = '100%';
        } else {
          this.dom.parkStatus.classList.add('hidden');
        }
      }
    }

    if (!this.completed) {
      const isDriving = input.throttle > 0 || input.brake > 0;
      const absSpd = Math.abs(this.car.speed);

      if (this.car.isTruck) {
        if (this._truckWasStopped && isDriving && !input.handbrake && absSpd > 0.14 && this._airBrakeGoCd <= 0) {
          this.sound.playAirBrake('go');
          this._truckWasStopped = false;
          this._airBrakeGoCd = 1.35;
        }
        if (absSpd > 0.72) {
          this._truckWasMoving = true;
          this._truckWasStopped = false;
        }
        if (this._truckWasMoving && absSpd < 0.22 && this._airBrakeStopCd <= 0) {
          this.sound.playAirBrake('stop');
          this._truckWasMoving = false;
          this._truckWasStopped = true;
          this._airBrakeStopCd = 1.15;
        } else if (absSpd < 0.08) {
          this._truckWasStopped = true;
        }
      }
    }
    this._updateMetricHUD();
    this._updateTelemetryHUD();

    const ghostPose =
      !this.isFreeRoamSession && this.ghostEnabled && this.activeGhost && this.timerRunning
        ? sampleGhostPose(this.activeGhost, this.elapsed)
        : null;

    const freeRoamState = this.isFreeRoamSession
      ? {
          activeBayId: this.freeRoamActiveBayId,
          completedBayIds: this.freeRoamCompletedBays,
        }
      : null;

    this.gameScene.update(
      dt,
      this.simTime,
      this.car,
      this.cones,
      parkEval,
      this.parkHoldTime / this.PARK_HOLD_REQUIRED,
      false,
      ghostPose,
      freeRoamState
    );
    this._updateOffscreenIndicator();
  }
}

function bootParkIt() {
  if (window.__parkIt) return;
  window.__parkIt = new ParkItGame();
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', bootParkIt);
} else {
  bootParkIt();
}
