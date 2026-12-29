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
  distance: 0,
  roadOffset: 0,
  gantryY: 160,
  nitro: 100,
  usingNitro: false,
  lastTime: 0,
};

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
  state.gantryY = 160;
  player.x = WIDTH / 2 - player.width / 2;
  player.y = HEIGHT - 130;
  initScenery();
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
  const minX = ROAD_LEFT + 8;
  const maxX = ROAD_RIGHT - player.width - 8;
  player.x = Math.max(minX, Math.min(maxX, player.x));

  // Scroll road, scenery, specks, and start gantry
  const scroll = state.speed * dt;
  state.roadOffset = (state.roadOffset + scroll) % 80;
  state.distance += scroll / 10;
  if (state.gantryY < HEIGHT + 140) {
    state.gantryY += scroll;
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

  // Update HUD
  speedDisplay.innerHTML = `${Math.round(state.speed * 0.4)} <small>KM/H</small>`;
  distanceDisplay.innerHTML = `${Math.floor(state.distance)} <small>M</small>`;
  nitroFill.style.width = `${state.nitro}%`;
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
  drawScenery();
  drawStartGantry();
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
  initScenery();
  bindEvents();
  render(); // Draw initial static frame behind start overlay
}

init();
