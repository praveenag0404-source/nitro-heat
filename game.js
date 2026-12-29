const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const speedDisplay = document.getElementById("speedDisplay");
const distanceDisplay = document.getElementById("distanceDisplay");
const nitroFill = document.getElementById("nitroFill");
const startOverlay = document.getElementById("startOverlay");
const startBtn = document.getElementById("startBtn");

// Logical canvas dimensions
const WIDTH = canvas.width;
const HEIGHT = canvas.height;

// Track geometry
const ROAD_LEFT = 60;
const ROAD_RIGHT = WIDTH - 60;
const ROAD_WIDTH = ROAD_RIGHT - ROAD_LEFT;
const LANE_COUNT = 3;
const LANE_WIDTH = ROAD_WIDTH / LANE_COUNT;

// Game state
const state = {
  running: false,
  speed: 0,
  baseMaxSpeed: 420,
  nitroMaxSpeed: 680,
  distance: 0,
  roadOffset: 0,
  nitro: 100,
  usingNitro: false,
  lastTime: 0,
};

// Player car
const player = {
  width: 44,
  height: 78,
  x: WIDTH / 2 - 22,
  y: HEIGHT - 130,
  steerSpeed: 320,
};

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

function bindEvents() {
  window.addEventListener("keydown", (event) => {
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

  startBtn.addEventListener("click", startGame);
}

function startGame() {
  state.running = true;
  state.speed = 180;
  state.distance = 0;
  state.nitro = 100;
  state.roadOffset = 0;
  player.x = WIDTH / 2 - player.width / 2;
  player.y = HEIGHT - 130;
  startOverlay.classList.add("hidden");
  state.lastTime = performance.now();
  requestAnimationFrame(gameLoop);
}

function update(dt) {
  const accelerating = keys.ArrowUp || keys.KeyW;
  const braking = keys.ArrowDown || keys.KeyS;
  const steeringLeft = keys.ArrowLeft || keys.KeyA;
  const steeringRight = keys.ArrowRight || keys.KeyD;

  // Nitro logic
  state.usingNitro = keys.Space && state.nitro > 0 && state.speed > 50;
  if (state.usingNitro) {
    state.nitro = Math.max(0, state.nitro - 38 * dt);
  } else {
    state.nitro = Math.min(100, state.nitro + 12 * dt);
  }

  // Speed logic
  const maxSpeed = state.usingNitro ? state.nitroMaxSpeed : state.baseMaxSpeed;
  if (accelerating || state.usingNitro) {
    const accel = state.usingNitro ? 520 : 280;
    state.speed = Math.min(maxSpeed, state.speed + accel * dt);
  } else if (braking) {
    state.speed = Math.max(0, state.speed - 420 * dt);
  } else {
    // Gentle coasting slowdown
    state.speed = Math.max(0, state.speed - 110 * dt);
  }

  // Smooth steering
  if (steeringLeft) {
    player.x -= player.steerSpeed * dt;
  }
  if (steeringRight) {
    player.x += player.steerSpeed * dt;
  }

  // Keep player within road boundaries
  const minX = ROAD_LEFT + 6;
  const maxX = ROAD_RIGHT - player.width - 6;
  player.x = Math.max(minX, Math.min(maxX, player.x));

  // Scroll road and track distance
  state.roadOffset = (state.roadOffset + state.speed * dt) % 80;
  state.distance += (state.speed * dt) / 10;

  // Update HUD
  speedDisplay.innerHTML = `${Math.round(state.speed * 0.4)} <small>KM/H</small>`;
  distanceDisplay.innerHTML = `${Math.floor(state.distance)} <small>M</small>`;
  nitroFill.style.width = `${state.nitro}%`;
}

function drawRoad() {
  // Grass shoulders
  ctx.fillStyle = "#16241a";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Asphalt road
  ctx.fillStyle = "#242833";
  ctx.fillRect(ROAD_LEFT, 0, ROAD_WIDTH, HEIGHT);

  // Rumble strips (left & right curbs)
  const stripeHeight = 40;
  for (let y = -stripeHeight * 2 + state.roadOffset; y < HEIGHT; y += stripeHeight) {
    const isRed = Math.floor((y - state.roadOffset) / stripeHeight) % 2 === 0;
    ctx.fillStyle = isRed ? "#d63b2f" : "#eef2f7";
    ctx.fillRect(ROAD_LEFT - 10, y, 10, stripeHeight);
    ctx.fillRect(ROAD_RIGHT, y, 10, stripeHeight);
  }

  // Dashed lane dividers
  ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
  const dashHeight = 42;
  const dashGap = 38;
  const pattern = dashHeight + dashGap;

  for (let lane = 1; lane < LANE_COUNT; lane++) {
    const laneX = ROAD_LEFT + lane * LANE_WIDTH - 2;
    for (let y = -pattern + state.roadOffset; y < HEIGHT; y += pattern) {
      ctx.fillRect(laneX, y, 4, dashHeight);
    }
  }
}

function drawCar(car) {
  ctx.save();
  ctx.translate(car.x, car.y);

  // Nitro flame effect
  if (state.usingNitro && state.running) {
    const flameHeight = 16 + Math.random() * 14;
    ctx.fillStyle = "#ff9800";
    ctx.beginPath();
    ctx.moveTo(10, car.height - 2);
    ctx.lineTo(18, car.height + flameHeight);
    ctx.lineTo(26, car.height - 2);
    ctx.moveTo(car.width - 26, car.height - 2);
    ctx.lineTo(car.width - 18, car.height + flameHeight);
    ctx.lineTo(car.width - 10, car.height - 2);
    ctx.fill();
  }

  // Shadow
  ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
  ctx.fillRect(4, 6, car.width, car.height);

  // Wheels
  ctx.fillStyle = "#0e1116";
  ctx.fillRect(-4, 10, 6, 16);
  ctx.fillRect(car.width - 2, 10, 6, 16);
  ctx.fillRect(-4, car.height - 26, 6, 16);
  ctx.fillRect(car.width - 2, car.height - 26, 6, 16);

  // Body
  ctx.fillStyle = "#ff5722";
  ctx.beginPath();
  ctx.roundRect(0, 0, car.width, car.height, 8);
  ctx.fill();

  // Windshield
  ctx.fillStyle = "#1b2838";
  ctx.beginPath();
  ctx.roundRect(7, 16, car.width - 14, 18, 4);
  ctx.fill();

  // Rear window
  ctx.fillStyle = "#1b2838";
  ctx.beginPath();
  ctx.roundRect(8, car.height - 22, car.width - 16, 11, 3);
  ctx.fill();

  // Racing stripe
  ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
  ctx.fillRect(car.width / 2 - 3, 2, 6, car.height - 4);

  // Headlights
  ctx.fillStyle = "#fff59d";
  ctx.fillRect(6, 2, 8, 4);
  ctx.fillRect(car.width - 14, 2, 8, 4);

  ctx.restore();
}

function render() {
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  drawRoad();
  drawCar(player);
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
  bindEvents();
  render(); // Draw initial static frame behind start overlay
}

init();
