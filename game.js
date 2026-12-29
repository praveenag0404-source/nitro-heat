const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const speedDisplay = document.getElementById("speedDisplay");
const levelDisplay = document.getElementById("levelDisplay");
const scoreDisplay = document.getElementById("scoreDisplay");
const timeDisplay = document.getElementById("timeDisplay");
const nitroFill = document.getElementById("nitroFill");
const nitroPercent = document.getElementById("nitroPercent");
const heatFill = document.getElementById("heatFill");
const heatBar = document.getElementById("heatBar");
const heatPercent = document.getElementById("heatPercent");
const progressFill = document.getElementById("progressFill");
const progressPercent = document.getElementById("progressPercent");
const objEnergy = document.getElementById("objEnergy");
const objCheckpoint = document.getElementById("objCheckpoint");
const overheatBanner = document.getElementById("overheatBanner");
const startOverlay = document.getElementById("startOverlay");
const startBtn = document.getElementById("startBtn");
const pauseBtn = document.getElementById("pauseBtn");
const restartBtn = document.getElementById("restartBtn");
const levelNavButtons = document.querySelectorAll("#levelNav button[data-level]");

// Logical canvas dimensions
const WIDTH = canvas.width;
const HEIGHT = canvas.height;

// Track geometry
const ROAD_LEFT = 84;
const ROAD_RIGHT = WIDTH - 84;
const ROAD_WIDTH = ROAD_RIGHT - ROAD_LEFT;
const LANE_COUNT = 3;
const LANE_WIDTH = ROAD_WIDTH / LANE_COUNT;

// Game state
const state = {
  running: false,
  speed: 0,
  baseMaxSpeed: 420,
  nitroMaxSpeed: 680,
  overheatMaxSpeed: 230,
  distance: 0,
  level: 1,
  unlockedLevel: 1,
  bestScore: 0,
  levelDistance: 600,
  nextCheckpointPct: 25,
  energyCollected: 0,
  energyTarget: 5,
  score: 0,
  cleanTimer: 0,
  collisions: 0,
  maxCollisions: 5,
  timeLeft: 60,
  roadOffset: 0,
  roadCondition: "DRY",
  conditionTimer: 18,
  gantryY: 160,
  nitro: 100,
  heat: 0,
  overheated: false,
  inCoolingZone: false,
  usingNitro: false,
  lastTime: 0,
};

// Shared AABB collision helper with optional forgiveness padding
function rectsOverlap(a, b, padA = 0, padB = 0) {
  return (
    a.x + a.width - padA > b.x + padB &&
    a.x + padA < b.x + b.width - padB &&
    a.y + a.height - padA > b.y + padB &&
    a.y + padA < b.y + b.height - padB
  );
}

// Spawn cooling zone, static/moving obstacles, traffic & collectible nitro cells
const coolingZones = [];
const obstacles = [];
const trafficCars = [];
const nitroItems = [];
const popups = [];

const TRAFFIC_COLORS = ["#2979ff", "#00b0ff", "#7c4dff", "#e91e63", "#00e676", "#cfd8dc"];

function spawnTrafficCar(yPos) {
  const lane = Math.floor(Math.random() * LANE_COUNT);
  const width = 42;
  const height = 74;
  trafficCars.push({
    lane,
    x: ROAD_LEFT + lane * LANE_WIDTH + (LANE_WIDTH - width) / 2,
    y: yPos,
    targetX: ROAD_LEFT + lane * LANE_WIDTH + (LANE_WIDTH - width) / 2,
    laneTimer: 1.5 + Math.random() * 2.5,
    width,
    height,
    speed: 135 + Math.random() * 140 + (state.level - 1) * 18,
    color: TRAFFIC_COLORS[Math.floor(Math.random() * TRAFFIC_COLORS.length)],
    hit: false,
  });
}

function spawnCoolingZone(yPos) {
  const lane = Math.floor(Math.random() * LANE_COUNT);
  const padWidth = LANE_WIDTH - 20;
  coolingZones.push({
    lane,
    x: ROAD_LEFT + lane * LANE_WIDTH + 10,
    y: yPos,
    width: padWidth,
    height: 135,
  });
}

function spawnObstacle(yPos, avoidLane = -1) {
  let lane = Math.floor(Math.random() * LANE_COUNT);
  if (lane === avoidLane) {
    lane = (lane + 1 + Math.floor(Math.random() * (LANE_COUNT - 1))) % LANE_COUNT;
  }
  const roll = Math.random();
  const type = roll < 0.28 ? "mover" : (roll < 0.55 ? "roadblock" : (roll < 0.8 ? "barrier" : "cone"));
  const width = type === "roadblock" ? LANE_WIDTH - 14 : (type === "cone" ? 30 : LANE_WIDTH - 30);
  const height = type === "roadblock" ? 32 : (type === "cone" ? 30 : 26);
  obstacles.push({
    lane,
    type,
    x: ROAD_LEFT + lane * LANE_WIDTH + (LANE_WIDTH - width) / 2,
    y: yPos,
    vx: type === "mover" ? (Math.random() > 0.5 ? 85 : -85) : 0,
    width,
    height,
    hit: false,
  });
}

function spawnNitroItem(yPos, avoidLane = -1) {
  let lane = Math.floor(Math.random() * LANE_COUNT);
  if (lane === avoidLane) {
    lane = (lane + 1) % LANE_COUNT;
  }
  const size = 26;
  nitroItems.push({
    lane,
    x: ROAD_LEFT + lane * LANE_WIDTH + (LANE_WIDTH - size) / 2,
    y: yPos,
    size,
    collected: false,
    pulse: Math.random() * Math.PI * 2,
  });
}

function addPopup(text, x, y, color) {
  popups.push({ text, x, y, color, life: 0.75, maxLife: 0.75 });
}

function initCoolingZones() {
  coolingZones.length = 0;
  obstacles.length = 0;
  trafficCars.length = 0;
  nitroItems.length = 0;
  popups.length = 0;
  spawnCoolingZone(-260);
  spawnCoolingZone(-920);
  // Two-step rhythm: obstacles, traffic, and nitro cells between boost and cool sections
  spawnObstacle(-480, coolingZones[0].lane);
  spawnObstacle(-700, coolingZones[1].lane);
  spawnTrafficCar(-180);
  spawnTrafficCar(-520);
  spawnTrafficCar(-860);
  spawnNitroItem(-360, obstacles[0].lane);
  spawnNitroItem(-810, obstacles[1].lane);
}

// Decorative scenery items on left & right verges
const scenery = [];
const asphaltSpecks = [];

function initScenery() {
  scenery.length = 0;
  const types = ["pine", "tree", "bush", "lamp", "chevron"];
  let y = -120;
  let index = 0;

  while (y < HEIGHT + 160) {
    // Left side item
    const leftType = index % 5 === 0 ? "lamp" : types[Math.floor(Math.random() * 3)];
    scenery.push({
      side: "left",
      type: leftType,
      x: leftType === "lamp" ? ROAD_LEFT - 32 : 12 + Math.random() * 30,
      y,
      scale: 0.85 + Math.random() * 0.35,
    });

    // Right side item
    const rightType = (index + 2) % 5 === 0 ? "lamp" : types[Math.floor(Math.random() * 3)];
    scenery.push({
      side: "right",
      type: rightType,
      x: rightType === "lamp" ? ROAD_RIGHT + 32 : ROAD_RIGHT + 42 + Math.random() * 24,
      y: y + 28,
      scale: 0.85 + Math.random() * 0.35,
    });

    y += 92;
    index++;
  }

  // Subtle asphalt grain specks for realistic road texture
  asphaltSpecks.length = 0;
  for (let i = 0; i < 90; i++) {
    asphaltSpecks.push({
      x: ROAD_LEFT + Math.random() * ROAD_WIDTH,
      y: Math.random() * HEIGHT,
      size: 1 + Math.random() * 2,
      alpha: 0.04 + Math.random() * 0.07,
    });
  }
}

// Player car
const player = {
  width: 46,
  height: 84,
  x: WIDTH / 2 - 23,
  y: HEIGHT - 138,
  vx: 0,
  steerAccel: 2100,
  maxSteerSpeed: 340,
  steerDamping: 10,
  angle: 0,
  wheelAngle: 0,
  braking: false,
  bouncePhase: 0,
};

