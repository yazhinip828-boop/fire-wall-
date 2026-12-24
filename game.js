(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  // Logical screen dimensions and coordinate system:
  // Origin (0, 0) is top-left; +x goes right, +y goes down.
  const SCREEN_WIDTH = 960;
  const SCREEN_HEIGHT = 540;
  const HUD_HEIGHT = 48;

  canvas.width = SCREEN_WIDTH;
  canvas.height = SCREEN_HEIGHT;

  const keys = new Set();

  window.addEventListener("keydown", (e) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
      e.preventDefault();
    }
    keys.add(e.code);

    if (e.code === "KeyR" && (state.status === "gameover" || state.status === "victory")) {
      startNewGame();
    } else if (e.code === "Space" && state.status === "level_complete") {
      nextLevel();
    }
  });

  window.addEventListener("keyup", (e) => {
    keys.delete(e.code);
  });

  const LEVELS = [
    {
      timeLimit: 45,
      playerStart: { x: 80, y: 294 },
      obstacles: [
        { x: 260, y: 140, w: 36, h: 220 },
        { x: 470, y: 220, w: 180, h: 36 },
        { x: 680, y: 110, w: 36, h: 200 }
      ],
      hazards: [
        { x: 350, y: 380, w: 90, h: 40 },
        { x: 760, y: 350, w: 80, h: 40 }
      ],
      targets: [
        { x: 180, y: 120, r: 12 },
        { x: 410, y: 130, r: 12 },
        { x: 560, y: 360, r: 12 },
        { x: 840, y: 130, r: 12 },
        { x: 860, y: 450, r: 12 }
      ],
      creatures: [
        { x: 360, y: 240, r: 16, vx: 125, vy: 95 },
        { x: 760, y: 230, r: 16, vx: -110, vy: 130 }
      ]
    },
    {
      timeLimit: 55,
      playerStart: { x: 70, y: 470 },
      obstacles: [
        { x: 200, y: 100, w: 34, h: 320 },
        { x: 390, y: 160, w: 34, h: 320 },
        { x: 580, y: 100, w: 34, h: 320 },
        { x: 760, y: 180, w: 34, h: 280 }
      ],
      hazards: [
        { x: 265, y: 260, w: 90, h: 34 },
        { x: 455, y: 150, w: 90, h: 34 },
        { x: 645, y: 350, w: 90, h: 34 }
      ],
      targets: [
        { x: 130, y: 120, r: 12 },
        { x: 310, y: 450, r: 12 },
        { x: 500, y: 310, r: 12 },
        { x: 690, y: 130, r: 12 },
        { x: 870, y: 120, r: 12 },
        { x: 870, y: 460, r: 12 }
      ],
      creatures: [
        { x: 300, y: 140, r: 16, vx: 140, vy: 115 },
        { x: 500, y: 420, r: 16, vx: -145, vy: -110 },
        { x: 840, y: 290, r: 16, vx: 120, vy: -150 }
      ]
    }
  ];

  const state = {
    levelIndex: 0,
    score: 0,
    lives: 3,
    timeLeft: 0,
    status: "playing", // "playing" | "level_complete" | "gameover" | "victory"
    invulnTimer: 0,
    player: {
      x: 80,
      y: 294,
      r: 15,
      vx: 0,
      vy: 0,
      speed: 260,
      accel: 1800,
      friction: 1400
    },
    obstacles: [],
    hazards: [],
    targets: [],
    creatures: []
  };

  function loadLevel(index) {
    const template = LEVELS[index];
    state.levelIndex = index;
    state.timeLeft = template.timeLimit;
    state.status = "playing";
    state.invulnTimer = 0;

    state.player.x = template.playerStart.x;
    state.player.y = template.playerStart.y;
    state.player.vx = 0;
    state.player.vy = 0;

    state.obstacles = template.obstacles.map((o) => ({ ...o }));
    state.hazards = template.hazards.map((h) => ({ ...h }));
    state.targets = template.targets.map((t) => ({ ...t, collected: false }));
    state.creatures = template.creatures.map((c) => ({ ...c }));
  }

  function startNewGame() {
    state.score = 0;
    state.lives = 3;
    loadLevel(0);
  }

  function nextLevel() {
    if (state.levelIndex + 1 < LEVELS.length) {
      loadLevel(state.levelIndex + 1);
    } else {
      state.status = "victory";
    }
  }

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function resolveCircleRect(circle, rect) {
    const closestX = clamp(circle.x, rect.x, rect.x + rect.w);
    const closestY = clamp(circle.y, rect.y, rect.y + rect.h);
    const dx = circle.x - closestX;
    const dy = circle.y - closestY;
    const distSq = dx * dx + dy * dy;

    if (distSq >= circle.r * circle.r) return false;

    const dist = Math.sqrt(distSq);
    if (dist === 0) {
      circle.y = rect.y - circle.r;
      return true;
    }

    const overlap = circle.r - dist;
    circle.x += (dx / dist) * overlap;
    circle.y += (dy / dist) * overlap;
    return true;
  }

  function circleIntersectsRect(circle, rect) {
    const closestX = clamp(circle.x, rect.x, rect.x + rect.w);
    const closestY = clamp(circle.y, rect.y, rect.y + rect.h);
    const dx = circle.x - closestX;
    const dy = circle.y - closestY;
    return dx * dx + dy * dy < circle.r * circle.r;
  }

  function circlesOverlap(a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    const rSum = a.r + b.r;
    return dx * dx + dy * dy < rSum * rSum;
  }

  function updatePlayer(dt) {
    const p = state.player;
    let ix = 0;
    let iy = 0;

    if (keys.has("ArrowLeft") || keys.has("KeyA")) ix -= 1;
    if (keys.has("ArrowRight") || keys.has("KeyD")) ix += 1;
    if (keys.has("ArrowUp") || keys.has("KeyW")) iy -= 1;
    if (keys.has("ArrowDown") || keys.has("KeyS")) iy += 1;

    if (ix !== 0 || iy !== 0) {
      const len = Math.hypot(ix, iy);
      ix /= len;
      iy /= len;
      p.vx += ix * p.accel * dt;
      p.vy += iy * p.accel * dt;

      const speed = Math.hypot(p.vx, p.vy);
      if (speed > p.speed) {
        p.vx = (p.vx / speed) * p.speed;
        p.vy = (p.vy / speed) * p.speed;
      }
    } else {
      // Smooth stopping via friction when no movement keys are held
      const speed = Math.hypot(p.vx, p.vy);
      if (speed > 0) {
        const drop = p.friction * dt;
        const newSpeed = Math.max(0, speed - drop);
        p.vx = (p.vx / speed) * newSpeed;
        p.vy = (p.vy / speed) * newSpeed;
      }
    }

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    p.x = clamp(p.x, p.r, SCREEN_WIDTH - p.r);
    p.y = clamp(p.y, HUD_HEIGHT + p.r, SCREEN_HEIGHT - p.r);

    for (const obs of state.obstacles) {
      resolveCircleRect(p, obs);
    }
  }

  function updateCreatures(dt) {
    for (const c of state.creatures) {
      c.x += c.vx * dt;
      if (c.x - c.r < 0) {
        c.x = c.r;
        c.vx *= -1;
      } else if (c.x + c.r > SCREEN_WIDTH) {
        c.x = SCREEN_WIDTH - c.r;
        c.vx *= -1;
      }
      for (const obs of state.obstacles) {
        if (resolveCircleRect(c, obs)) {
          c.vx *= -1;
        }
      }

      c.y += c.vy * dt;
      if (c.y - c.r < HUD_HEIGHT) {
        c.y = HUD_HEIGHT + c.r;
        c.vy *= -1;
      } else if (c.y + c.r > SCREEN_HEIGHT) {
        c.y = SCREEN_HEIGHT - c.r;
        c.vy *= -1;
      }
      for (const obs of state.obstacles) {
        if (resolveCircleRect(c, obs)) {
          c.vy *= -1;
        }
      }
    }
  }

  function damagePlayer() {
    if (state.invulnTimer > 0 || state.status !== "playing") return;
    state.lives -= 1;
    state.invulnTimer = 1.2;

    if (state.lives <= 0) {
      state.status = "gameover";
    } else {
      const start = LEVELS[state.levelIndex].playerStart;
      state.player.x = start.x;
      state.player.y = start.y;
      state.player.vx = 0;
      state.player.vy = 0;
    }
  }

  function update(dt) {
    if (state.status !== "playing") return;

    if (state.invulnTimer > 0) {
      state.invulnTimer = Math.max(0, state.invulnTimer - dt);
    }

    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      state.status = "gameover";
      return;
    }

    updatePlayer(dt);
    updateCreatures(dt);

    // Target collection
    for (const t of state.targets) {
      if (!t.collected && circlesOverlap(state.player, t)) {
        t.collected = true;
        state.score += 100;
      }
    }

    // Hazard & creature collisions
    for (const h of state.hazards) {
      if (circleIntersectsRect(state.player, h)) {
        damagePlayer();
      }
    }
    for (const c of state.creatures) {
      if (circlesOverlap(state.player, c)) {
        damagePlayer();
      }
    }

    // Level completion
    if (state.targets.every((t) => t.collected)) {
      state.score += Math.ceil(state.timeLeft) * 10;
      if (state.levelIndex + 1 < LEVELS.length) {
        state.status = "level_complete";
      } else {
        state.status = "victory";
      }
    }
  }

  function renderHUD() {
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, SCREEN_WIDTH, HUD_HEIGHT);
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, HUD_HEIGHT);
    ctx.lineTo(SCREEN_WIDTH, HUD_HEIGHT);
    ctx.stroke();

    ctx.fillStyle = "#f8fafc";
    ctx.font = "600 18px system-ui, sans-serif";
    ctx.textBaseline = "middle";

    const remaining = state.targets.filter((t) => !t.collected).length;
    ctx.textAlign = "left";
    ctx.fillText(`Level ${state.levelIndex + 1}/${LEVELS.length}`, 20, HUD_HEIGHT / 2);
    ctx.fillText(`Score: ${state.score}`, 150, HUD_HEIGHT / 2);
    ctx.fillText(`Targets Left: ${remaining}`, 300, HUD_HEIGHT / 2);

    ctx.textAlign = "right";
    ctx.fillText(`Lives: ${state.lives}`, SCREEN_WIDTH - 150, HUD_HEIGHT / 2);
    ctx.fillStyle = state.timeLeft <= 10 ? "#f87171" : "#38bdf8";
    ctx.fillText(`Time: ${Math.ceil(state.timeLeft)}s`, SCREEN_WIDTH - 20, HUD_HEIGHT / 2);
  }

  function renderOverlay(title, subtitle) {
    ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
    ctx.fillRect(0, HUD_HEIGHT, SCREEN_WIDTH, SCREEN_HEIGHT - HUD_HEIGHT);

    ctx.fillStyle = "#f8fafc";
    ctx.textAlign = "center";
    ctx.font = "700 40px system-ui, sans-serif";
    ctx.fillText(title, SCREEN_WIDTH / 2, SCREEN_HEIGHT / 2 - 16);

    ctx.fillStyle = "#cbd5e1";
    ctx.font = "500 20px system-ui, sans-serif";
    ctx.fillText(subtitle, SCREEN_WIDTH / 2, SCREEN_HEIGHT / 2 + 28);
  }

  function render() {
    ctx.clearRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);

    // Arena background
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(0, HUD_HEIGHT, SCREEN_WIDTH, SCREEN_HEIGHT - HUD_HEIGHT);

    // Hazards
    ctx.fillStyle = "#dc2626";
    for (const h of state.hazards) {
      ctx.fillRect(h.x, h.y, h.w, h.h);
    }

    // Obstacles
    ctx.fillStyle = "#475569";
    for (const obs of state.obstacles) {
      ctx.fillRect(obs.x, obs.y, obs.w, obs.h);
    }

    // Targets
    for (const t of state.targets) {
      if (t.collected) continue;
      ctx.fillStyle = "#facc15";
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Creatures
    ctx.fillStyle = "#a855f7";
    for (const c of state.creatures) {
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player (blink while invulnerable)
    if (state.invulnTimer === 0 || Math.floor(state.invulnTimer * 12) % 2 === 0) {
      ctx.fillStyle = "#38bdf8";
      ctx.beginPath();
      ctx.arc(state.player.x, state.player.y, state.player.r, 0, Math.PI * 2);
      ctx.fill();
    }

    renderHUD();

    if (state.status === "level_complete") {
      renderOverlay("Level Complete!", "Press Space to continue");
    } else if (state.status === "gameover") {
      renderOverlay("Game Over", `Final Score: ${state.score} — Press R to restart`);
    } else if (state.status === "victory") {
      renderOverlay("You Win!", `Final Score: ${state.score} — Press R to play again`);
    }
  }

  let lastTime = performance.now();
  function gameLoop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    update(dt);
    render();
    requestAnimationFrame(gameLoop);
  }

  startNewGame();
  requestAnimationFrame(gameLoop);
})();
