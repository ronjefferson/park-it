// Main entry point for ParkIt: Daily Parking Challenges, Car Mode & Truck+Trailer Mode,
// Time-Attack with Bump Penalties, Alignment Grade, Ghost Replay, Leaderboard, and Share Card.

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
  getDailyNumber,
  getTimeUntilNextUTCDay,
  getDailyTheme,
  getDailyBiome,
  generateDailyLevel,
} from './daily.js';
import {
  bootstrapPlayerData,
  getRivalNamesForToday,
  getDailyLeaderboard,
  fetchDailyLeaderboard,
  getPlayerDailyResult,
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
  DEV_FREE_SKINS,
  loadEconomy,
  getEquippedSkins,
  calculateCoinReward,
  awardCoins,
  applyServerEconomy,
  purchaseOrEquipSkin,
} from './shop.js';
import { GameScene } from './scene.js';
import { ShopPreviewStage } from './shopPreview.js';
import { SoundEngine } from './audio.js';

const STORAGE_KEY = 'parkit_time_records_v2';
const STICKY_STORAGE_KEY = 'parkit_sticky_steer_v1';
const CONTROL_MODE_KEY = 'parkit_control_mode_v1';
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
    // Ignore storage quota errors
  }
}

function loadStickyPref() {
  try {
    const val = localStorage.getItem(STICKY_STORAGE_KEY);
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

function loadControlMode() {
  try {
    return localStorage.getItem(CONTROL_MODE_KEY) === 'arrows' ? 'arrows' : 'wheel';
  } catch {
    return 'wheel';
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

    // Apply player's equipped Car, Truck Cab, and Trailer cosmetics right away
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

    // Ghost replay state
    this.ghostEnabled = loadGhostPref();
    this.activeGhost = null;
    this.recordingFrames = [];
    this.ghostSampleAccum = 0;

    // Input state
    this.keys = new Set();
    this.canvasPointers = new Map();
    this.pinchLastDist = null;
    this.touchPedals = { fwd: false, rev: false, brake: false };

    // Interactive steering wheel state
    // Keep drag full-lock range at 210 deg so touch/mouse control feel stays responsive,
    // while capping visual wheel spin & degree readout at max ±360°!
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
    this.isFreeRoamSession = false;
    this.freeRoamCompletedBays = new Set();
    this.freeRoamActiveBayId = null;
    this.freeRoamJustParkedBayId = null;
    this._hudCache = {};

    // Cache DOM elements
    this.dom = {
      mainMenu: document.getElementById('main-menu'),
      gameHud: document.getElementById('game-hud'),
      menuHomeView: document.getElementById('menu-home-view'),
      menuModeView: document.getElementById('menu-mode-view'),
      menuModeTitle: document.getElementById('menu-mode-title'),
      pickCarChip: document.getElementById('pick-car-chip'),
      pickCarSub: document.getElementById('pick-car-sub'),
      pickTruckChip: document.getElementById('pick-truck-chip'),
      pickTruckSub: document.getElementById('pick-truck-sub'),
      menuDailyBadge: document.getElementById('menu-daily-badge'),
      menuDailyTheme: document.getElementById('menu-daily-theme'),
      menuCoinsPill: document.getElementById('menu-coins-pill'),
      menuStreakPill: document.getElementById('menu-streak-pill'),
      menuCountdown: document.getElementById('menu-countdown'),
      modeLabel: document.getElementById('hud-mode-label'),
      levelName: document.getElementById('hud-level-name'),
      difficulty: document.getElementById('hud-difficulty'),
      parWrap: document.getElementById('hud-par-wrap'),
      parTime: document.getElementById('hud-par-time'),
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
      btnCenterWheel: document.getElementById('btn-center-wheel'),
      cockpitCard: document.getElementById('cockpit-card'),
      arrowsCard: document.getElementById('arrows-card'),
      miniWheelHit: document.getElementById('mini-wheel-hit'),
      miniWheelSvg: document.getElementById('mini-wheel-svg'),
      miniSteerArc: document.getElementById('mini-steer-arc'),
      arrowsAngleVal: document.getElementById('arrows-angle-val'),
      btnArrowsCenter: document.getElementById('btn-arrows-center'),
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
      levelsGrid: document.getElementById('levels-grid'),
      leaderboardModal: document.getElementById('leaderboard-modal'),
      lbTabCar: document.getElementById('lb-tab-car'),
      lbTabTruck: document.getElementById('lb-tab-truck'),
      lbList: document.getElementById('lb-list'),
      shopModal: document.getElementById('shop-modal'),
      shopCoinsVal: document.getElementById('shop-coins-val'),
      shopTabCar: document.getElementById('shop-tab-car'),
      shopTabTruck: document.getElementById('shop-tab-truck'),
      shopTabTrailer: document.getElementById('shop-tab-trailer'),
      shopPreviewCanvas: document.getElementById('shop-preview-canvas'),
      shopPreviewName: document.getElementById('shop-preview-name'),
      shopPreviewBadge: document.getElementById('shop-preview-badge'),
      shopGrid: document.getElementById('shop-grid'),
      victoryModal: document.getElementById('victory-modal'),
      victoryStars: document.getElementById('victory-stars'),
      victoryTitle: document.getElementById('victory-title'),
      victorySub: document.getElementById('victory-subtitle'),
      victoryBadges: document.getElementById('victory-badges'),
      vCoinsEarned: document.getElementById('v-coins-earned'),
      vCoinsWallet: document.getElementById('v-coins-wallet'),
      vCoinsBreakdown: document.getElementById('v-coins-breakdown'),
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
      btnVictoryNext: document.getElementById('btn-victory-next'),
      toastMsg: document.getElementById('toast-msg'),
    };

    this._bindEvents();
    this._syncSettingsUI();
    this._updateMenuUI();

    // Load today's Daily Car lot as the live animated 3D menu backdrop!
    this._loadDailyLevel('car', true);
    this.showMainMenu();

    // Hydrate verified Reddit handle, wallet, skins, streak, and records from Devvit Redis backend
    this._hydrateFromBackend();

    // Update midnight UTC countdown every second
    setInterval(() => {
      if (this.inMenu) {
        this.dom.menuCountdown.textContent = getTimeUntilNextUTCDay();
      }
    }, 1000);

    this.lastFrame = performance.now();
    this.simTime = 0;
    requestAnimationFrame((t) => this._loop(t));
  }

  async _hydrateFromBackend() {
    const data = await bootstrapPlayerData();
    if (!data?.ok) return;

    if (data.economy) {
      applyServerEconomy(this.economy, data.economy);
      this.gameScene.applyPlayerSkins(getEquippedSkins(this.economy));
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
    this.inMenu = true;
    this.timerRunning = false;
    this._resetAllInputs();
    this._hideAllModals();
    this.sound.updateEngine(0, false);
    this._updateMenuUI();
    this._showMenuHome();
    this.dom.gameHud.classList.add('hidden');
    this.dom.mainMenu.classList.remove('hidden');
  }

  _showMenuHome() {
    this.dom.menuModeView.classList.add('hidden');
    this.dom.menuHomeView.classList.remove('hidden');
  }

  _showMenuModePicker(flow) {
    this.menuFlow = flow === 'practice' ? 'practice' : flow === 'freeroam' ? 'freeroam' : 'play';
    this._updateMenuPickerUI();
    this.dom.menuHomeView.classList.add('hidden');
    this.dom.menuModeView.classList.remove('hidden');
  }

  _updateMenuPickerUI() {
    if (this.menuFlow === 'play') {
      this.dom.menuModeTitle.textContent = 'Play — Choose Vehicle';
      this.dom.pickCarChip.textContent = 'DAILY CAR';
      this.dom.pickTruckChip.textContent = 'DAILY TRUCK';

      const dailyCarPreview = generateDailyLevel('car', this.todayKey);
      const dailyTruckPreview = generateDailyLevel('truck', this.todayKey);
      const carRes = getPlayerDailyResult('car', this.todayKey);
      const truckRes = getPlayerDailyResult('truck', this.todayKey);

      this.dom.pickCarSub.textContent = carRes
        ? `Best ${formatTime(carRes.totalTime)} · ${carRes.alignPct}%`
        : `Par ${dailyCarPreview.parTime}s`;
      this.dom.pickTruckSub.textContent = truckRes
        ? `Best ${formatTime(truckRes.totalTime)} · ${truckRes.alignPct}%`
        : `Par ${dailyTruckPreview.parTime}s`;
    } else if (this.menuFlow === 'freeroam') {
      this.dom.menuModeTitle.textContent = 'Free Roam — Downtown City';
      this.dom.pickCarChip.textContent = 'OPEN CITY';
      this.dom.pickTruckChip.textContent = 'OPEN CITY';
      this.dom.pickCarSub.textContent = '8 Street & Plaza Spots';
      this.dom.pickTruckSub.textContent = '4 Freight & Dock Bays';
    } else {
      this.dom.menuModeTitle.textContent = 'Practice — Choose Vehicle';
      this.dom.pickCarChip.textContent = '6 LOTS';
      this.dom.pickTruckChip.textContent = '4 DOCKS';

      const calc = (modeId) => {
        const lvs = MODES[modeId].levels;
        let earned = 0;
        for (const lv of lvs) {
          const rec = this.records[this._recordKey(modeId, lv.id)];
          if (rec) earned += rec.stars || 0;
        }
        return `${earned} / ${lvs.length * 3} Stars`;
      };
      this.dom.pickCarSub.textContent = calc('car');
      this.dom.pickTruckSub.textContent = calc('truck');
    }
  }

  startDaily(modeId) {
    this.inMenu = false;
    this.isFreeRoamSession = false;
    this.dom.mainMenu.classList.add('hidden');
    this.dom.gameHud.classList.remove('hidden');
    this._loadDailyLevel(modeId, false);
  }

  startMode(modeId, levelIdx = 0) {
    this.inMenu = false;
    this.isDailySession = false;
    this.isFreeRoamSession = false;
    this.dom.mainMenu.classList.add('hidden');
    this.dom.gameHud.classList.remove('hidden');
    this.loadLevel(levelIdx, modeId, false);
  }

  startFreeRoam(modeId = 'car') {
    this.inMenu = false;
    this.isDailySession = false;
    this.isFreeRoamSession = true;
    this.modeId = modeId === 'truck' ? 'truck' : 'car';
    this.dom.mainMenu.classList.add('hidden');
    this.dom.gameHud.classList.remove('hidden');
    const frLevel = createFreeRoamLevel(this.modeId);
    this._applyLoadedLevel(frLevel, false);
  }

  _updateMenuUI() {
    this.todayKey = getTodayUTCKey();
    const dayNum = getDailyNumber(this.todayKey);
    const theme = getDailyTheme(this.todayKey);
    const biome = getDailyBiome(this.todayKey, 'car');
    const streak = getStreakState(this.todayKey);

    this.dom.menuDailyBadge.textContent = `DAILY #${dayNum}`;
    this.dom.menuDailyTheme.textContent = `${biome.name} · ${theme.name}`;
    if (this.dom.menuCoinsPill) this.dom.menuCoinsPill.textContent = `${this.economy.coins} COINS`;
    this.dom.menuStreakPill.textContent = `${streak.count}d Streak`;
    this.dom.menuCountdown.textContent = getTimeUntilNextUTCDay();
    this._updateMenuPickerUI();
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
    this.modeId = MODES[modeId] ? modeId : 'car';
    const levels = this._getCurrentMode().levels;
    this.levelIndex = ((index % levels.length) + levels.length) % levels.length;
    this._applyLoadedLevel(levels[this.levelIndex], keepMenu);
  }

  _restartCurrent() {
    if (this.isFreeRoamSession) {
      this.startFreeRoam(this.modeId);
    } else if (this.isDailySession) {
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
    this.freeRoamJustParkedBayId = null;
    this._hudCache = {};

    // Load saved personal-best ghost replay for this stage/daily (skipped in Free Roam)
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
        this.dom.parWrap.innerHTML = `<strong>${totalSpots} City Spots</strong>`;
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
      this.dom.levelName.textContent = `${lv.id}. ${lv.name}`;
    }
    this.dom.difficulty.textContent = lv.difficulty;
    this.dom.difficulty.className = `level-pill ${lv.difficulty.toLowerCase()}`;
    if (this.dom.parWrap) {
      this.dom.parWrap.innerHTML = `Par <strong id="hud-par-time">${lv.parTime}s</strong>`;
      this.dom.parTime = document.getElementById('hud-par-time');
    } else {
      this.dom.parTime.textContent = `${lv.parTime}s`;
    }
    if (this.dom.targetLabel) this.dom.targetLabel.textContent = 'TARGET';
    this.dom.targetTimeVal.textContent = `${lv.parTime.toFixed(1)}s`;

    const dailyRes = this.isDailySession ? getPlayerDailyResult(this.modeId, this.todayKey) : null;
    const rec = dailyRes ? { bestTime: dailyRes.totalTime } : this.records[this._recordKey(this.modeId, lv.id)];
    if (rec) {
      this.dom.bestDot.style.display = 'inline';
      this.dom.bestLabel.textContent = `Best ${formatTime(rec.bestTime)}`;
    } else {
      this.dom.bestDot.style.display = 'none';
      this.dom.bestLabel.textContent = '';
    }
  }

  _updateMetricHUD() {
    const cache = this._hudCache || (this._hudCache = {});
    // Live clock displays raw driving time; bump penalties are shown separately and added at finish!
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
      !this.dom.victoryModal.classList.contains('hidden')
    );
  }

  _hideAllModals() {
    this.dom.settingsModal.classList.add('hidden');
    this.dom.levelsModal.classList.add('hidden');
    this.dom.leaderboardModal.classList.add('hidden');
    this.dom.shopModal.classList.add('hidden');
    this.dom.victoryModal.classList.add('hidden');
    if (this.shopPreview) this.shopPreview.stop();
  }

  _openSettingsModal() {
    this._hideAllModals();
    this._syncSettingsUI();
    if (this.dom.settingsFooter) {
      this.dom.settingsFooter.classList.toggle('hidden', this.inMenu);
    }
    this.dom.settingsModal.classList.remove('hidden');
  }

  _previewShopItem(category, item) {
    if (!this.shopPreview && this.dom.shopPreviewCanvas) {
      this.shopPreview = new ShopPreviewStage(this.dom.shopPreviewCanvas);
    }
    this.shopPreviewItemId = item.id;
    const isEquipped = this.economy.equipped[category] === item.id;
    if (this.dom.shopPreviewName) this.dom.shopPreviewName.textContent = item.name;
    if (this.dom.shopPreviewBadge) {
      this.dom.shopPreviewBadge.textContent = isEquipped ? 'EQUIPPED' : '3D PREVIEW';
      this.dom.shopPreviewBadge.classList.toggle('preview-only', !isEquipped);
    }
    if (this.dom.shopGrid) {
      this.dom.shopGrid.querySelectorAll('.shop-item').forEach((el) => {
        el.classList.toggle('previewing', el.dataset.itemId === item.id);
      });
    }
    if (this.shopPreview) {
      this.shopPreview.showItem(category, item);
      this.shopPreview.start();
    }
  }

  _syncShopCardsState() {
    if (!this.dom.shopGrid) return;
    const cat = this.shopTab;
    const items = SHOP_CATALOG[cat] || [];
    const owned = this.economy.owned[cat] || [];
    const equippedId = this.economy.equipped[cat];
    this.dom.shopCoinsVal.textContent = `${this.economy.coins} COINS`;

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
        } else if (isOwned || DEV_FREE_SKINS) {
          btn.className = 'shop-action-btn equip';
          btn.textContent = isOwned ? 'Equip' : 'Equip';
          btn.disabled = false;
        } else {
          btn.className = `shop-action-btn ${canAfford ? 'buy' : 'buy locked'}`;
          btn.textContent = `${item.price}`;
          btn.disabled = false;
        }
      }
    });

    if (this.dom.shopPreviewBadge && this.shopPreviewItemId) {
      const isEq = equippedId === this.shopPreviewItemId;
      this.dom.shopPreviewBadge.textContent = isEq ? 'EQUIPPED' : '3D PREVIEW';
      this.dom.shopPreviewBadge.classList.toggle('preview-only', !isEq);
    }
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
    this.dom.shopCoinsVal.textContent = `${this.economy.coins} COINS`;

    const items = SHOP_CATALOG[this.shopTab];
    const owned = this.economy.owned[this.shopTab];
    const equippedId = this.economy.equipped[this.shopTab];
    const initialPreviewItem =
      items.find((it) => it.id === focusItemId) ||
      items.find((it) => it.id === equippedId) ||
      items[0];

    if (!this.shopPreview && this.dom.shopPreviewCanvas) {
      this.shopPreview = new ShopPreviewStage(this.dom.shopPreviewCanvas);
    }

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
      let btnText = '';
      if (isEquipped) {
        btnClass += 'is-equipped';
        btnText = 'Equipped';
      } else if (isOwned || DEV_FREE_SKINS) {
        btnClass += 'equip';
        btnText = 'Equip';
      } else {
        btnClass += canAfford ? 'buy' : 'buy locked';
        btnText = `${item.price}`;
      }

      card.innerHTML = `
        <div class="shop-icon-box">
          <span class="shop-icon-badge${isEquipped ? '' : ' hidden'}">ON</span>
          <img class="shop-thumb-img" alt="${item.name}" draggable="false" />
        </div>
        <div class="shop-item-name">${item.name}</div>
        <button class="${btnClass}" type="button" ${isEquipped ? 'disabled' : ''}>${btnText}</button>
      `;

      const thumbImg = card.querySelector('.shop-thumb-img');
      if (this.shopPreview && thumbImg) {
        const catForThumb = this.shopTab;
        this.shopPreview.requestThumbnail(catForThumb, item, (url) => {
          if (thumbImg.isConnected || card.parentNode) {
            thumbImg.src = url;
            thumbImg.classList.add('loaded');
          }
        });
      }

      // Clicking or hovering an icon tile previews that cached 3D model live on the turntable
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
        const res = purchaseOrEquipSkin(this.economy, cat, item.id);
        if (!res.ok) {
          this._showToast(`Need ${res.needed} more coins`);
          return;
        }
        this.gameScene.applyPlayerSkins(getEquippedSkins(this.economy));
        this.sound.playTurnTick(res.action === 'purchased' ? 6 : 3);
        this._updateMenuUI();
        this._previewShopItem(cat, item);
        this._syncShopCardsState();
        this._showToast(
          res.action === 'purchased'
            ? `Unlocked ${res.skin.name}`
            : `Equipped ${res.skin.name}`
        );

        // Persist equip/purchase to Devvit Redis backend in background
        syncShopEquip({ category: cat, skinId: item.id }).then((srv) => {
          if (srv?.synced && srv.economy) {
            applyServerEconomy(this.economy, srv.economy);
            this._updateMenuUI();
            this._syncShopCardsState();
          }
        });
      });

      frag.appendChild(card);
    }
    this.dom.shopGrid.appendChild(frag);

    this.dom.shopModal.classList.remove('hidden');
    if (initialPreviewItem) {
      // Wait 1 frame so the unhidden preview box has real layout dimensions before sizing WebGL
      requestAnimationFrame(() => this._previewShopItem(this.shopTab, initialPreviewItem));
    }
  }

  _renderLeaderboardRows(board) {
    this.dom.lbList.innerHTML = '';
    board.forEach((entry, i) => {
      const row = document.createElement('div');
      row.className = `lb-row${entry.isPlayer ? ' is-me' : ''}`;
      row.innerHTML = `
        <div class="lb-left">
          <span class="lb-rank">#${i + 1}</span>
          <span class="lb-user">${entry.username}</span>
        </div>
        <div class="lb-right">
          <span class="lb-meta">${entry.alignPct}% · ${entry.bumps}B</span>
          <span class="lb-time">${formatTime(entry.totalTime)}</span>
        </div>
      `;
      this.dom.lbList.appendChild(row);
    });
  }

  _openLeaderboardModal(modeId = this.lbTabMode) {
    this._hideAllModals();
    this.lbTabMode = modeId === 'truck' ? 'truck' : 'car';
    this.dom.lbTabCar.classList.toggle('active', this.lbTabMode === 'car');
    this.dom.lbTabTruck.classList.toggle('active', this.lbTabMode === 'truck');

    const requestedMode = this.lbTabMode;
    const dailyLv = generateDailyLevel(requestedMode, this.todayKey);
    const localBoard = getDailyLeaderboard(requestedMode, dailyLv.parTime, this.todayKey);
    this._renderLeaderboardRows(localBoard);
    this.dom.leaderboardModal.classList.remove('hidden');

    // Hydrate live Redis leaderboard rows from backend
    fetchDailyLeaderboard(requestedMode, dailyLv.parTime, this.todayKey).then((res) => {
      if (
        res?.synced &&
        this.lbTabMode === requestedMode &&
        !this.dom.leaderboardModal.classList.contains('hidden')
      ) {
        this._renderLeaderboardRows(res.entries);
      }
    });
  }

  _openLevelsModal() {
    if (this.isDailySession) {
      this._openLeaderboardModal(this.modeId);
      return;
    }
    this._hideAllModals();

    if (this.isFreeRoamSession) {
      this.dom.levelsModalTitle.textContent = 'Free Roam — Downtown City';
      this.dom.levelsGrid.innerHTML = '';

      const frChoices = [
        {
          id: 'car',
          title: 'Car Free Roam',
          meta: '8 Parallel, Angled & Plaza Spots',
          note: this.modeId === 'car' ? 'Current Vehicle' : 'Switch to Car',
          active: this.modeId === 'car',
        },
        {
          id: 'truck',
          title: 'Truck & Trailer Free Roam',
          meta: '4 Wide Freight & Dock Bays',
          note: this.modeId === 'truck' ? 'Current Vehicle' : 'Switch to Truck',
          active: this.modeId === 'truck',
        },
      ];
      for (const ch of frChoices) {
        const tile = document.createElement('button');
        tile.className = `level-tile${ch.active ? ' current' : ''}`;
        tile.innerHTML = `
          <div class="tile-top">
            <span class="tile-title">${ch.title}</span>
          </div>
          <div class="tile-meta"><span>${ch.meta}</span></div>
          <div class="tile-best">${ch.note}</div>
        `;
        tile.addEventListener('click', () => this.startFreeRoam(ch.id));
        this.dom.levelsGrid.appendChild(tile);
      }

      const pracTile = document.createElement('button');
      pracTile.className = 'level-tile';
      pracTile.innerHTML = `
        <div class="tile-top"><span class="tile-title">Switch to Practice Lots</span></div>
        <div class="tile-meta"><span>Timed Parking Challenges</span></div>
        <div class="tile-best unplayed">Go to Practice</div>
      `;
      pracTile.addEventListener('click', () => this.startMode(this.modeId, 0));
      this.dom.levelsGrid.appendChild(pracTile);

      this.dom.levelsModal.classList.remove('hidden');
      return;
    }

    const mode = this._getCurrentMode();
    this.dom.levelsModalTitle.textContent =
      this.modeId === 'truck' ? 'Select Freight Yard' : 'Select Parking Lot';
    this.dom.levelsGrid.innerHTML = '';

    // Quick shortcut tile at top of Practice selector to jump straight into Free Roam!
    const frTile = document.createElement('button');
    frTile.className = 'level-tile';
    frTile.innerHTML = `
      <div class="tile-top">
        <span class="tile-title">Free Roam · Downtown City</span>
      </div>
      <div class="tile-meta">
        <span>Open</span>
        <span>${this.modeId === 'truck' ? '4 Rig Bays' : '8 City Spots'}</span>
      </div>
      <div class="tile-best">Open Practice Playground</div>
    `;
    frTile.addEventListener('click', () => this.startFreeRoam(this.modeId));
    this.dom.levelsGrid.appendChild(frTile);

    mode.levels.forEach((lv, idx) => {
      const rec = this.records[this._recordKey(this.modeId, lv.id)];
      const stars = rec ? rec.stars : 0;
      const starHtml = renderStarsSvg(stars, 15);

      const tile = document.createElement('button');
      tile.className = `level-tile${idx === this.levelIndex ? ' current' : ''}`;
      tile.innerHTML = `
        <div class="tile-top">
          <span class="tile-title">${lv.id}. ${lv.name}</span>
          <span class="tile-stars">${starHtml}</span>
        </div>
        <div class="tile-meta">
          <span>${lv.difficulty}</span>
          <span>Par ${lv.parTime}s</span>
        </div>
        ${
          rec
            ? `<div class="tile-best">Best ${formatTime(rec.bestTime)}</div>`
            : `<div class="tile-best unplayed">Unplayed</div>`
        }
      `;
      tile.addEventListener('click', () => this.loadLevel(idx));
      this.dom.levelsGrid.appendChild(tile);
    });
    this.dom.levelsModal.classList.remove('hidden');
  }

  async _showVictory(alignPct) {
    this.completed = true;
    this.timerRunning = false;
    this.sound.playVictory();
    this.sound.updateEngine(0, false);

    // Append final parked keyframe to ghost recording
    this._pushGhostFrame(this.elapsed);

    const lv = this.level;
    const mode = this._getCurrentMode();
    const rawTime = Number(this.elapsed.toFixed(2));
    // Bump penalty (+5s per bump) is officially applied here at level completion!
    const totalTime = Number((rawTime + this.penaltySec).toFixed(2));
    const stars = computeStars(lv, totalTime, this.bumps);
    const isBullseye = alignPct >= 92;

    // Award combined coins locally first; backend response reconciles authoritative wallet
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
      isNewBestTime = !prev || totalTime < prev.bestTime;
      this.records[key] = {
        bestTime: prev ? Math.min(prev.bestTime, totalTime) : totalTime,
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
        if (srv.record) {
          this.records[key] = srv.record;
          saveRecords(this.records);
        }
      }
    }

    if (this.dom.vCoinsEarned) {
      this.dom.vCoinsEarned.textContent = `+${reward.total} COINS`;
      this.dom.vCoinsWallet.textContent = `Wallet: ${newWallet}`;
      const parts = [`Base +${reward.base}`, `Speed +${reward.speedBonus}`];
      if (reward.cleanBonus > 0) parts.push(`Clean +${reward.cleanBonus}`);
      if (reward.alignBonus > 0) parts.push(`Align +${reward.alignBonus}`);
      this.dom.vCoinsBreakdown.textContent = parts.join(' · ');
    }

    this._updateLevelHUD();
    this._updateMenuUI();

    this.dom.victoryStars.innerHTML = renderStarsSvg(stars, 34);
    this.dom.victoryTitle.textContent =
      stars === 3 ? 'Flawless Park' : stars === 2 ? 'Clean Park' : 'Parked';
    this.dom.victorySub.textContent = this.isDailySession
      ? `${lv.name} · ${lv.theme?.name || 'Daily'}`
      : `${lv.id}. ${lv.name}`;

    const badges = [];
    if (totalTime <= lv.parTime) badges.push('<span class="vbadge gold">Par Beaten</span>');
    if (isBullseye) badges.push('<span class="vbadge gold">Bullseye</span>');
    if (this.bumps === 0) badges.push('<span class="vbadge">Zero Bumps</span>');
    if (isNewBestTime) badges.push('<span class="vbadge">New Best</span>');
    this.dom.victoryBadges.innerHTML = badges.join('');

    this.dom.vTime.textContent = formatTime(totalTime);
    this.dom.vTimePar.textContent =
      this.penaltySec > 0 ? `${formatTime(rawTime)} + ${this.penaltySec}s pen` : `Par ${lv.parTime}s`;
    this.dom.vAlign.textContent = `${alignPct}%`;
    this.dom.vAlignNote.textContent = isBullseye ? 'Bullseye' : alignPct >= 82 ? 'Clean fit' : 'Tight fit';
    this.dom.vBumps.textContent = String(this.bumps);
    this.dom.vBumpsNote.textContent =
      this.bumps === 0 ? 'Clean' : `+${this.penaltySec}s added`;

    // Render compact Daily Leaderboard preview on Daily runs
    if (this.isDailySession && board) {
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
            <span class="lb-time">${formatTime(entry.totalTime)}</span>
          </div>
        `;
        this.dom.victoryLbRows.appendChild(r);
      });
      this.dom.btnVictoryNext.textContent =
        this.modeId === 'car' ? 'Daily Truck' : 'Daily Car';
    } else {
      this.dom.victoryLb.classList.add('hidden');
      const hasNext = this.levelIndex < mode.levels.length - 1;
      const unit = this.modeId === 'truck' ? 'Dock' : 'Lot';
      this.dom.btnVictoryNext.textContent = hasNext ? `Next ${unit}` : `Replay ${unit} 1`;
    }

    this.lastShareText = buildShareScorecard({
      modeId: this.modeId,
      levelName: lv.name,
      isDaily: this.isDailySession,
      dateKey: this.todayKey,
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
    // Main Menu flow (Play / Free Roam / Practice -> Car or Truck picker -> immediate launch)
    document.getElementById('menu-play-btn').addEventListener('click', () => {
      this.sound.unlock();
      this._showMenuModePicker('play');
    });
    document.getElementById('menu-freeroam-btn').addEventListener('click', () => {
      this.sound.unlock();
      this._showMenuModePicker('freeroam');
    });
    document.getElementById('menu-practice-btn').addEventListener('click', () => {
      this.sound.unlock();
      this._showMenuModePicker('practice');
    });
    document.getElementById('menu-mode-back').addEventListener('click', () => {
      this._showMenuHome();
    });
    document.getElementById('menu-pick-car').addEventListener('click', () => {
      this.sound.unlock();
      if (this.menuFlow === 'play') this.startDaily('car');
      else if (this.menuFlow === 'freeroam') this.startFreeRoam('car');
      else this.startMode('car', 0);
    });
    document.getElementById('menu-pick-truck').addEventListener('click', () => {
      this.sound.unlock();
      if (this.menuFlow === 'play') this.startDaily('truck');
      else if (this.menuFlow === 'freeroam') this.startFreeRoam('truck');
      else this.startMode('truck', 0);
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

    // Settings popup modal controls (with Main Menu button at bottom when in-game)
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

    // Garage Shop modal controls
    document.getElementById('close-shop-btn').addEventListener('click', () => this._hideAllModals());
    this.dom.shopTabCar.addEventListener('click', () => this._openShopModal('car'));
    this.dom.shopTabTruck.addEventListener('click', () => this._openShopModal('truck'));
    this.dom.shopTabTrailer.addEventListener('click', () => this._openShopModal('trailer'));

    // Leaderboard modal controls
    document.getElementById('close-lb-btn').addEventListener('click', () => this._hideAllModals());
    this.dom.lbTabCar.addEventListener('click', () => this._openLeaderboardModal('car'));
    this.dom.lbTabTruck.addEventListener('click', () => this._openLeaderboardModal('truck'));
    document.getElementById('lb-play-btn').addEventListener('click', () => {
      this.sound.unlock();
      this.startDaily(this.lbTabMode);
    });

    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }
      this.sound.unlock();

      if (code === 'Escape') {
        if (this._isModalOpen()) this._hideAllModals();
        else if (this.inMenu && !this.dom.menuModeView.classList.contains('hidden')) this._showMenuHome();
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
      if (code === 'KeyX' && !e.repeat && !this._isModalOpen() && !this.completed) {
        this.centeringSteer = true;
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

    // Multi-touch Drive / Reverse / Brake Pedals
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
          // Ignore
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

    // Interactive On-Screen Steering Wheel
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
        // Ignore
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

      if (!this.wheelMoved) {
        const now = performance.now();
        if (now - this.wheelLastTapTime < 300) {
          this.centeringSteer = true;
          this.wheelLastTapTime = 0;
          return;
        }
        this.wheelLastTapTime = now;
      }

      if (Math.abs(this.wheelDragDeg) < 7) {
        this.wheelDragDeg = 0;
        this.car.steerAngle = 0;
      }
    };
    wheelHit.addEventListener('pointerup', endWheelDrag);
    wheelHit.addEventListener('pointercancel', endWheelDrag);
    wheelHit.addEventListener('contextmenu', (e) => e.preventDefault());

    const centerNow = (e) => {
      e.stopPropagation();
      if (this.inMenu || this.completed || this._isModalOpen()) return;
      this.sound.unlock();
      this.centeringSteer = true;
    };
    this.dom.btnCenterWheel.addEventListener('click', centerNow);
    this.dom.btnArrowsCenter.addEventListener('click', centerNow);
    this.dom.miniWheelHit.addEventListener('click', centerNow);

    // Multi-touch Left / Right Steering Arrows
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
          // Ignore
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

    // Mouse / Touch 1-finger orbit + 2-finger pinch-to-zoom on 3D canvas
    const canvas = this.gameScene.renderer.domElement;
    canvas.addEventListener('pointerdown', (e) => {
      if (this.inMenu) return;
      if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 2) return;
      this.sound.unlock();
      this.canvasPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.canvasPointers.size === 2) {
        const pts = [...this.canvasPointers.values()];
        this.pinchLastDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      } else {
        this.pinchLastDist = null;
      }
      this.container.classList.add('dragging');
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore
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
        this.gameScene.orbitBy(-dx * 0.0115, -dy * 0.0088);
      } else if (this.canvasPointers.size === 2) {
        const pts = [...this.canvasPointers.values()];
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (this.pinchLastDist !== null) {
          this.gameScene.zoomBy((this.pinchLastDist - dist) * 0.085);
        }
        this.pinchLastDist = dist;
      }
    });

    const endCanvasPointer = (e) => {
      this.canvasPointers.delete(e.pointerId);
      if (this.canvasPointers.size < 2) this.pinchLastDist = null;
      if (this.canvasPointers.size === 0) this.container.classList.remove('dragging');
    };
    canvas.addEventListener('pointerup', endCanvasPointer);
    canvas.addEventListener('pointercancel', endCanvasPointer);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.inMenu) return;
        e.preventDefault();
        this.gameScene.zoomBy(Math.sign(e.deltaY) * 2.4);
      },
      { passive: false }
    );

    // HUD & Modal Buttons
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

    document.getElementById('btn-victory-shop').addEventListener('click', () => {
      this._openShopModal(this.modeId === 'truck' ? 'truck' : 'car');
    });

    [
      this.dom.settingsModal,
      this.dom.levelsModal,
      this.dom.leaderboardModal,
      this.dom.shopModal,
    ].forEach((m) => {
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
      // Ignore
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
      // Ignore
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
      // Ignore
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
    // Cap steering wheel visual spin & degree readout at ±360°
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
          this.dom.btnCenterWheel.classList.add('is-centered');
          if (this.dom.arrowsAngleVal) this.dom.arrowsAngleVal.textContent = '0°';
        } else {
          const dirTxt = dirState === 'L' ? 'LEFT' : 'RIGHT';
          this.dom.steerDirTag.textContent = dirTxt;
          this.dom.steerDirTag.className = 'steer-dir-tag angled';
          this.dom.btnCenterWheel.classList.remove('is-centered');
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
    // Pause background 3D scene rendering, physics, and HUD DOM writes while any modal is open
    // so the GPU never fights dual WebGL renderers or stutters during UI interaction!
    if (this._isModalOpen()) {
      return;
    }

    this.simTime += dt;

    if (this.inMenu) {
      const idleEval = { nearBay: false, insideCount: 0, allInside: false, angleOk: false, readyToPark: false };
      this.gameScene.update(dt, this.simTime, this.car, this.cones, idleEval, 0, true, null);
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

    // Track flat +5s bump penalty in timed modes (in Free Roam, just count bumps with FX!)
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

    // Evaluate parking bay alignment (single target in timed modes, ANY open city spot in Free Roam!)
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
              this._showToast(
                doneCount === totalCount
                  ? `All ${totalCount} city spots parked! (${parkEval.alignPct}%)`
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
      this.sound.updateEngine(this.car.speed, input.throttle > 0 || input.brake > 0);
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