// Advanced AI rival racer competing for the finish line
const rival = {
  width: 46,
  height: 82,
  x: ROAD_LEFT + LANE_WIDTH * 1.5 - 23,
  y: HEIGHT - 230,
  vx: 0,
  targetX: ROAD_LEFT + LANE_WIDTH * 1.5 - 23,
  speed: 250,
  distance: 0,
};
const particles = [];

// Input state
const keys = {
  ArrowLeft: false,
  ArrowRight: false,
  ArrowUp: false,
  ArrowDown: false,
  KeyA: false,
  KeyD: false,
  KeyW: false,
  KeyS: false,
  Space: false,
};

function saveProgress() {
  try {
    localStorage.setItem("nitroHeatSave", JSON.stringify({
      unlockedLevel: state.unlockedLevel,
      bestScore: state.bestScore,
    }));
  } catch {
    // Ignore storage quota/privacy errors
  }
}

function loadProgress() {
  try {
    const raw = localStorage.getItem("nitroHeatSave");
    if (!raw) return;
    const data = JSON.parse(raw);
    if (typeof data.unlockedLevel === "number") state.unlockedLevel = Math.min(5, Math.max(1, data.unlockedLevel));
    if (typeof data.bestScore === "number") state.bestScore = Math.max(0, data.bestScore);
  } catch {
    // Ignore malformed data
  }
}

function updateLevelNav() {
  levelNavButtons.forEach((btn) => {
    const lvl = Number(btn.dataset.level);
    btn.disabled = lvl > state.unlockedLevel;
    btn.classList.toggle("active", lvl === state.level);
  });
}

function togglePause() {
  if (!state.running && startOverlay.classList.contains("hidden")) {
    // Resume
    state.running = true;
    state.lastTime = performance.now();
    pauseBtn.textContent = "PAUSE";
    requestAnimationFrame(gameLoop);
  } else if (state.running) {
    // Pause
    state.running = false;
    audio.updateEngine(0, false, false);
    pauseBtn.textContent = "RESUME";
  }
}

function startLevel(targetLevel = 1) {
  audio.init();
  state.running = true;
  state.level = Math.min(state.unlockedLevel, Math.max(1, targetLevel));
  state.levelDistance = Math.round(600 * Math.pow(1.25, state.level - 1));
  state.energyTarget = 5 + (state.level - 1) + (state.level >= 5 ? 2 : 0);
  state.baseMaxSpeed = state.level >= 5 ? 480 : 420;
  state.nitroMaxSpeed = state.level >= 5 ? 760 : 680;
  state.speed = 180;
  state.distance = 0;
  state.nextCheckpointPct = 25;
  state.energyCollected = 0;
  state.collisions = 0;
  state.timeLeft = 60;
  state.heat = 0;
  state.overheated = false;
  state.inCoolingZone = false;
  state.nitro = 100;
  state.roadOffset = 0;
  state.gantryY = 160;
  player.x = WIDTH / 2 - player.width / 2;
  player.y = HEIGHT - 138;
  player.vx = 0;
  player.angle = 0;
  player.wheelAngle = 0;
  player.braking = false;
  rival.x = ROAD_LEFT + LANE_WIDTH * 0.5 - rival.width / 2;
  rival.targetX = rival.x;
  rival.y = HEIGHT - 230;
  rival.speed = 250;
  rival.distance = 0;
  particles.length = 0;
  initScenery();
  initCoolingZones();
  startOverlay.classList.add("hidden");
  pauseBtn.textContent = "PAUSE";
  updateLevelNav();
  state.lastTime = performance.now();
  requestAnimationFrame(gameLoop);
}

function bindEvents() {
  window.addEventListener("keydown", (event) => {
    if (event.code === "KeyP" || event.code === "Escape") {
      togglePause();
      return;
    }
    if (event.code in keys) {
      keys[event.code] = true;
      if (event.code === "Space" || event.code.startsWith("Arrow")) {
        event.preventDefault();
      }
    }
  });

  window.addEventListener("keyup", (event) => {
    if (event.code in keys) {
      keys[event.code] = false;
    }
  });

  // Reset pressed keys if the window loses focus
  window.addEventListener("blur", () => {
    for (const code in keys) {
      keys[code] = false;
    }
  });

  startBtn.addEventListener("click", startGame);
  pauseBtn.addEventListener("click", togglePause);
  restartBtn.addEventListener("click", () => startLevel(state.level));
  levelNavButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const lvl = Number(btn.dataset.level);
      if (lvl <= state.unlockedLevel) startLevel(lvl);
    });
  });
}

// Lightweight Web Audio synthesizer (no external files required)
const audio = {
  ctx: null,
  engineOsc: null,
  engineGain: null,
  init() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.engineOsc = this.ctx.createOscillator();
    this.engineGain = this.ctx.createGain();
    this.engineOsc.type = "sawtooth";
    this.engineOsc.frequency.value = 60;
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineGain);
    this.engineGain.connect(this.ctx.destination);
    this.engineOsc.start();
  },
  updateEngine(speed, usingNitro, running) {
    if (!this.ctx || !this.engineOsc) return;
    if (!running) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      return;
    }
    const freq = 55 + speed * 0.22 + (usingNitro ? 55 : 0);
    this.engineOsc.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.05);
    this.engineGain.gain.setTargetAtTime(usingNitro ? 0.06 : 0.032, this.ctx.currentTime, 0.05);
  },
  playTone(freq, duration, type = "square", volume = 0.08) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  },
  playCollision() {
    this.playTone(110, 0.16, "sawtooth", 0.12);
    this.playTone(75, 0.22, "triangle", 0.1);
  },
  playNitroStart() {
    this.playTone(320, 0.12, "sine", 0.07);
    this.playTone(540, 0.18, "sine", 0.06);
  },
  playOverheat() {
    this.playTone(880, 0.12, "square", 0.07);
    setTimeout(() => this.playTone(660, 0.14, "square", 0.07), 130);
  },
  playVictory() {
    [523, 659, 784, 1046].forEach((f, i) => {
      setTimeout(() => this.playTone(f, 0.25, "triangle", 0.09), i * 110);
    });
  },
};

function startGame() {
  audio.init();
  state.running = true;
  state.speed = 180;
  state.distance = 0;
  state.level = 1;
  state.levelDistance = 600;
  state.nextCheckpointPct = 25;
  state.energyCollected = 0;
  state.energyTarget = 5;
  state.score = 0;
  state.cleanTimer = 0;
  state.collisions = 0;
  state.timeLeft = 60;
  state.roadCondition = "DRY";
  state.conditionTimer = 18;
  state.nitro = 100;
  state.heat = 0;
  state.overheated = false;
  state.inCoolingZone = false;
  state.roadOffset = 0;
  state.gantryY = 160;
  player.x = WIDTH / 2 - player.width / 2;
  player.y = HEIGHT - 138;
  player.vx = 0;
  player.angle = 0;
  player.wheelAngle = 0;
  player.braking = false;
  rival.x = ROAD_LEFT + LANE_WIDTH * 0.5 - rival.width / 2;
  rival.targetX = rival.x;
  rival.y = HEIGHT - 230;
  rival.vx = 0;
  rival.speed = 250;
  rival.distance = 0;
  particles.length = 0;
  initScenery();
  initCoolingZones();
  startOverlay.classList.add("hidden");
  state.lastTime = performance.now();
  requestAnimationFrame(gameLoop);
}

function update(dt) {
  const accelerating = keys.ArrowUp || keys.KeyW;
  const braking = keys.ArrowDown || keys.KeyS;
  const steeringLeft = keys.ArrowLeft || keys.KeyA;
  const steeringRight = keys.ArrowRight || keys.KeyD;

  // Changing road conditions (DRY -> WET -> ICY) affect grip & braking
  state.conditionTimer -= dt;
  if (state.conditionTimer <= 0) {
    const order = ["DRY", "WET", "ICY"];
    const next = order[(order.indexOf(state.roadCondition) + 1) % order.length];
    state.roadCondition = next;
    state.conditionTimer = 16;
    const msg = next === "DRY" ? "ROAD: DRY GRIP" : (next === "WET" ? "ROAD: WET (SLIPPERY)" : "ROAD: ICY (LOW GRIP)");
    addPopup(msg, WIDTH / 2, player.y - 38, next === "ICY" ? "#80d8ff" : (next === "WET" ? "#4fc3f7" : "#a5d6a7"));
  }

  const grip = state.roadCondition === "ICY" ? 0.42 : (state.roadCondition === "WET" ? 0.68 : 1);

  // Progressive acceleration, crisp braking, and enforced speed limits (reduced when overheated)
  const maxSpeed = state.overheated
    ? state.overheatMaxSpeed
    : (state.usingNitro ? state.nitroMaxSpeed : state.baseMaxSpeed);
  if (accelerating || state.usingNitro) {
    const speedRatio = Math.min(1, state.speed / maxSpeed);
    const baseAccel = state.usingNitro ? 580 : 340;
    const accel = baseAccel * (1 - 0.55 * speedRatio);
    state.speed = Math.min(maxSpeed, state.speed + accel * dt);
  } else if (braking) {
    state.speed = Math.max(0, state.speed - 520 * grip * dt);
  } else {
    // Natural rolling resistance / engine braking
    state.speed = Math.max(0, state.speed - (95 + state.speed * 0.25) * dt);
  }

  // Smoothly reduce speed when overheated or when nitro ends
  if (state.overheated && state.speed > state.overheatMaxSpeed) {
    state.speed = Math.max(state.overheatMaxSpeed, state.speed - 360 * dt);
  } else if (!state.usingNitro && state.speed > state.baseMaxSpeed) {
    state.speed = Math.max(state.baseMaxSpeed, state.speed - 280 * dt);
  }

  // Speed-sensitive steering: minimal when stopped, responsive mid-speed, stable at top speed
  player.braking = braking;
  const steerInput = (steeringRight ? 1 : 0) - (steeringLeft ? 1 : 0);
  const speedFactor = Math.min(1, state.speed / 120);
  const highSpeedStability = 1 - 0.22 * Math.min(1, state.speed / state.nitroMaxSpeed);
  const steerSensitivity = speedFactor * highSpeedStability;
  const currentMaxSteer = player.maxSteerSpeed * Math.max(0.25, steerSensitivity);

  if (steerInput !== 0 && state.speed > 5) {
    player.vx += steerInput * player.steerAccel * steerSensitivity * grip * dt;
    player.vx = Math.max(-currentMaxSteer, Math.min(currentMaxSteer, player.vx));
  } else {
    player.vx *= Math.exp(-player.steerDamping * grip * dt);
    if (Math.abs(player.vx) < 2) player.vx = 0;
  }

  player.x += player.vx * dt;

  // Target body tilt and front wheel angle
  const targetAngle = (player.vx / player.maxSteerSpeed) * 0.14;
  player.angle += (targetAngle - player.angle) * Math.min(1, 14 * dt);

  const targetWheelAngle = steerInput * 0.38;
  player.wheelAngle += (targetWheelAngle - player.wheelAngle) * Math.min(1, 16 * dt);

  // Subtle forward/back weight transfer on acceleration or braking
  const baseY = HEIGHT - 138;
  const targetY = braking && state.speed > 10
    ? baseY + 6
    : (state.usingNitro ? baseY - 12 : (accelerating ? baseY - 5 : baseY));
  player.y += (targetY - player.y) * Math.min(1, 8 * dt);

  // Subtle high-speed suspension bounce
  player.bouncePhase += (state.speed * 0.04 + 6) * dt;

  // Narrower road boundaries & sharp-turn drift pressure at higher levels
  const narrowMargin = Math.min(28, (state.level - 1) * 8);
  const minX = ROAD_LEFT + 8 + narrowMargin;
  const maxX = ROAD_RIGHT - player.width - 8 - narrowMargin;
  if (player.x < minX) {
    player.x = minX;
    player.vx = 0;
  } else if (player.x > maxX) {
    player.x = maxX;
    player.vx = 0;
  }

  // Spawn exhaust / nitro particles
  if (state.speed > 60) {
    const cx = player.x + player.width / 2;
    const rearY = player.y + player.height - 2;
    if (state.usingNitro) {
      for (let i = 0; i < 2; i++) {
        particles.push({
          x: cx + (i === 0 ? -10 : 10) + (Math.random() - 0.5) * 4,
          y: rearY,
          vx: (Math.random() - 0.5) * 35,
          vy: 140 + Math.random() * 110,
          life: 0.25 + Math.random() * 0.18,
          maxLife: 0.43,
          size: 4 + Math.random() * 4,
          color: Math.random() > 0.4 ? "#ff9800" : "#fff176",
        });
      }
    } else if (Math.random() < 0.35) {
      particles.push({
        x: cx + (Math.random() > 0.5 ? -10 : 10),
        y: rearY,
        vx: (Math.random() - 0.5) * 20,
        vy: 50 + state.speed * 0.15,
        life: 0.35 + Math.random() * 0.2,
        maxLife: 0.55,
        size: 3 + Math.random() * 3,
        color: "rgba(210, 218, 230, 0.45)",
      });
    }
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) {
      particles.splice(i, 1);
    }
  }

  // Scroll road, scenery, specks, cooling zones, and start gantry
  const scroll = state.speed * dt;
  state.roadOffset = (state.roadOffset + scroll) % 80;
  state.distance += scroll / 10;
  if (state.gantryY < HEIGHT + 140) {
    state.gantryY += scroll;
  }

  // Update cooling zones & check overlap with player car
  state.inCoolingZone = false;
  for (let i = coolingZones.length - 1; i >= 0; i--) {
    const zone = coolingZones[i];
    zone.y += scroll;

    const overlapsX = player.x + player.width > zone.x && player.x < zone.x + zone.width;
    const overlapsY = player.y + player.height > zone.y && player.y < zone.y + zone.height;
    if (overlapsX && overlapsY) {
      state.inCoolingZone = true;
    }

  if (zone.y > HEIGHT + 40) {
      coolingZones.splice(i, 1);
      // Limited cooling opportunities as level increases
      const cooldownGap = 620 + (state.level - 1) * 140 + Math.random() * 260;
      spawnCoolingZone(-cooldownGap);
    }
  }

  // Update static & moving obstacles & check collision with player car
  for (let i = obstacles.length - 1; i >= 0; i--) {
    const obs = obstacles[i];
    obs.y += scroll;
    if (obs.type === "mover") {
      obs.x += obs.vx * dt;
      if (obs.x < ROAD_LEFT + 8 || obs.x + obs.width > ROAD_RIGHT - 8) {
        obs.vx *= -1;
        obs.x = Math.max(ROAD_LEFT + 8, Math.min(ROAD_RIGHT - obs.width - 8, obs.x));
      }
    }

    const overlapsX = player.x + player.width - 4 > obs.x && player.x + 4 < obs.x + obs.width;
    const overlapsY = player.y + player.height - 6 > obs.y && player.y + 6 < obs.y + obs.height;
    if (!obs.hit && overlapsX && overlapsY) {
      obs.hit = true;
      state.cleanTimer = 0;
      state.collisions += 1;
      audio.playCollision();
      state.speed = Math.max(80, state.speed * 0.45);
      state.score = Math.max(0, state.score - 50);
      addPopup("CRASH! -50", player.x + player.width / 2, player.y - 10, "#ff5252");
      // Impact sparks
      for (let s = 0; s < 10; s++) {
        particles.push({
          x: obs.x + obs.width / 2,
          y: obs.y + obs.height / 2,
          vx: (Math.random() - 0.5) * 180,
          vy: (Math.random() - 0.5) * 140,
          life: 0.35,
          maxLife: 0.35,
          size: 3 + Math.random() * 3,
          color: Math.random() > 0.5 ? "#ffeb3b" : "#ff5722",
        });
      }
    }

    if (obs.y > HEIGHT + 50) {
      obstacles.splice(i, 1);
      const nextCoolLane = coolingZones.length > 0 ? coolingZones[0].lane : -1;
      const obsGap = Math.max(120, 260 - (state.level - 1) * 32);
      spawnObstacle(-obsGap - Math.random() * 180, nextCoolLane);
    }
  }

  // Update moving rival/traffic cars with unpredictable lane changes & check collision
  for (let i = trafficCars.length - 1; i >= 0; i--) {
    const car = trafficCars[i];
    car.y += (state.speed - car.speed) * dt;
    car.laneTimer -= dt;
    if (car.laneTimer <= 0) {
      car.laneTimer = 2 + Math.random() * 2.5;
      const newLane = Math.floor(Math.random() * LANE_COUNT);
      car.targetX = ROAD_LEFT + newLane * LANE_WIDTH + (LANE_WIDTH - car.width) / 2;
    }
    car.x += (car.targetX - car.x) * Math.min(1, 3.2 * dt);

    const overlapsX = player.x + player.width - 4 > car.x && player.x + 4 < car.x + car.width;
    const overlapsY = player.y + player.height - 6 > car.y && player.y + 6 < car.y + car.height;
    if (!car.hit && overlapsX && overlapsY) {
      car.hit = true;
      state.cleanTimer = 0;
      state.collisions += 1;
      audio.playCollision();
      state.speed = Math.max(70, state.speed * 0.4);
      state.score = Math.max(0, state.score - 75);
      addPopup("TRAFFIC HIT! -75", player.x + player.width / 2, player.y - 12, "#ff5252");
      for (let s = 0; s < 10; s++) {
        particles.push({
          x: car.x + car.width / 2,
          y: car.y + car.height / 2,
          vx: (Math.random() - 0.5) * 190,
          vy: (Math.random() - 0.5) * 150,
          life: 0.35,
          maxLife: 0.35,
          size: 3 + Math.random() * 3,
          color: Math.random() > 0.5 ? "#ffeb3b" : "#ff5252",
        });
      }
    }

    if (car.y > HEIGHT + 120 || car.y < -1000) {
      trafficCars.splice(i, 1);
      spawnTrafficCar(-220 - Math.random() * 380);
    }
  }

  // Update collectible nitro energy items
  for (let i = nitroItems.length - 1; i >= 0; i--) {
    const item = nitroItems[i];
    item.y += scroll;
    item.pulse += 6 * dt;

    const overlapsX = player.x + player.width > item.x && player.x < item.x + item.size;
    const overlapsY = player.y + player.height > item.y && player.y < item.y + item.size;
    if (!item.collected && overlapsX && overlapsY) {
      item.collected = true;
      state.nitro = Math.min(100, state.nitro + 30);
      state.score += 100;
      state.energyCollected += 1;
      addPopup("+30 NITRO", item.x + item.size / 2, item.y, "#ffeb3b");
      for (let s = 0; s < 8; s++) {
        particles.push({
          x: item.x + item.size / 2,
          y: item.y + item.size / 2,
          vx: (Math.random() - 0.5) * 140,
          vy: (Math.random() - 0.5) * 140,
          life: 0.35,
          maxLife: 0.35,
          size: 3 + Math.random() * 3,
          color: s % 2 === 0 ? "#ffeb3b" : "#ff9800",
        });
      }
    }

    if (item.collected || item.y > HEIGHT + 40) {
      nitroItems.splice(i, 1);
      const avoidLane = obstacles.length > 0 ? obstacles[0].lane : -1;
      spawnNitroItem(-300 - Math.random() * 260, avoidLane);
    }
  }

  // Update floating feedback popups
  for (let i = popups.length - 1; i >= 0; i--) {
    const p = popups[i];
    p.y -= 48 * dt;
    p.life -= dt;
    if (p.life <= 0) {
      popups.splice(i, 1);
    }
  }

  // Nitro & automatic engine cooling (boosted inside cooling zones)
  const nitroBar = nitroFill.parentElement;
  const wasUsingNitro = state.usingNitro;
  const wantsNitro = keys.Space && state.speed > 50 && !state.overheated;
  if (wantsNitro && (state.usingNitro ? state.nitro > 0 : state.nitro >= 15)) {
    state.usingNitro = true;
    if (!wasUsingNitro) audio.playNitroStart();
    state.nitro = Math.max(0, state.nitro - 40 * dt);
    const baseHeatGain = 36 + (state.level - 1) * 8;
    const heatGain = state.inCoolingZone ? Math.max(14, baseHeatGain * 0.45) : baseHeatGain;
    state.heat = Math.min(100, state.heat + heatGain * dt);
    if (state.heat >= 100) {
      state.overheated = true;
      state.usingNitro = false;
      audio.playOverheat();
    }
  } else {
    state.usingNitro = false;
    state.nitro = Math.min(100, state.nitro + 12 * dt);
    const baseCool = state.overheated ? 22 : 16;
    const coolRate = state.inCoolingZone ? 52 : baseCool;
    state.heat = Math.max(0, state.heat - coolRate * dt);
    if (state.overheated && state.heat <= 60) {
      state.overheated = false;
    }
  }
  nitroBar.classList.toggle("active", state.usingNitro);

  // Subtle coolant mist particles while inside a cooling zone
  if (state.inCoolingZone && state.heat > 0 && Math.random() < 0.5) {
    particles.push({
      x: player.x + Math.random() * player.width,
      y: player.y + Math.random() * player.height,
      vx: (Math.random() - 0.5) * 40,
      vy: 60 + Math.random() * 60,
      life: 0.32,
      maxLife: 0.32,
      size: 3 + Math.random() * 3,
      color: "rgba(0, 229, 255, 0.75)",
    });
  }

  for (const item of scenery) {
    item.y += scroll;
    if (item.y > HEIGHT + 90) {
      item.y -= HEIGHT + 240;
      if (item.type !== "lamp") {
        item.scale = 0.85 + Math.random() * 0.35;
      }
    }
  }

  for (const speck of asphaltSpecks) {
    speck.y += scroll;
    if (speck.y > HEIGHT) {
      speck.y -= HEIGHT;
      speck.x = ROAD_LEFT + Math.random() * ROAD_WIDTH;
    }
  }

  // Update timer, score (including clean-drive & efficient heat management bonuses)
  state.timeLeft = Math.max(0, state.timeLeft - dt);
  const optimalHeat = state.heat >= 30 && state.heat < 80 && !state.overheated;
  state.score += (state.speed * dt) / 8 + (state.usingNitro ? 20 * dt : 0) + (optimalHeat ? 15 * dt : 0);

  if (state.speed > 100) {
    state.cleanTimer += dt;
    if (state.cleanTimer >= 5) {
      state.cleanTimer = 0;
      state.score += 75;
      addPopup("CLEAN DRIVE! +75", player.x + player.width / 2, player.y - 20, "#69f0ae");
    }
  }

  // Update advanced AI rival racer: competitive speed + sharper obstacle avoidance per level
  const rivalTargetSpeed = Math.min(state.baseMaxSpeed + 35, 300 + (state.level - 1) * 36);
  rival.speed += (rivalTargetSpeed - rival.speed) * Math.min(1, 2.2 * dt);
  rival.distance += (rival.speed * dt) / 10;

  // Intelligent lane selection to avoid nearby obstacles
  let bestLane = Math.floor((rival.x + rival.width / 2 - ROAD_LEFT) / LANE_WIDTH);
  bestLane = Math.max(0, Math.min(LANE_COUNT - 1, bestLane));
  const lookAhead = 190 + (state.level - 1) * 18;
  const blocked = obstacles.some(
    (o) => !o.hit && o.y > rival.y - lookAhead && o.y < rival.y + rival.height && Math.abs((o.x + o.width / 2) - (rival.x + rival.width / 2)) < LANE_WIDTH * 0.55
  );
  if (blocked) {
    for (let l = 0; l < LANE_COUNT; l++) {
      const lx = ROAD_LEFT + l * LANE_WIDTH + LANE_WIDTH / 2;
      const safe = !obstacles.some(
        (o) => !o.hit && o.y > rival.y - lookAhead && o.y < rival.y + rival.height && Math.abs((o.x + o.width / 2) - lx) < LANE_WIDTH * 0.55
      );
      if (safe) {
        bestLane = l;
        break;
      }
    }
  }
  rival.targetX = ROAD_LEFT + bestLane * LANE_WIDTH + (LANE_WIDTH - rival.width) / 2;
  rival.x += (rival.targetX - rival.x) * Math.min(1, (6.5 + (state.level - 1) * 0.6) * dt);

  const relDist = rival.distance - state.distance;
  const desiredRivalY = player.y - relDist * 4.5;
  rival.y += (desiredRivalY - rival.y) * Math.min(1, 5 * dt);

  // Accurate collision between player car and advanced AI rival racer
  if (rectsOverlap(player, rival, 4, 4)) {
    const pushDir = player.x + player.width / 2 < rival.x + rival.width / 2 ? -1 : 1;
    player.vx = pushDir * 190;
    player.x += pushDir * 6;
    state.speed = Math.max(90, state.speed * 0.85);
    addPopup("RIVAL BUMP!", player.x + player.width / 2, player.y - 10, "#ffd740");
    for (let s = 0; s < 6; s++) {
      particles.push({
        x: (player.x + player.width / 2 + rival.x + rival.width / 2) / 2,
        y: (player.y + player.height / 2 + rival.y + rival.height / 2) / 2,
        vx: (Math.random() - 0.5) * 160,
        vy: (Math.random() - 0.5) * 120,
        life: 0.28,
        maxLife: 0.28,
        size: 3,
        color: "#ffd740",
      });
    }
  }

  // Advance level only when BOTH objectives (energy targets + checkpoint) are met
  const progressPct = Math.min(100, (state.distance / state.levelDistance) * 100);
  if (state.nextCheckpointPct < 100 && progressPct >= state.nextCheckpointPct) {
    state.timeLeft += 5;
    state.score += 150;
    addPopup(`CHECKPOINT ${state.nextCheckpointPct}%! +5s`, WIDTH / 2, player.y - 28, "#69f0ae");
    state.nextCheckpointPct += 25;
  }

  const checkpointReached = state.distance >= state.levelDistance;
  const energyDone = state.energyCollected >= state.energyTarget;

  if (checkpointReached && energyDone) {
    if (state.level >= 5) {
      state.running = false;
      audio.updateEngine(0, false, false);
      audio.playVictory();
      state.score += 1500;
      state.bestScore = Math.max(state.bestScore, Math.floor(state.score));
      state.unlockedLevel = 5;
      saveProgress();
      overheatBanner.classList.add("hidden");
      startOverlay.querySelector("h2").textContent = "🏆 CHAMPIONSHIP COMPLETE!";
      startBtn.textContent = "RACE AGAIN";
      startOverlay.classList.remove("hidden");
      return;
    }

    state.level += 1;
    state.unlockedLevel = Math.max(state.unlockedLevel, state.level);
    state.bestScore = Math.max(state.bestScore, Math.floor(state.score));
    saveProgress();
    state.distance = 0;
    state.nextCheckpointPct = 25;
    state.levelDistance = Math.round(state.levelDistance * 1.25);
    state.energyCollected = 0;
    state.energyTarget += 1;
    const timeBonus = Math.round(state.timeLeft * 10);
    state.timeLeft += 25;
    state.score += 500 + timeBonus;

    if (state.level === 5) {
      state.baseMaxSpeed = 480;
      state.nitroMaxSpeed = 760;
      state.energyTarget += 2;
      addPopup(`🏆 FINALE! +${500 + timeBonus}`, WIDTH / 2, player.y - 28, "#ffd740");
    } else {
      addPopup(`LVL ${state.level}! TIME BONUS +${timeBonus}`, WIDTH / 2, player.y - 24, "#00e5ff");
    }
  }

  const progress = Math.min(100, (state.distance / state.levelDistance) * 100);

  // Update engine hum pitch with speed & nitro
  audio.updateEngine(state.speed, state.usingNitro, state.running);

  // Update HUD
  levelDisplay.textContent = `${state.level}`;
  scoreDisplay.textContent = `${Math.floor(state.score)}`;
  timeDisplay.innerHTML = `${state.timeLeft.toFixed(1)}<small>s</small>`;
  timeDisplay.style.color = state.timeLeft <= 10 ? "#ff5252" : "";
  speedDisplay.innerHTML = `${Math.round(state.speed * 0.4)} <small>KM/H</small>`;
  nitroFill.style.width = `${state.nitro}%`;
  nitroPercent.textContent = `${Math.round(state.nitro)}%`;
  heatFill.style.width = `${state.heat}%`;
  heatPercent.textContent = `${Math.round(state.heat)}%`;
  progressFill.style.width = `${progress}%`;
  progressPercent.textContent = `${Math.floor(progress)}%`;
  objEnergy.textContent = `⚡ ENERGY: ${state.energyCollected} / ${state.energyTarget}`;
  objEnergy.classList.toggle("done", energyDone);
  objCheckpoint.textContent = `🏁 CHECKPOINT: ${Math.floor(progress)}%`;
  objCheckpoint.classList.toggle("done", checkpointReached);
  heatBar.classList.toggle("hot", state.heat >= 70 && !state.overheated && !state.inCoolingZone);
  heatBar.classList.toggle("overheat", state.overheated);
  heatBar.classList.toggle("cooling", state.inCoolingZone && state.heat > 0);
  overheatBanner.classList.toggle("hidden", !state.overheated);

  if (state.collisions >= state.maxCollisions) {
    state.running = false;
    audio.updateEngine(0, false, false);
    overheatBanner.classList.add("hidden");
    startOverlay.querySelector("h2").textContent = "GAME OVER — COLLISION LIMIT";
    startBtn.textContent = "TRY AGAIN";
    startOverlay.classList.remove("hidden");
    return;
  }

  if (state.timeLeft <= 0) {
    state.running = false;
    audio.updateEngine(0, false, false);
    overheatBanner.classList.add("hidden");
    startOverlay.querySelector("h2").textContent = "TIME'S UP!";
    startBtn.textContent = "PLAY AGAIN";
    startOverlay.classList.remove("hidden");
  }
}

function drawBackground() {
  // Base grass gradient
  const grassGrad = ctx.createLinearGradient(0, 0, WIDTH, 0);
  grassGrad.addColorStop(0, "#122618");
  grassGrad.addColorStop(0.2, "#1c3d24");
  grassGrad.addColorStop(0.8, "#1c3d24");
  grassGrad.addColorStop(1, "#122618");
  ctx.fillStyle = grassGrad;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Alternating mowed turf bands for strong speed sensation
  const bandHeight = 40;
  for (let y = -bandHeight * 2 + state.roadOffset; y < HEIGHT; y += bandHeight * 2) {
    ctx.fillStyle = "rgba(42, 92, 52, 0.32)";
    ctx.fillRect(0, y, ROAD_LEFT, bandHeight);
    ctx.fillRect(ROAD_RIGHT, y, WIDTH - ROAD_RIGHT, bandHeight);
  }

  // Dirt / gravel run-off shoulders
  ctx.fillStyle = "#5c5346";
  ctx.fillRect(ROAD_LEFT - 24, 0, 24, HEIGHT);
  ctx.fillRect(ROAD_RIGHT, 0, 24, HEIGHT);

  ctx.fillStyle = "#484137";
  ctx.fillRect(ROAD_LEFT - 14, 0, 14, HEIGHT);
  ctx.fillRect(ROAD_RIGHT, 0, 14, HEIGHT);
}

function drawRoad() {
  drawBackground();

  // Asphalt road with subtle center lighting
  const roadGrad = ctx.createLinearGradient(ROAD_LEFT, 0, ROAD_RIGHT, 0);
  roadGrad.addColorStop(0, "#1d212b");
  roadGrad.addColorStop(0.5, "#2b303d");
  roadGrad.addColorStop(1, "#1d212b");
  ctx.fillStyle = roadGrad;
  ctx.fillRect(ROAD_LEFT, 0, ROAD_WIDTH, HEIGHT);

  // Subtle tire wear tracks inside each lane
  ctx.fillStyle = "rgba(0, 0, 0, 0.14)";
  for (let lane = 0; lane < LANE_COUNT; lane++) {
    const laneCenter = ROAD_LEFT + (lane + 0.5) * LANE_WIDTH;
    ctx.fillRect(laneCenter - 18, 0, 10, HEIGHT);
    ctx.fillRect(laneCenter + 8, 0, 10, HEIGHT);
  }

  // Asphalt grain specks
  for (const speck of asphaltSpecks) {
    ctx.fillStyle = `rgba(255, 255, 255, ${speck.alpha})`;
    ctx.fillRect(speck.x, speck.y, speck.size, speck.size);
  }

  // Red & white rumble strips (curbs)
  const stripeHeight = 40;
  for (let y = -stripeHeight * 2 + state.roadOffset; y < HEIGHT; y += stripeHeight) {
    const isRed = Math.floor((y - state.roadOffset) / stripeHeight) % 2 === 0;
    ctx.fillStyle = isRed ? "#e03e2d" : "#f4f6f9";
    ctx.fillRect(ROAD_LEFT - 11, y, 11, stripeHeight);
    ctx.fillRect(ROAD_RIGHT, y, 11, stripeHeight);
  }

  // Guardrails & posts along both boundaries
  ctx.fillStyle = "#8a95a5";
  ctx.fillRect(ROAD_LEFT - 26, 0, 4, HEIGHT);
  ctx.fillRect(ROAD_RIGHT + 22, 0, 4, HEIGHT);

  ctx.fillStyle = "#cfd6e0";
  ctx.fillRect(ROAD_LEFT - 25, 0, 2, HEIGHT);
  ctx.fillRect(ROAD_RIGHT + 23, 0, 2, HEIGHT);

  ctx.fillStyle = "#4b5563";
  for (let y = -80 + state.roadOffset; y < HEIGHT; y += 80) {
    ctx.fillRect(ROAD_LEFT - 29, y, 4, 8);
    ctx.fillRect(ROAD_RIGHT + 25, y, 4, 8);
  }

  // Solid crisp white edge lines
  ctx.fillStyle = "rgba(255, 255, 255, 0.78)";
  ctx.fillRect(ROAD_LEFT + 4, 0, 3, HEIGHT);
  ctx.fillRect(ROAD_RIGHT - 7, 0, 3, HEIGHT);

  // Dashed lane dividers
  ctx.fillStyle = "rgba(255, 245, 200, 0.72)";
  const dashHeight = 42;
  const dashGap = 38;
  const pattern = dashHeight + dashGap;

  for (let lane = 1; lane < LANE_COUNT; lane++) {
    const laneX = ROAD_LEFT + lane * LANE_WIDTH - 2;
    for (let y = -pattern + state.roadOffset; y < HEIGHT; y += pattern) {
      ctx.fillRect(laneX, y, 4, dashHeight);
    }
  }

  // Checkered start/finish line near the beginning of the track
  if (state.gantryY < HEIGHT + 140) {
    const squareSize = 14;
    const cols = Math.floor(ROAD_WIDTH / squareSize);
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < cols; col++) {
        ctx.fillStyle = (row + col) % 2 === 0 ? "#ffffff" : "#11151d";
        ctx.fillRect(
          ROAD_LEFT + col * squareSize,
          state.gantryY + 20 + row * squareSize,
          squareSize,
          squareSize
        );
      }
    }
  }
}

function drawSceneryItem(item) {
  ctx.save();
  ctx.translate(item.x, item.y);
  ctx.scale(item.scale, item.scale);

  if (item.type === "pine") {
    // Shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.25)";
    ctx.beginPath();
    ctx.ellipse(6, 10, 20, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // Layered pine canopy
    ctx.fillStyle = "#0e3b23";
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#195e36";
    ctx.beginPath();
    ctx.arc(-2, -2, 14, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#26824b";
    ctx.beginPath();
    ctx.arc(-4, -4, 7, 0, Math.PI * 2);
    ctx.fill();
  } else if (item.type === "tree") {
    // Shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.25)";
    ctx.beginPath();
    ctx.ellipse(6, 8, 22, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    // Round leafy tree
    ctx.fillStyle = "#1e5628";
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#2e7d32";
    ctx.beginPath();
    ctx.arc(-3, -3, 16, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#4caf50";
    ctx.beginPath();
    ctx.arc(-6, -6, 8, 0, Math.PI * 2);
    ctx.fill();
  } else if (item.type === "bush") {
    ctx.fillStyle = "#1b4d27";
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.arc(9, 4, 9, 0, Math.PI * 2);
    ctx.arc(-8, 5, 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#388e3c";
    ctx.beginPath();
    ctx.arc(-2, -2, 8, 0, Math.PI * 2);
    ctx.fill();
  } else if (item.type === "lamp") {
    const dir = item.side === "left" ? 1 : -1;

    // Soft light glow on road edge
    const glow = ctx.createRadialGradient(dir * 16, 0, 2, dir * 16, 0, 38);
    glow.addColorStop(0, "rgba(255, 240, 175, 0.35)");
    glow.addColorStop(1, "rgba(255, 240, 175, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(dir * 16, 0, 38, 0, Math.PI * 2);
    ctx.fill();

    // Pole & arm
    ctx.fillStyle = "#6c7788";
    ctx.fillRect(dir > 0 ? -4 : 0, -3, 20, 4);
    ctx.fillStyle = "#3a4250";
    ctx.beginPath();
    ctx.arc(0, -1, 5, 0, Math.PI * 2);
    ctx.fill();

    // Lamp bulb
    ctx.fillStyle = "#fff59d";
    ctx.beginPath();
    ctx.arc(dir * 16, -1, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawScenery() {
  for (const item of scenery) {
    drawSceneryItem(item);
  }
}

function drawStartGantry() {
  if (state.gantryY >= HEIGHT + 140) return;

  ctx.save();
  // Steel gantry pillars
  ctx.fillStyle = "#374151";
  ctx.fillRect(ROAD_LEFT - 34, state.gantryY - 8, 12, 34);
  ctx.fillRect(ROAD_RIGHT + 22, state.gantryY - 8, 12, 34);

  // Overhead banner bridge
  ctx.fillStyle = "#111827";
  ctx.fillRect(ROAD_LEFT - 26, state.gantryY - 12, ROAD_WIDTH + 52, 26);

  ctx.fillStyle = "#ff5722";
  ctx.fillRect(ROAD_LEFT - 26, state.gantryY - 12, ROAD_WIDTH + 52, 4);
  ctx.fillRect(ROAD_LEFT - 26, state.gantryY + 10, ROAD_WIDTH + 52, 4);

  ctx.fillStyle = "#ffffff";
  ctx.font = "800 13px 'Segoe UI', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("NITRO HEAT CIRCUIT", WIDTH / 2, state.gantryY + 1);
  ctx.restore();
}

function drawParticles() {
  for (const p of particles) {
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (0.6 + (1 - alpha) * 0.6), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawWheel(x, y, w, h, angle = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = "#0e1116";
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 2);
  ctx.fill();
  ctx.fillStyle = "#374151";
  ctx.fillRect(-w / 2 + 1, -h / 2 + 3, 2, h - 6);
  ctx.restore();
}

function drawCar(car) {
  const cx = car.x + car.width / 2;
  const cy = car.y + car.height / 2;
  const speedRatio = Math.min(1, state.speed / state.nitroMaxSpeed);
  const bounceY = state.running
    ? Math.sin(car.bouncePhase) * (0.6 + speedRatio * (state.usingNitro ? 1.8 : 0.9))
    : 0;

  ctx.save();
  ctx.translate(cx, cy + bounceY);
  ctx.rotate(car.angle);
  ctx.translate(-car.width / 2, -car.height / 2);

  // Headlight beams projected onto the asphalt ahead
  const beamGrad = ctx.createLinearGradient(0, -70, 0, 8);
  beamGrad.addColorStop(0, "rgba(255, 248, 196, 0)");
  beamGrad.addColorStop(1, "rgba(255, 248, 196, 0.22)");
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(8, 4);
  ctx.lineTo(-10, -72);
  ctx.lineTo(22, -72);
  ctx.lineTo(16, 4);
  ctx.moveTo(car.width - 16, 4);
  ctx.lineTo(car.width - 22, -72);
  ctx.lineTo(car.width + 10, -72);
  ctx.lineTo(car.width - 8, 4);
  ctx.fill();

  // Animated twin nitro exhaust flames
  if (state.usingNitro && state.running) {
    const flameLen = 18 + Math.random() * 18;
    ctx.fillStyle = "#ff6d00";
    ctx.beginPath();
    ctx.moveTo(9, car.height - 2);
    ctx.lineTo(14, car.height + flameLen);
    ctx.lineTo(19, car.height - 2);
    ctx.moveTo(car.width - 19, car.height - 2);
    ctx.lineTo(car.width - 14, car.height + flameLen);
    ctx.lineTo(car.width - 9, car.height - 2);
    ctx.fill();

    ctx.fillStyle = "#fff59d";
    ctx.beginPath();
    ctx.moveTo(11, car.height - 2);
    ctx.lineTo(14, car.height + flameLen * 0.58);
    ctx.lineTo(17, car.height - 2);
    ctx.moveTo(car.width - 17, car.height - 2);
    ctx.lineTo(car.width - 14, car.height + flameLen * 0.58);
    ctx.lineTo(car.width - 11, car.height - 2);
    ctx.fill();
  }

  // Ground drop shadow
  ctx.fillStyle = "rgba(0, 0, 0, 0.38)";
  ctx.beginPath();
  ctx.roundRect(4, 7, car.width, car.height, 11);
  ctx.fill();

  // Steerable front wheels & fixed rear wheels
  drawWheel(-1, 18, 7, 17, car.wheelAngle);
  drawWheel(car.width + 1, 18, 7, 17, car.wheelAngle);
  drawWheel(-1, car.height - 19, 8, 19, 0);
  drawWheel(car.width + 1, car.height - 19, 8, 19, 0);

  // Main aerodynamic body
  const bodyGrad = ctx.createLinearGradient(0, 0, car.width, 0);
  bodyGrad.addColorStop(0, "#d84315");
  bodyGrad.addColorStop(0.5, "#ff5722");
  bodyGrad.addColorStop(1, "#bf360c");
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.roundRect(0, 0, car.width, car.height, [14, 14, 9, 9]);
  ctx.fill();

  // Side air intakes
  ctx.fillStyle = "#1f242d";
  ctx.fillRect(1, 36, 3, 20);
  ctx.fillRect(car.width - 4, 36, 3, 20);

  // Dual racing stripes
  ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
  ctx.fillRect(car.width / 2 - 5, 2, 3.5, car.height - 6);
  ctx.fillRect(car.width / 2 + 1.5, 2, 3.5, car.height - 6);

  // Front windshield with glass reflection
  ctx.fillStyle = "#111b27";
  ctx.beginPath();
  ctx.roundRect(7, 18, car.width - 14, 19, [8, 8, 3, 3]);
  ctx.fill();
  ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
  ctx.beginPath();
  ctx.moveTo(11, 20);
  ctx.lineTo(19, 20);
  ctx.lineTo(13, 34);
  ctx.lineTo(8, 34);
  ctx.closePath();
  ctx.fill();

  // Roof highlight
  ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
  ctx.beginPath();
  ctx.roundRect(10, 38, car.width - 20, 18, 4);
  ctx.fill();

  // Rear window
  ctx.fillStyle = "#111b27";
  ctx.beginPath();
  ctx.roundRect(8, car.height - 26, car.width - 16, 12, [3, 3, 5, 5]);
  ctx.fill();

  // Rear spoiler / wing
  ctx.fillStyle = "#181d26";
  ctx.beginPath();
  ctx.roundRect(-2, car.height - 10, car.width + 4, 6, 2);
  ctx.fill();
  ctx.fillStyle = "#ff7043";
  ctx.fillRect(0, car.height - 9, car.width, 2);

  // Headlights
  ctx.fillStyle = "#fff9c4";
  ctx.fillRect(6, 2, 9, 4);
  ctx.fillRect(car.width - 15, 2, 9, 4);

  // Brake lights (bright glow when braking)
  ctx.fillStyle = car.braking ? "#ff1744" : "#8e0000";
  ctx.fillRect(6, car.height - 3, 9, 3);
  ctx.fillRect(car.width - 15, car.height - 3, 9, 3);
  if (car.braking) {
    ctx.fillStyle = "rgba(255, 23, 68, 0.35)";
    ctx.beginPath();
    ctx.arc(10, car.height - 1, 9, 0, Math.PI * 2);
    ctx.arc(car.width - 10, car.height - 1, 9, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawSpeedLines() {
  if (!state.usingNitro || !state.running) return;
  ctx.save();
  ctx.strokeStyle = "rgba(255, 240, 180, 0.28)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 8; i++) {
    const x = i < 4
      ? 12 + Math.random() * (ROAD_LEFT - 18)
      : ROAD_RIGHT + 6 + Math.random() * (WIDTH - ROAD_RIGHT - 18);
    const y = Math.random() * HEIGHT;
    const len = 35 + Math.random() * 55;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + len);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCoolingZones() {
  for (const zone of coolingZones) {
    ctx.save();

    // Glowing cyan pad base
    const grad = ctx.createLinearGradient(0, zone.y, 0, zone.y + zone.height);
    grad.addColorStop(0, "rgba(0, 229, 255, 0.08)");
    grad.addColorStop(0.5, "rgba(0, 229, 255, 0.34)");
    grad.addColorStop(1, "rgba(0, 229, 255, 0.08)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(zone.x, zone.y, zone.width, zone.height, 10);
    ctx.fill();

    // Crisp neon border
    ctx.strokeStyle = "rgba(128, 240, 255, 0.78)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Forward chevron stripes
    const cx = zone.x + zone.width / 2;
    ctx.strokeStyle = "rgba(200, 252, 255, 0.75)";
    ctx.lineWidth = 3;
    for (let y = zone.y + 34; y < zone.y + zone.height - 20; y += 34) {
      ctx.beginPath();
      ctx.moveTo(cx - 18, y + 10);
      ctx.lineTo(cx, y - 4);
      ctx.lineTo(cx + 18, y + 10);
      ctx.stroke();
    }

    // Label
    ctx.fillStyle = "#e0f7fa";
    ctx.font = "800 11px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("COOL ZONE", cx, zone.y + zone.height - 16);

    ctx.restore();
  }
}

function drawObstacles() {
  for (const obs of obstacles) {
    ctx.save();
    ctx.globalAlpha = obs.hit ? 0.45 : 1;

    if (obs.type === "mover") {
      // Moving hazard slider with cyan/amber warning stripes
      ctx.fillStyle = "rgba(0, 0, 0, 0.38)";
      ctx.fillRect(obs.x + 3, obs.y + 5, obs.width, obs.height);

      ctx.fillStyle = "#ff1744";
      ctx.beginPath();
      ctx.roundRect(obs.x, obs.y, obs.width, obs.height, 6);
      ctx.fill();

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(obs.x + 10, obs.y + 7, obs.width - 20, 4);
      ctx.fillRect(obs.x + 10, obs.y + 15, obs.width - 20, 4);
    } else if (obs.type === "roadblock") {
      // Heavy yellow/black striped roadblock with blinking beacons
      ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
      ctx.fillRect(obs.x + 3, obs.y + 6, obs.width, obs.height);

      ctx.fillStyle = "#ffc107";
      ctx.beginPath();
      ctx.roundRect(obs.x, obs.y, obs.width, obs.height, 4);
      ctx.fill();

      ctx.fillStyle = "#18181b";
      for (let x = obs.x + 6; x < obs.x + obs.width - 8; x += 18) {
        ctx.fillRect(x, obs.y + 3, 9, obs.height - 6);
      }

      ctx.strokeStyle = "#111827";
      ctx.lineWidth = 2;
      ctx.strokeRect(obs.x, obs.y, obs.width, obs.height);

      // Blinking warning beacons
      const blink = Math.floor(performance.now() / 180) % 2 === 0;
      ctx.fillStyle = blink ? "#ff1744" : "#7f0000";
      ctx.beginPath();
      ctx.arc(obs.x + 9, obs.y + 5, 4, 0, Math.PI * 2);
      ctx.arc(obs.x + obs.width - 9, obs.y + 5, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (obs.type === "barrier") {
      // Shadow
      ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
      ctx.fillRect(obs.x + 3, obs.y + 5, obs.width, obs.height);

      // Orange & white striped road barrier
      ctx.fillStyle = "#ff5722";
      ctx.beginPath();
      ctx.roundRect(obs.x, obs.y, obs.width, obs.height, 4);
      ctx.fill();

      ctx.fillStyle = "#f8fafc";
      const stripeW = 12;
      for (let x = obs.x + 8; x < obs.x + obs.width - 8; x += stripeW * 2) {
        ctx.fillRect(x, obs.y + 3, Math.min(stripeW, obs.x + obs.width - x - 4), obs.height - 6);
      }

      ctx.strokeStyle = "#1f2937";
      ctx.lineWidth = 2;
      ctx.strokeRect(obs.x, obs.y, obs.width, obs.height);
    } else {
      // Traffic cone
      const cx = obs.x + obs.width / 2;
      const cy = obs.y + obs.height / 2;

      ctx.fillStyle = "#1f2937";
      ctx.beginPath();
      ctx.roundRect(obs.x + 2, obs.y + 2, obs.width - 4, obs.height - 4, 4);
      ctx.fill();

      ctx.fillStyle = "#ff6d00";
      ctx.beginPath();
      ctx.arc(cx, cy, 11, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(cx, cy, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#ff6d00";
      ctx.beginPath();
      ctx.arc(cx, cy, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}

function drawTwoStepIndicator() {
  if (!state.running) return;
  const label = state.overheated
    ? "STEP 2: COOL DOWN"
    : (state.inCoolingZone
      ? "STEP 2: COOLING"
      : (state.heat >= 70 ? "STEP 2: SEEK COOL ZONE" : "STEP 1: BOOST (SPACE)"));
  const bg = state.inCoolingZone
    ? "rgba(0, 150, 199, 0.85)"
    : (state.heat >= 70 ? "rgba(213, 0, 0, 0.85)" : "rgba(255, 87, 34, 0.82)");

  ctx.save();
  ctx.font = "800 11px 'Segoe UI', sans-serif";
  const textW = ctx.measureText(label).width;
  const boxW = textW + 22;
  const x = (WIDTH - boxW) / 2;
  const y = HEIGHT - 34;

  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(x, y, boxW, 22, 999);
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, WIDTH / 2, y + 11);
  ctx.restore();
}

function drawNitroItems() {
  for (const item of nitroItems) {
    if (item.collected) continue;
    const cx = item.x + item.size / 2;
    const cy = item.y + item.size / 2;
    const glowR = 17 + Math.sin(item.pulse) * 4;

    ctx.save();
    const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, glowR);
    glow.addColorStop(0, "rgba(255, 235, 59, 0.85)");
    glow.addColorStop(1, "rgba(255, 152, 0, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, glowR, 0, Math.PI * 2);
    ctx.fill();

    // Energy canister badge
    ctx.fillStyle = "#ff6f00";
    ctx.strokeStyle = "#fff59d";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Lightning bolt icon
    ctx.fillStyle = "#fffde7";
    ctx.beginPath();
    ctx.moveTo(cx + 2, cy - 8);
    ctx.lineTo(cx - 5, cy + 1);
    ctx.lineTo(cx, cy + 1);
    ctx.lineTo(cx - 2, cy + 8);
    ctx.lineTo(cx + 5, cy - 1);
    ctx.lineTo(cx, cy - 1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawPopups() {
  for (const p of popups) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.font = "800 13px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#0b0e17";
    ctx.fillText(p.text, p.x + 1, p.y + 1);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
    ctx.restore();
  }
}

function drawTrafficCars() {
  for (const car of trafficCars) {
    ctx.save();
    ctx.globalAlpha = car.hit ? 0.55 : 1;

    // Shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.beginPath();
    ctx.roundRect(car.x + 4, car.y + 6, car.width, car.height, 9);
    ctx.fill();

    // Wheels
    ctx.fillStyle = "#0e1116";
    ctx.fillRect(car.x - 3, car.y + 12, 5, 14);
    ctx.fillRect(car.x + car.width - 2, car.y + 12, 5, 14);
    ctx.fillRect(car.x - 3, car.y + car.height - 26, 5, 14);
    ctx.fillRect(car.x + car.width - 2, car.y + car.height - 26, 5, 14);

    // Body
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.roundRect(car.x, car.y, car.width, car.height, 10);
    ctx.fill();

    // Windows
    ctx.fillStyle = "#111b27";
    ctx.beginPath();
    ctx.roundRect(car.x + 6, car.y + 16, car.width - 12, 16, 4);
    ctx.roundRect(car.x + 7, car.y + car.height - 24, car.width - 14, 11, 3);
    ctx.fill();

    // Taillights
    ctx.fillStyle = "#ff1744";
    ctx.fillRect(car.x + 6, car.y + car.height - 3, 8, 3);
    ctx.fillRect(car.x + car.width - 14, car.y + car.height - 3, 8, 3);

    ctx.restore();
  }
}

function drawRoadConditionOverlay() {
  if (state.roadCondition === "DRY") return;

  ctx.save();
  if (state.roadCondition === "WET") {
    ctx.fillStyle = "rgba(41, 182, 246, 0.08)";
    ctx.fillRect(ROAD_LEFT, 0, ROAD_WIDTH, HEIGHT);
    ctx.strokeStyle = "rgba(179, 229, 252, 0.25)";
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 16; i++) {
      const rx = ROAD_LEFT + Math.random() * ROAD_WIDTH;
      const ry = Math.random() * HEIGHT;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 2, ry + 16);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = "rgba(128, 216, 255, 0.14)";
    ctx.fillRect(ROAD_LEFT, 0, ROAD_WIDTH, HEIGHT);
  }
  ctx.restore();
}

function drawConditionBadge() {
  if (!state.running) return;
  const label = `ROAD: ${state.roadCondition}`;
  const color = state.roadCondition === "ICY"
    ? "rgba(0, 145, 234, 0.85)"
    : (state.roadCondition === "WET" ? "rgba(2, 136, 209, 0.8)" : "rgba(46, 125, 50, 0.8)");

  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(12, 12, 92, 22, 6);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 10px 'Segoe UI', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, 58, 23);
  ctx.restore();
}

function drawRivalRacer() {
  if (rival.y < -120 || rival.y > HEIGHT + 120) return;

  ctx.save();
  ctx.translate(rival.x, rival.y);

  // Shadow
  ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
  ctx.beginPath();
  ctx.roundRect(4, 7, rival.width, rival.height, 11);
  ctx.fill();

  // Wheels
  ctx.fillStyle = "#0e1116";
  ctx.fillRect(-3, 12, 6, 16);
  ctx.fillRect(rival.width - 3, 12, 6, 16);
  ctx.fillRect(-3, rival.height - 28, 6, 17);
  ctx.fillRect(rival.width - 3, rival.height - 28, 6, 17);

  // Sleek dark-purple & gold rival body
  const bodyGrad = ctx.createLinearGradient(0, 0, rival.width, 0);
  bodyGrad.addColorStop(0, "#311b92");
  bodyGrad.addColorStop(0.5, "#651fff");
  bodyGrad.addColorStop(1, "#311b92");
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.roundRect(0, 0, rival.width, rival.height, [14, 14, 9, 9]);
  ctx.fill();

  // Gold center racing stripe
  ctx.fillStyle = "#ffd740";
  ctx.fillRect(rival.width / 2 - 2.5, 2, 5, rival.height - 6);

  // Windshield & rear glass
  ctx.fillStyle = "#111b27";
  ctx.beginPath();
  ctx.roundRect(7, 17, rival.width - 14, 18, [8, 8, 3, 3]);
  ctx.roundRect(8, rival.height - 25, rival.width - 16, 12, [3, 3, 5, 5]);
  ctx.fill();

  // Rear wing
  ctx.fillStyle = "#111827";
  ctx.fillRect(-2, rival.height - 9, rival.width + 4, 5);
  ctx.fillStyle = "#ffd740";
  ctx.fillRect(0, rival.height - 8, rival.width, 2);

  // Tag label above rival
  ctx.fillStyle = "rgba(17, 24, 39, 0.85)";
  ctx.beginPath();
  ctx.roundRect(rival.width / 2 - 22, -20, 44, 14, 4);
  ctx.fill();
  ctx.fillStyle = "#ffd740";
  ctx.font = "800 9px 'Segoe UI', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("RIVAL", rival.width / 2, -13);

  ctx.restore();
}

function render() {
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  ctx.save();
  if (state.usingNitro && state.running) {
    ctx.translate((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3);
  }
  drawRoad();
  drawRoadConditionOverlay();
  drawCoolingZones();
  drawNitroItems();
  drawObstacles();
  drawTrafficCars();
  drawRivalRacer();
  drawParticles();
  drawCar(player);
  drawScenery();
  drawStartGantry();
  drawSpeedLines();
  drawConditionBadge();
  drawTwoStepIndicator();
  drawPopups();
  ctx.restore();
}

function gameLoop(timestamp) {
  if (!state.running) return;

  const dt = Math.min(0.05, (timestamp - state.lastTime) / 1000);
  state.lastTime = timestamp;

  update(dt);
  render();

  requestAnimationFrame(gameLoop);
}

function init() {
  loadProgress();
  initScenery();
  bindEvents();
  updateLevelNav();
  render(); // Draw initial static frame behind start overlay
}

init();
