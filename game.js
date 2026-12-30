
"use strict";

// ============================================================
// PIXEL HEIST - OPERATION NINEFOLD
// Corrected and stabilized JavaScript
// ============================================================

const canvas = document.getElementById("gameCanvas");

if (!canvas) {
    throw new Error('Required canvas element "#gameCanvas" was not found.');
}

const ctx = canvas.getContext("2d");

if (!ctx) {
    throw new Error("Your browser does not support the required 2D canvas context.");
}

const W = canvas.width;
const H = canvas.height;

if (!W || !H) {
    throw new Error("The game canvas must have a non-zero width and height.");
}

ctx.imageSmoothingEnabled = false;

const $ = id => document.getElementById(id);

const requiredElements = [
    "timer", "lives", "fragmentCount", "fragmentProgress",
    "score", "detectionText", "detectionProgress",
    "startScreen", "pauseScreen", "hackScreen", "resultScreen",
    "interactionPrompt", "toast", "missionStatus",
    "hackAttempts", "hackSequenceLength", "hackStatus",
    "resultIcon", "resultEyebrow", "resultTitle",
    "resultMessage", "finalScore", "finalFragments", "finalTime",
    "startButton", "retryButton", "resumeButton",
    "pauseRestartButton", "cancelHackButton", "soundButton"
];

requiredElements.forEach(id => {
    if (!$(id)) {
        throw new Error(`Required HTML element "#${id}" was not found.`);
    }
});

const COLORS = {
    floor: "#0b1727",
    floor2: "#0d1c2f",
    wall: "#1b3048",
    wallEdge: "#31516d",
    blue: "#39a9ff",
    cyan: "#5deaff",
    red: "#ff526e",
    green: "#52f5b2",
    purple: "#b78aff",
    white: "#eaf5ff"
};

const ui = {
    timer: $("timer"),
    lives: $("lives"),
    fragmentCount: $("fragmentCount"),
    fragmentProgress: $("fragmentProgress"),
    score: $("score"),
    detectionText: $("detectionText"),
    detectionProgress: $("detectionProgress"),
    startScreen: $("startScreen"),
    pauseScreen: $("pauseScreen"),
    hackScreen: $("hackScreen"),
    resultScreen: $("resultScreen"),
    interactionPrompt: $("interactionPrompt"),
    toast: $("toast"),
    missionStatus: $("missionStatus")
};

let state = "menu";
let lastTime = 0;
let elapsed = 0;
let timeLeft = 60;
let score = 0;
let lives = 6;
let fragmentsCollected = 0;
let detection = 0;
let overloaded = false;
let vaultOpen = false;
let artifactTaken = false;
let soundEnabled = true;
let toastTimeout = null;
let shake = 0;
let flash = 0;
let frame = 0;

let keys = {};
let particles = [];
let floatingTexts = [];

let audioContext = null;

const player = {
    x: 75,
    y: 75,
    w: 20,
    h: 25,
    speed: 150,
    dx: 0,
    dy: 0,
    facing: 1,
    moving: false,
    dashTime: 0,
    dashCooldown: 0,
    empCooldown: 0,
    empCharges: 2,
    invulnerable: 0,
    walkFrame: 0
};

const fragments = [
    { x: 175, y: 100, collected: false },
    { x: 370, y: 90, collected: false },
    { x: 650, y: 105, collected: false },
    { x: 865, y: 235, collected: false },
    { x: 680, y: 300, collected: false },
    { x: 475, y: 300, collected: false },
    { x: 260, y: 390, collected: false },
    { x: 110, y: 500, collected: false },
    { x: 710, y: 490, collected: false }
];

const walls = [
    { x: 285, y: 45, w: 18, h: 125 },
    { x: 475, y: 45, w: 18, h: 105 },
    { x: 700, y: 45, w: 18, h: 110 },

    { x: 150, y: 210, w: 150, h: 18, moving: { axis: "x", distance: 42, rate: 0.75, phase: 0.4 } },
    { x: 390, y: 190, w: 18, h: 115 },
    { x: 560, y: 205, w: 155, h: 18, moving: { axis: "y", distance: 34, rate: 0.85, phase: 2.1 } },
    { x: 825, y: 300, w: 90, h: 18 },

    { x: 330, y: 365, w: 18, h: 135 },
    { x: 505, y: 395, w: 150, h: 18, moving: { axis: "x", distance: 36, rate: 0.7, phase: 1.6 } },
    { x: 745, y: 395, w: 18, h: 105 },
    { x: 170, y: 455, w: 100, h: 18, moving: { axis: "y", distance: 28, rate: 0.9, phase: 3.2 } }
];

const lasers = [
    { x: 315, y: 230, w: 65, h: 5, phase: 0.2, active: true, empUntil: 0 },
    { x: 430, y: 160, w: 115, h: 5, phase: 1.7, active: true, empUntil: 0 },
    { x: 735, y: 260, w: 90, h: 5, phase: 2.6, active: true, empUntil: 0 },
    { x: 365, y: 490, w: 125, h: 5, phase: 3.4, active: true, empUntil: 0 },
    { x: 550, y: 345, w: 5, h: 55, phase: 4.3, active: true, empUntil: 0 }
];

const doors = [
    { x: 485, y: 245, w: 12, h: 80, phase: 0.5, open: false },
    { x: 735, y: 440, w: 12, h: 80, phase: 2.5, open: false },
    { x: 125, y: 285, w: 85, h: 12, phase: 4.5, open: false }
];

const cameras = [
    { x: 205, y: 65, angle: Math.PI / 2, range: 170, baseRange: 170, sweep: 0.7, base: Math.PI / 2, phase: 0, empUntil: 0 },
    { x: 580, y: 65, angle: Math.PI / 2, range: 180, baseRange: 180, sweep: 0.8, base: Math.PI / 2, phase: 2, empUntil: 0 },
    { x: 875, y: 170, angle: Math.PI, range: 155, baseRange: 155, sweep: 0.65, base: Math.PI, phase: 4, empUntil: 0 }
];

const drones = [
    {
        x: 450, y: 100, homeX: 450, homeY: 100,
        angle: 0, patrol: 0, speed: 62, stun: 0,
        alert: false, radius: 11
    },
    {
        x: 800, y: 350, homeX: 800, homeY: 350,
        angle: 1, patrol: 0, speed: 58, stun: 0,
        alert: false, radius: 11
    },
    {
        x: 230, y: 330, homeX: 230, homeY: 330,
        angle: 2, patrol: 0, speed: 55, stun: 0,
        alert: false, radius: 11
    }
];

const borderTurret = {
    x: W - 48,
    y: H / 2,
    cooldown: 1.25,
    fireInterval: 2.25
};

let enemyBullets = [];

const terminal = { x: 825, y: 105, radius: 27 };
const vault = { x: 825, y: 175, radius: 30 };
const artifact = { x: 825, y: 175 };
const extraction = { x: 75, y: 525, radius: 31 };

let hackSequence = [];
let hackInput = [];
let hackAttempts = 3;
let hackLocked = false;
let hackTimers = [];
let pendingHackRetry = null;

// ============================================================
// AUDIO
// ============================================================

function playTone(frequency = 440, duration = 0.08, type = "square", volume = 0.035) {
    if (!soundEnabled) return;

    try {
        const AudioConstructor = window.AudioContext || window.webkitAudioContext;

        if (!AudioConstructor) return;

        audioContext = audioContext || new AudioConstructor();

        if (audioContext.state === "suspended") {
            audioContext.resume().catch(() => {});
        }

        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();

        oscillator.type = type;
        oscillator.frequency.setValueAtTime(frequency, audioContext.currentTime);

        gain.gain.setValueAtTime(volume, audioContext.currentTime);
        gain.gain.exponentialRampToValueAtTime(
            0.001,
            audioContext.currentTime + duration
        );

        oscillator.connect(gain);
        gain.connect(audioContext.destination);

        oscillator.start();
        oscillator.stop(audioContext.currentTime + duration);
    } catch (error) {
        // Audio is optional.
    }
}

function playCollectSound() {
    playTone(660, 0.07);
    setTimeout(() => playTone(880, 0.1), 65);
}

function playDamageSound() {
    playTone(150, 0.2, "sawtooth", 0.06);
}

function playHackSuccess() {
    [440, 554, 659, 880].forEach((note, i) => {
        setTimeout(() => playTone(note, 0.16, "sine", 0.04), i * 100);
    });
}

// ============================================================
// UTILITIES
// ============================================================

function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

function distance(x1, y1, x2, y2) {
    return Math.hypot(x2 - x1, y2 - y1);
}

function random(min, max) {
    return Math.random() * (max - min) + min;
}

function difficultyScale() {
    return 1 + clamp(elapsed / 60, 0, 1) * 0.65;
}

function rectsOverlap(a, b) {
    return (
        a.x < b.x + b.w &&
        a.x + a.w > b.x &&
        a.y < b.y + b.h &&
        a.y + a.h > b.y
    );
}

function circleRect(cx, cy, radius, rect) {
    const nearestX = clamp(cx, rect.x, rect.x + rect.w);
    const nearestY = clamp(cy, rect.y, rect.y + rect.h);
    return distance(cx, cy, nearestX, nearestY) < radius;
}

function playerRect() {
    return {
        x: player.x - player.w / 2,
        y: player.y - player.h / 2,
        w: player.w,
        h: player.h
    };
}

function showToast(message, duration = 1800) {
    ui.toast.textContent = message;
    ui.toast.classList.add("show");

    clearTimeout(toastTimeout);

    toastTimeout = setTimeout(() => {
        ui.toast.classList.remove("show");
    }, duration);
}

function addParticles(x, y, color, amount = 12, speed = 100) {
    for (let i = 0; i < amount; i++) {
        const angle = Math.random() * Math.PI * 2;
        const velocity = random(speed * 0.3, speed);

        particles.push({
            x,
            y,
            vx: Math.cos(angle) * velocity,
            vy: Math.sin(angle) * velocity,
            life: random(0.25, 0.65),
            maxLife: 0.65,
            size: random(2, 4),
            color
        });
    }
}

function addFloatingText(x, y, text, color = COLORS.cyan) {
    floatingTexts.push({
        x,
        y,
        text,
        color,
        life: 1,
        maxLife: 1
    });
}

function near(x, y, radius) {
    return distance(player.x, player.y, x, y) < radius;
}

function updateScore(amount) {
    score = Math.max(0, score + amount);
    ui.score.textContent = String(score).padStart(6, "0");
}

function isDoorBlocking() {
    return doors.filter(door => !door.open);
}

function allObstacles() {
    return [...walls, ...isDoorBlocking()];
}

function collidesWithObstacle(x, y) {
    const rect = {
        x: x - player.w / 2,
        y: y - player.h / 2,
        w: player.w,
        h: player.h
    };

    return allObstacles().some(obstacle => rectsOverlap(rect, obstacle));
}

function movePlayer(dx, dy) {
    const nextX = clamp(player.x + dx, 48, W - 48);

    if (!collidesWithObstacle(nextX, player.y)) {
        player.x = nextX;
    }

    const nextY = clamp(player.y + dy, 55, H - 45);

    if (!collidesWithObstacle(player.x, nextY)) {
        player.y = nextY;
    }
}

// ============================================================
// GAME INITIALIZATION
// ============================================================

function updateMovingWalls() {
    const playerBounds = playerRect();
    const ramp = difficultyScale();

    walls.forEach(wall => {
        if (!wall.moving) return;

        if (wall.baseX === undefined) {
            wall.baseX = wall.x;
            wall.baseY = wall.y;
        }

        const motion = wall.moving;
        const offset =
            Math.sin(elapsed * motion.rate * ramp + motion.phase) *
            motion.distance;

        const nextX = motion.axis === "x" ? wall.baseX + offset : wall.baseX;
        const nextY = motion.axis === "y" ? wall.baseY + offset : wall.baseY;

        const candidate = {
            x: nextX,
            y: nextY,
            w: wall.w,
            h: wall.h
        };

        if (!rectsOverlap(playerBounds, candidate)) {
            wall.x = nextX;
            wall.y = nextY;
        }
    });
}

function clearAllTransientTimers() {
    clearTimeout(toastTimeout);
    toastTimeout = null;

    clearHackTimers();

    if (pendingHackRetry !== null) {
        clearTimeout(pendingHackRetry);
        pendingHackRetry = null;
    }
}

function resetGame() {
    clearAllTransientTimers();

    elapsed = 0;
    timeLeft = 60;
    score = 0;
    lives = 6;
    fragmentsCollected = 0;
    detection = 0;

    overloaded = false;
    vaultOpen = false;
    artifactTaken = false;

    shake = 0;
    flash = 0;
    frame = 0;

    particles = [];
    floatingTexts = [];
    enemyBullets = [];
    keys = {};

    borderTurret.cooldown = 1.25;
    borderTurret.fireInterval = 2.25;

    walls.forEach(wall => {
        if (wall.moving) {
            wall.baseX = wall.baseX ?? wall.x;
            wall.baseY = wall.baseY ?? wall.y;
            wall.x = wall.baseX;
            wall.y = wall.baseY;
        }
    });

    player.x = 75;
    player.y = 75;
    player.dx = 0;
    player.dy = 0;
    player.facing = 1;
    player.moving = false;
    player.dashTime = 0;
    player.dashCooldown = 0;
    player.empCooldown = 0;
    player.empCharges = 2;
    player.invulnerable = 0;
    player.walkFrame = 0;

    fragments.forEach(fragment => {
        fragment.collected = false;
    });

    lasers.forEach(laser => {
        laser.active = true;
        laser.empUntil = 0;
    });

    doors.forEach(door => {
        door.open = false;
    });

    drones.forEach((drone, i) => {
        drone.x = drone.homeX;
        drone.y = drone.homeY;
        drone.angle = 0;
        drone.stun = 0;
        drone.alert = false;
        drone.patrol = i * 1.8;
    });

    cameras.forEach(camera => {
        camera.angle = camera.base;
        camera.range = camera.baseRange;
        camera.empUntil = 0;
    });

    hackSequence = [];
    hackInput = [];
    hackAttempts = 3;
    hackLocked = false;

    ui.missionStatus.textContent = "INFILTRATION IN PROGRESS";

    ui.startScreen.classList.add("hidden");
    ui.pauseScreen.classList.add("hidden");
    ui.hackScreen.classList.add("hidden");
    ui.resultScreen.classList.add("hidden");
    ui.interactionPrompt.classList.add("hidden");

    updateHUD();
}

function startGame() {
    resetGame();

    state = "playing";
    lastTime = performance.now();

    playTone(520, 0.1);
    showToast("HEIST INITIATED // GOOD LUCK", 2000);
}

function pauseGame() {
    if (state === "playing") {
        state = "paused";
        keys = {};

        ui.pauseScreen.classList.remove("hidden");
        ui.missionStatus.textContent = "MISSION PAUSED";
    } else if (state === "paused") {
        state = "playing";
        keys = {};

        ui.pauseScreen.classList.add("hidden");
        ui.missionStatus.textContent = "INFILTRATION IN PROGRESS";

        lastTime = performance.now();
    }
}

// ============================================================
// PLAYER MOVEMENT
// ============================================================

function updatePlayer(dt) {
    let mx = 0;
    let my = 0;

    if (keys["w"] || keys["arrowup"]) my -= 1;
    if (keys["s"] || keys["arrowdown"]) my += 1;
    if (keys["a"] || keys["arrowleft"]) mx -= 1;
    if (keys["d"] || keys["arrowright"]) mx += 1;

    const length = Math.hypot(mx, my);

    if (length > 0) {
        mx /= length;
        my /= length;

        player.moving = true;

        if (mx !== 0) {
            player.facing = mx > 0 ? 1 : -1;
        }

        player.walkFrame += dt * 10;
    } else {
        player.moving = false;
    }

    player.dashCooldown = Math.max(0, player.dashCooldown - dt);
    player.empCooldown = Math.max(0, player.empCooldown - dt);
    player.invulnerable = Math.max(0, player.invulnerable - dt);
    player.dashTime = Math.max(0, player.dashTime - dt);

    const speed = player.dashTime > 0 ? 390 : player.speed;

    if (player.moving) {
        movePlayer(mx * speed * dt, my * speed * dt);
    }
}

function dash() {
    if (state !== "playing" || player.dashCooldown > 0) return;

    let dx = 0;
    let dy = 0;

    if (keys["w"] || keys["arrowup"]) dy -= 1;
    if (keys["s"] || keys["arrowdown"]) dy += 1;
    if (keys["a"] || keys["arrowleft"]) dx -= 1;
    if (keys["d"] || keys["arrowright"]) dx += 1;

    if (dx === 0 && dy === 0) {
        dx = player.facing;
    }

    const len = Math.hypot(dx, dy);

    dx /= len;
    dy /= len;

    player.dx = dx;
    player.dy = dy;
    player.dashTime = 0.18;
    player.dashCooldown = 1.5;
    player.invulnerable = Math.max(player.invulnerable, 0.22);

    addParticles(player.x, player.y, COLORS.cyan, 9, 90);
    playTone(260, 0.1, "sawtooth");
}

function useEMP() {
    if (state !== "playing") return;

    if (player.empCharges <= 0) {
        showToast("EMP CHARGES DEPLETED");
        return;
    }

    if (player.empCooldown > 0) {
        showToast("EMP RECHARGING");
        return;
    }

    player.empCharges--;
    player.empCooldown = 1;

    drones.forEach(drone => {
        if (distance(player.x, player.y, drone.x, drone.y) < 165) {
            drone.stun = 4.5;
            drone.alert = false;

            addParticles(drone.x, drone.y, COLORS.purple, 15, 140);
            addFloatingText(drone.x, drone.y - 18, "DISABLED", COLORS.purple);
        }
    });

    lasers.forEach(laser => {
        const lx = laser.x + laser.w / 2;
        const ly = laser.y + laser.h / 2;

        if (distance(player.x, player.y, lx, ly) < 150) {
            laser.empUntil = Math.max(laser.empUntil, elapsed + 3.5);
        }
    });

    cameras.forEach(camera => {
        if (distance(player.x, player.y, camera.x, camera.y) < 165) {
            camera.empUntil = Math.max(camera.empUntil, elapsed + 3.5);
        }
    });

    addParticles(player.x, player.y, COLORS.purple, 30, 190);

    flash = 0.16;
    shake = 5;

    playTone(100, 0.3, "sawtooth", 0.06);
    showToast("EMP PULSE // SECURITY DISABLED");
}

// ============================================================
// SECURITY SYSTEMS
// ============================================================

function updateSecurity(dt) {
    updateMovingWalls();

    const latePhase = clamp((25 - timeLeft) / 25, 0, 1);

    cameras.forEach(camera => {
        camera.range = camera.baseRange *
            (timeLeft <= 25 ? 1 + latePhase * 0.55 : 1);
    });

    lasers.forEach(laser => {
        const cycle = (elapsed + laser.phase) % 4.2;
        laser.active = cycle > 1.05 && cycle < 3.35;
    });

    doors.forEach(door => {
        const cycle = (elapsed + door.phase) % 5;
        const shouldOpen = cycle > 2.1 && cycle < 3.8;

        if (shouldOpen) {
            door.open = true;
        } else {
            const playerBounds = playerRect();

            if (!rectsOverlap(playerBounds, door)) {
                door.open = false;
            }
        }
    });

    cameras.forEach(camera => {
        if (camera.empUntil > elapsed) return;

        camera.empUntil = 0;

        camera.angle = camera.base +
            Math.sin(elapsed * 0.9 + camera.phase) * camera.sweep;
    });

    updateDrones(dt);
    updateBorderTurret(dt);
    updateEnemyBullets(dt);
    checkLaserDamage();
    checkCameraDetection(dt);
}

function updateDrones(dt) {
    drones.forEach((drone, index) => {
        if (drone.stun > 0) {
            drone.stun = Math.max(0, drone.stun - dt);

            if (drone.stun === 0) {
                drone.alert = false;
            }

            return;
        }

        const dist = distance(drone.x, drone.y, player.x, player.y);
        const ramp = difficultyScale();
        const chaseRange = (overloaded ? 270 : 165) * ramp;

        if (dist < chaseRange || detection > 0.38) {
            drone.alert = true;
        } else if (dist > chaseRange + 80 && detection < 0.2) {
            drone.alert = false;
        }

        let targetX;
        let targetY;
        let speed = drone.speed;

        if (drone.alert) {
            targetX = player.x;
            targetY = player.y;
            speed = (overloaded ? 108 : 88) * ramp;
        } else {
            drone.patrol += dt * 0.45;

            const angle = drone.patrol + index * 2.1;

            targetX = drone.homeX + Math.cos(angle) * 65;
            targetY = drone.homeY + Math.sin(angle) * 50;
        }

        const angle = Math.atan2(targetY - drone.y, targetX - drone.x);

        drone.angle = angle;

        const nextX = drone.x + Math.cos(angle) * speed * dt;
        const nextY = drone.y + Math.sin(angle) * speed * dt;

        const droneRect = {
            x: nextX - drone.radius,
            y: nextY - drone.radius,
            w: drone.radius * 2,
            h: drone.radius * 2
        };

        const blocked = allObstacles().some(obstacle =>
            rectsOverlap(droneRect, obstacle)
        );

        if (!blocked) {
            drone.x = nextX;
            drone.y = nextY;
        } else {
            drone.patrol += 1.4;
        }

        if (dist < 22 && player.invulnerable <= 0) {
            damagePlayer("SECURITY DRONE");
        }
    });
}

function updateBorderTurret(dt) {
    const ramp = difficultyScale();

    borderTurret.cooldown -= dt;

    borderTurret.fireInterval = Math.max(
        0.9,
        2.25 / ramp - (overloaded ? 0.2 : 0)
    );

    if (borderTurret.cooldown > 0) return;

    const dx = player.x - borderTurret.x;
    const dy = player.y - borderTurret.y;
    const length = Math.hypot(dx, dy) || 1;
    const speed = 250 * ramp;

    enemyBullets.push({
        x: borderTurret.x - 12,
        y: borderTurret.y,
        vx: dx / length * speed,
        vy: dy / length * speed,
        size: 6,
        life: 4.5,
        hit: false
    });

    borderTurret.cooldown = borderTurret.fireInterval;

    playTone(210, 0.045, "square", 0.018);
}

function updateEnemyBullets(dt) {
    const playerBounds = playerRect();

    enemyBullets.forEach(bullet => {
        bullet.x += bullet.vx * dt;
        bullet.y += bullet.vy * dt;
        bullet.life -= dt;

        const bulletRect = {
            x: bullet.x - bullet.size / 2,
            y: bullet.y - bullet.size / 2,
            w: bullet.size,
            h: bullet.size
        };

        if (
            !bullet.hit &&
            player.invulnerable <= 0 &&
            rectsOverlap(playerBounds, bulletRect)
        ) {
            bullet.hit = true;
            damagePlayer("BORDER TURRET", 1);
        }
    });

    enemyBullets = enemyBullets.filter(bullet =>
        !bullet.hit &&
        bullet.life > 0 &&
        bullet.x > 25 &&
        bullet.x < W - 25 &&
        bullet.y > 25 &&
        bullet.y < H - 25
    );
}

function checkLaserDamage() {
    if (player.invulnerable > 0) return;

    const rect = playerRect();

    for (const laser of lasers) {
        if (!laser.active) continue;
        if (laser.empUntil > elapsed) continue;

        if (rectsOverlap(rect, laser)) {
            damagePlayer("LASER GRID");
            break;
        }
    }
}

function checkCameraDetection(dt) {
    let cameraSeesPlayer = false;

    cameras.forEach(camera => {
        if (camera.empUntil > elapsed) return;

        const dx = player.x - camera.x;
        const dy = player.y - camera.y;
        const dist = Math.hypot(dx, dy);

        if (dist > camera.range) return;

        const targetAngle = Math.atan2(dy, dx);
        let difference = targetAngle - camera.angle;

        while (difference > Math.PI) {
            difference -= Math.PI * 2;
        }

        while (difference < -Math.PI) {
            difference += Math.PI * 2;
        }

        if (Math.abs(difference) < 0.42) {
            cameraSeesPlayer = true;
        }
    });

    if (cameraSeesPlayer) {
        detection += dt * (overloaded ? 0.5 : 0.34);
    } else {
        detection -= dt * 0.2;
    }

    detection = clamp(detection, 0, 1);

    if (detection >= 1 && player.invulnerable <= 0) {
        damagePlayer("SECURITY DETECTED");
        detection = 0.45;
    }
}

function damagePlayer(reason, amount = 2) {
    if (player.invulnerable > 0 || state !== "playing") return;

    lives = Math.max(0, lives - amount);

    player.invulnerable = 1.35;

    shake = 8;
    flash = 0.22;

    addParticles(player.x, player.y, COLORS.red, 16, 130);

    addFloatingText(
        player.x,
        player.y - 25,
        amount === 1 ? "-0.5 HEART" : "-1 HEART",
        COLORS.red
    );

    playDamageSound();
    showToast(reason + " // INTEGRITY LOST");

    updateHUD();

    if (lives <= 0) {
        endGame(false, "Your integrity is depleted. The facility has locked down.");
    }
}

// ============================================================
// COLLECTIBLES AND OBJECTIVES
// ============================================================

function updateFragments() {
    fragments.forEach(fragment => {
        if (fragment.collected) return;

        if (distance(player.x, player.y, fragment.x, fragment.y) < 23) {
            fragment.collected = true;
            fragmentsCollected++;

            updateScore(500);
            playCollectSound();

            addParticles(fragment.x, fragment.y, COLORS.cyan, 18, 130);
            addFloatingText(fragment.x, fragment.y - 16, "+500 DATA", COLORS.cyan);

            showToast(
                "DATA FRAGMENT " + fragmentsCollected + " / 9 ACQUIRED"
            );

            updateHUD();

            if (fragmentsCollected === 9) {
                showToast(
                    "ALL 9 FRAGMENTS FOUND // VAULT TERMINAL UNLOCKED",
                    2800
                );

                addFloatingText(
                    terminal.x,
                    terminal.y - 35,
                    "ROOT ACCESS READY",
                    COLORS.green
                );

                updateScore(1500);
            }
        }
    });
}

// ============================================================
// INTERACTION AND MISSION FLOW
// ============================================================

function getNearbyInteraction() {
    if (fragmentsCollected < 9) {
        return null;
    }

    if (!vaultOpen && near(terminal.x, terminal.y, 55)) {
        return "terminal";
    }

    if (vaultOpen && !artifactTaken && near(vault.x, vault.y, 52)) {
        return "artifact";
    }

    if (artifactTaken && near(extraction.x, extraction.y, 53)) {
        return "extraction";
    }

    return null;
}

function interact() {
    if (state !== "playing") return;

    if (
        fragmentsCollected < 9 &&
        near(terminal.x, terminal.y, 55)
    ) {
        showToast("ACCESS DENIED // COLLECT ALL 9 FRAGMENTS");
        return;
    }

    const interaction = getNearbyInteraction();

    if (interaction === "terminal") {
        startHack();
    } else if (interaction === "artifact") {
        takeArtifact();
    } else if (interaction === "extraction") {
        completeExtraction();
    }
}

function takeArtifact() {
    if (!vaultOpen || artifactTaken || state !== "playing") return;

    artifactTaken = true;
    overloaded = true;

    updateScore(2500);

    addParticles(vault.x, vault.y, COLORS.cyan, 35, 190);
    addFloatingText(vault.x, vault.y - 35, "CORE ACQUIRED", COLORS.green);

    playHackSuccess();

    showToast("CORE STOLEN // NINEFOLD OVERLOAD ACTIVATED", 2800);

    ui.missionStatus.textContent = "OVERLOAD // REACH EXTRACTION";
}

function completeExtraction() {
    if (!artifactTaken || state !== "playing") return;

    const timeBonus = Math.floor(timeLeft * 100);
    const cleanBonus = lives * 250;
    const fragmentBonus = fragmentsCollected * 250;

    updateScore(timeBonus + cleanBonus + fragmentBonus);

    endGame(true, "The artifact is secured. You escaped the facility.");
}

// ============================================================
// HACKING PUZZLE
// ============================================================

function clearHackTimers() {
    hackTimers.forEach(timer => clearTimeout(timer));
    hackTimers = [];

    if (pendingHackRetry !== null) {
        clearTimeout(pendingHackRetry);
        pendingHackRetry = null;
    }
}

function generateHackSequence() {
    const sequence = [];

    for (let i = 0; i < 4; i++) {
        let next;

        do {
            next = Math.floor(Math.random() * 9);
        } while (
            sequence.length > 0 &&
            sequence[sequence.length - 1] === next
        );

        sequence.push(next);
    }

    return sequence;
}

function startHack() {
    if (state !== "playing" || vaultOpen) return;

    state = "hacking";

    hackSequence = generateHackSequence();
    hackInput = [];
    hackAttempts = 3;
    hackLocked = true;

    $("hackAttempts").textContent = hackAttempts;
    $("hackSequenceLength").textContent = hackSequence.length + " NODES";
    $("hackStatus").textContent = "MEMORIZE THE SEQUENCE";

    ui.hackScreen.classList.remove("hidden");

    const cells = [...document.querySelectorAll(".hack-cell")];

    if (cells.length < 9) {
        hackFailed();
        showToast("HACK INTERFACE ERROR // MISSING NODES");
        return;
    }

    cells.forEach(cell => {
        cell.classList.remove("lit");
        cell.disabled = true;
    });

    clearHackTimers();

    let delay = 650;

    hackSequence.forEach(node => {
        hackTimers.push(setTimeout(() => {
            if (state !== "hacking") return;

            cells[node].classList.add("lit");
            playTone(500 + node * 35, 0.12, "sine");
        }, delay));

        hackTimers.push(setTimeout(() => {
            cells[node].classList.remove("lit");
        }, delay + 350));

        delay += 620;
    });

    hackTimers.push(setTimeout(() => {
        if (state !== "hacking") return;

        hackLocked = false;

        $("hackStatus").textContent = "ENTER THE SEQUENCE";

        cells.forEach(cell => {
            cell.disabled = false;
        });
    }, delay + 100));
}

function hackCellPressed(index) {
    if (
        state !== "hacking" ||
        hackLocked ||
        !Number.isInteger(index) ||
        index < 0 ||
        index >= 9
    ) {
        return;
    }

    const cells = [...document.querySelectorAll(".hack-cell")];
    const cell = cells[index];

    if (!cell || cell.disabled) return;

    cell.classList.add("lit");

    setTimeout(() => {
        cell.classList.remove("lit");
    }, 150);

    playTone(350 + index * 45, 0.07, "square");

    const expected = hackSequence[hackInput.length];

    if (index === expected) {
        hackInput.push(index);

        if (hackInput.length === hackSequence.length) {
            hackingSucceeded();
        }

        return;
    }

    hackAttempts--;

    $("hackAttempts").textContent = hackAttempts;
    $("hackStatus").textContent = "ACCESS ERROR // TRY AGAIN";

    hackInput = [];

    playTone(120, 0.2, "sawtooth");

    if (hackAttempts <= 0) {
        hackFailed();
        return;
    }

    hackLocked = true;

    pendingHackRetry = setTimeout(() => {
        pendingHackRetry = null;

        if (state !== "hacking") return;

        hackSequence = generateHackSequence();

        $("hackStatus").textContent = "NEW SEQUENCE // MEMORIZE";

        cells.forEach(button => {
            button.disabled = true;
            button.classList.remove("lit");
        });

        clearHackTimers();

        let delay = 500;

        hackSequence.forEach(node => {
            hackTimers.push(setTimeout(() => {
                if (state !== "hacking") return;

                cells[node].classList.add("lit");
                playTone(500 + node * 35, 0.12, "sine");
            }, delay));

            hackTimers.push(setTimeout(() => {
                cells[node].classList.remove("lit");
            }, delay + 350));

            delay += 620;
        });

        hackTimers.push(setTimeout(() => {
            if (state !== "hacking") return;

            hackLocked = false;
            hackInput = [];

            $("hackStatus").textContent = "ENTER THE SEQUENCE";

            cells.forEach(button => {
                button.disabled = false;
            });
        }, delay + 100));
    }, 450);
}

function hackingSucceeded() {
    if (state !== "hacking") return;

    clearHackTimers();

    state = "playing";
    vaultOpen = true;
    overloaded = true;

    ui.hackScreen.classList.add("hidden");

    document.querySelectorAll(".hack-cell").forEach(cell => {
        cell.disabled = true;
        cell.classList.remove("lit");
    });

    updateScore(2000);

    addParticles(terminal.x, terminal.y, COLORS.green, 35, 180);
    addFloatingText(terminal.x, terminal.y - 25, "ROOT ACCESS", COLORS.green);

    playHackSuccess();

    showToast("VAULT UNLOCKED // NINEFOLD OVERLOAD", 2800);

    ui.missionStatus.textContent = "VAULT BREACHED // STEAL THE CORE";

    updateInteractionPrompt();
}

function hackFailed() {
    if (state !== "hacking") return;

    clearHackTimers();

    ui.hackScreen.classList.add("hidden");

    document.querySelectorAll(".hack-cell").forEach(cell => {
        cell.disabled = true;
        cell.classList.remove("lit");
    });

    state = "playing";

    detection = Math.max(detection, 0.65);

    showToast("HACK FAILED // SECURITY ALERT");

    shake = 7;
    flash = 0.2;

    drones.forEach(drone => {
        drone.alert = true;
    });

    updateHUD();
}

function cancelHack() {
    if (state !== "hacking") return;

    clearHackTimers();

    state = "playing";

    ui.hackScreen.classList.add("hidden");

    document.querySelectorAll(".hack-cell").forEach(cell => {
        cell.disabled = true;
        cell.classList.remove("lit");
    });

    showToast("HACK ABORTED");
}

// ============================================================
// HUD AND GAME END
// ============================================================

function updateHUD() {
    ui.timer.textContent = Math.max(0, timeLeft).toFixed(1);
    ui.timer.classList.toggle("danger", timeLeft < 15);

    ui.lives.textContent = Array.from({ length: 3 }, (_, i) => {
        const remaining = lives - i * 2;

        if (remaining >= 2) return "♥";
        if (remaining === 1) return "◐";

        return "♡";
    }).join(" ");

    ui.fragmentCount.textContent = fragmentsCollected;

    ui.fragmentProgress.style.width =
        (fragmentsCollected / 9 * 100) + "%";

    ui.score.textContent = String(score).padStart(6, "0");

    const percentage = Math.round(detection * 100);

    ui.detectionProgress.style.width = percentage + "%";

    if (percentage > 70) {
        ui.detectionText.textContent = "CRITICAL";
        ui.detectionText.style.color = COLORS.red;
    } else if (percentage > 25) {
        ui.detectionText.textContent = "DETECTED";
        ui.detectionText.style.color = "#ffb45c";
    } else {
        ui.detectionText.textContent = "CLEAR";
        ui.detectionText.style.color = COLORS.green;
    }
}

function endGame(won, message) {
    if (
        state === "won" ||
        state === "lost" ||
        state === "menu"
    ) {
        return;
    }

    state = won ? "won" : "lost";

    keys = {};

    clearHackTimers();

    ui.pauseScreen.classList.add("hidden");
    ui.hackScreen.classList.add("hidden");
    ui.interactionPrompt.classList.add("hidden");
    ui.resultScreen.classList.remove("hidden");

    document.querySelectorAll(".hack-cell").forEach(cell => {
        cell.disabled = true;
        cell.classList.remove("lit");
    });

    $("resultIcon").textContent = won ? "✦" : "×";

    $("resultEyebrow").textContent =
        won ? "OPERATION COMPLETE" : "MISSION COMPROMISED";

    $("resultTitle").innerHTML = won
        ? 'HEIST <span>COMPLETE</span>'
        : 'HEIST <span>FAILED</span>';

    $("resultMessage").textContent = message;

    $("finalScore").textContent = String(score).padStart(6, "0");

    $("finalFragments").textContent =
        fragmentsCollected + " / 9";

    $("finalTime").textContent =
        "00:" + String(Math.floor(Math.max(0, timeLeft))).padStart(2, "0");

    ui.missionStatus.textContent =
        won ? "EXTRACTION SUCCESSFUL" : "MISSION FAILED";

    if (won) {
        playHackSuccess();
        addParticles(player.x, player.y, COLORS.cyan, 40, 200);
    } else {
        playDamageSound();
    }
}

// ============================================================
// WORLD DRAWING
// ============================================================

function drawFloor() {
    ctx.fillStyle = COLORS.floor;
    ctx.fillRect(0, 0, W, H);

    for (let y = 0; y < H; y += 32) {
        for (let x = 0; x < W; x += 32) {
            const alternate = ((x / 32 + y / 32) % 2) === 0;

            ctx.fillStyle = alternate ? COLORS.floor : COLORS.floor2;
            ctx.fillRect(x, y, 32, 32);

            ctx.strokeStyle = "rgba(65, 115, 155, 0.08)";
            ctx.strokeRect(x + 0.5, y + 0.5, 31, 31);
        }
    }

    ctx.strokeStyle = "rgba(57, 169, 255, 0.11)";
    ctx.lineWidth = 2;

    const circuits = [
        [40, 185, 110, 185, 110, 240],
        [315, 50, 315, 95, 380, 95],
        [515, 550, 515, 525, 690, 525],
        [790, 240, 920, 240],
        [55, 420, 120, 420, 120, 450]
    ];

    circuits.forEach(points => {
        ctx.beginPath();
        ctx.moveTo(points[0], points[1]);

        for (let i = 2; i < points.length; i += 2) {
            ctx.lineTo(points[i], points[i + 1]);
        }

        ctx.stroke();

        ctx.fillStyle = "rgba(93, 234, 255, 0.45)";

        ctx.fillRect(
            points[points.length - 2] - 2,
            points[points.length - 1] - 2,
            4,
            4
        );
    });

    ctx.strokeStyle = "#244765";
    ctx.lineWidth = 5;
    ctx.strokeRect(30, 30, W - 60, H - 60);

    ctx.strokeStyle = "rgba(93, 234, 255, .12)";
    ctx.lineWidth = 1;
    ctx.strokeRect(37, 37, W - 74, H - 74);

    const corners = [
        [42, 42],
        [W - 50, 42],
        [42, H - 50],
        [W - 50, H - 50]
    ];

    corners.forEach(([x, y]) => {
        ctx.fillStyle = COLORS.cyan;
        ctx.fillRect(x, y, 8, 8);
    });
}

function drawWalls() {
    walls.forEach(wall => {
        ctx.fillStyle = wall.moving ? "#28445e" : COLORS.wall;
        ctx.fillRect(wall.x, wall.y, wall.w, wall.h);

        ctx.fillStyle = wall.moving ? COLORS.cyan : COLORS.wallEdge;
        ctx.fillRect(wall.x, wall.y, wall.w, 3);
        ctx.fillRect(wall.x, wall.y, 3, wall.h);

        ctx.fillStyle = "rgba(0,0,0,.25)";

        ctx.fillRect(
            wall.x + wall.w - 3,
            wall.y + 3,
            3,
            Math.max(0, wall.h - 3)
        );

        ctx.fillRect(
            wall.x + 3,
            wall.y + wall.h - 3,
            Math.max(0, wall.w - 3),
            3
        );

        if (wall.w > wall.h) {
            for (
                let x = wall.x + 12;
                x < wall.x + wall.w - 5;
                x += 20
            ) {
                ctx.fillStyle = "#385873";
                ctx.fillRect(x, wall.y + 7, 5, 3);
            }
        }
    });
}

function drawDoors() {
    doors.forEach(door => {
        ctx.fillStyle = door.open
            ? "rgba(82,245,178,.13)"
            : "#344a62";

        ctx.fillRect(door.x, door.y, door.w, door.h);

        if (!door.open) {
            ctx.fillStyle = COLORS.red;

            if (door.w < door.h) {
                for (
                    let y = door.y + 5;
                    y < door.y + door.h - 3;
                    y += 12
                ) {
                    ctx.fillRect(door.x + 3, y, door.w - 6, 5);
                }
            } else {
                for (
                    let x = door.x + 5;
                    x < door.x + door.w - 3;
                    x += 12
                ) {
                    ctx.fillRect(x, door.y + 3, 5, door.h - 6);
                }
            }
        } else {
            ctx.strokeStyle = COLORS.green;
            ctx.strokeRect(door.x, door.y, door.w, door.h);
        }
    });
}

function drawLasers() {
    lasers.forEach(laser => {
        const disabled = laser.empUntil > elapsed;

        if (!laser.active || disabled) {
            ctx.fillStyle = disabled
                ? "rgba(183,138,255,.2)"
                : "rgba(255,82,110,.12)";

            ctx.fillRect(laser.x, laser.y, laser.w, laser.h);
            return;
        }

        ctx.save();

        ctx.shadowColor = COLORS.red;
        ctx.shadowBlur = 13;

        ctx.fillStyle = COLORS.red;
        ctx.fillRect(laser.x, laser.y, laser.w, laser.h);

        ctx.fillStyle = "#fff1f4";

        if (laser.w > laser.h) {
            ctx.fillRect(laser.x, laser.y + 1, laser.w, 2);
        } else {
            ctx.fillRect(laser.x + 1, laser.y, 2, laser.h);
        }

        ctx.restore();
    });
}

function drawCameras() {
    cameras.forEach(camera => {
        const disabled = camera.empUntil > elapsed;

        ctx.save();

        if (!disabled) {
            ctx.fillStyle = "rgba(255,82,110,.075)";

            ctx.beginPath();
            ctx.moveTo(camera.x, camera.y);

            ctx.arc(
                camera.x,
                camera.y,
                camera.range,
                camera.angle - 0.42,
                camera.angle + 0.42
            );

            ctx.closePath();
            ctx.fill();
        }

        ctx.fillStyle = disabled ? COLORS.purple : "#71859e";
        ctx.fillRect(camera.x - 7, camera.y - 6, 14, 12);

        ctx.fillStyle = disabled ? COLORS.cyan : COLORS.red;
        ctx.fillRect(camera.x - 3, camera.y - 3, 6, 6);

        ctx.restore();
    });
}

function drawDrones() {
    drones.forEach(drone => {
        ctx.save();

        ctx.translate(drone.x, drone.y);

        const disabled = drone.stun > 0;

        if (drone.alert && !disabled) {
            ctx.fillStyle = "rgba(255,82,110,.15)";

            ctx.beginPath();
            ctx.arc(0, 0, 22, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.rotate(drone.angle);

        ctx.fillStyle = disabled ? COLORS.purple : "#536b85";
        ctx.fillRect(-10, -8, 20, 16);

        ctx.fillStyle = disabled ? "#d5b7ff" : "#9cb4ca";
        ctx.fillRect(-6, -11, 12, 4);
        ctx.fillRect(-6, 7, 12, 4);

        ctx.fillStyle = disabled ? COLORS.cyan : COLORS.red;
        ctx.fillRect(2, -3, 6, 6);

        ctx.fillStyle = "#b6d1e6";
        ctx.fillRect(-9, -3, 4, 6);

        ctx.restore();

        if (disabled) {
            ctx.fillStyle = COLORS.purple;
            ctx.fillRect(drone.x - 2, drone.y - 20, 4, 4);
        }
    });
}

// ============================================================
// GAME OBJECTS DRAWING
// ============================================================

function drawBorderTurret() {
    const angle = Math.atan2(
        player.y - borderTurret.y,
        player.x - borderTurret.x
    );

    ctx.save();

    ctx.translate(borderTurret.x, borderTurret.y);
    ctx.rotate(angle);

    ctx.fillStyle = "#536b85";
    ctx.fillRect(-13, -13, 26, 26);

    ctx.fillStyle = "#9cb4ca";
    ctx.fillRect(-9, -9, 18, 18);

    ctx.fillStyle = COLORS.red;
    ctx.fillRect(-2, -4, 20, 8);

    ctx.fillStyle = "#ffe5ea";
    ctx.fillRect(12, -2, 5, 4);

    ctx.restore();

    ctx.fillStyle = "rgba(255,82,110,.12)";
    ctx.fillRect(borderTurret.x - 22, borderTurret.y - 22, 44, 44);

    ctx.strokeStyle = "rgba(255,82,110,.55)";
    ctx.strokeRect(borderTurret.x - 22, borderTurret.y - 22, 44, 44);
}

function drawEnemyBullets() {
    enemyBullets.forEach(bullet => {
        ctx.save();

        ctx.shadowColor = COLORS.red;
        ctx.shadowBlur = 10;

        ctx.fillStyle = "#ff9aaa";

        ctx.fillRect(
            bullet.x - bullet.size / 2,
            bullet.y - bullet.size / 2,
            bullet.size,
            bullet.size
        );

        ctx.fillStyle = COLORS.red;
        ctx.fillRect(bullet.x - 2, bullet.y - 2, 4, 4);

        ctx.restore();
    });
}

function drawFragments() {
    fragments.forEach((fragment, index) => {
        if (fragment.collected) return;

        const pulse = Math.sin(elapsed * 4 + index) * 2;

        ctx.save();

        ctx.translate(fragment.x, fragment.y + pulse);

        ctx.shadowColor = COLORS.cyan;
        ctx.shadowBlur = 15;

        ctx.fillStyle = "#1477b9";
        ctx.fillRect(-8, -8, 16, 16);

        ctx.fillStyle = COLORS.cyan;
        ctx.fillRect(-5, -5, 10, 10);

        ctx.fillStyle = "#ffffff";
        ctx.fillRect(-2, -2, 4, 4);

        ctx.restore();

        ctx.fillStyle = "rgba(93,234,255,.5)";
        ctx.fillRect(fragment.x - 1, fragment.y + 13, 2, 3);
    });
}

function drawTerminal() {
    ctx.save();

    ctx.translate(terminal.x, terminal.y);

    ctx.fillStyle = "#203c58";
    ctx.fillRect(-19, -14, 38, 28);

    ctx.fillStyle = "#315c7b";
    ctx.fillRect(-15, -10, 30, 20);

    ctx.fillStyle = fragmentsCollected === 9
        ? COLORS.green
        : COLORS.blue;

    ctx.fillRect(-11, -7, 22, 13);

    ctx.fillStyle = "#071a2c";
    ctx.fillRect(-7, -4, 14, 7);

    ctx.fillStyle = fragmentsCollected === 9
        ? COLORS.green
        : COLORS.cyan;

    for (let i = 0; i < 3; i++) {
        ctx.fillRect(-5 + i * 5, -2, 2, 3);
    }

    ctx.fillStyle = "#a6cce4";
    ctx.fillRect(-4, 14, 8, 4);

    ctx.restore();

    ctx.fillStyle = fragmentsCollected === 9
        ? COLORS.green
        : "#8ba5be";

    ctx.font = "9px monospace";
    ctx.textAlign = "center";

    ctx.fillText("ROOT TERMINAL", terminal.x, terminal.y - 25);
}

function drawVault() {
    ctx.save();

    ctx.translate(vault.x, vault.y);

    ctx.fillStyle = "#263e59";
    ctx.fillRect(-27, -24, 54, 48);

    ctx.fillStyle = "#45637e";
    ctx.fillRect(-22, -19, 44, 38);

    ctx.fillStyle = vaultOpen ? "#123d49" : "#10283f";
    ctx.fillRect(-16, -14, 32, 28);

    if (vaultOpen) {
        ctx.shadowColor = COLORS.cyan;
        ctx.shadowBlur = 18;

        ctx.fillStyle = COLORS.cyan;
        ctx.fillRect(-12, -12, 24, 24);

        ctx.fillStyle = "#eaffff";
        ctx.fillRect(-5, -5, 10, 10);
    } else {
        ctx.fillStyle = COLORS.blue;
        ctx.fillRect(-3, -17, 6, 34);
        ctx.fillRect(-17, -3, 34, 6);
    }

    ctx.fillStyle = "#9fc1dc";

    ctx.fillRect(-22, -22, 4, 4);
    ctx.fillRect(18, -22, 4, 4);
    ctx.fillRect(-22, 18, 4, 4);
    ctx.fillRect(18, 18, 4, 4);

    ctx.restore();

    ctx.textAlign = "center";
    ctx.font = "9px monospace";
    ctx.fillStyle = vaultOpen ? COLORS.green : COLORS.blue;

    ctx.fillText(
        vaultOpen ? "VAULT OPEN" : "NINEFOLD VAULT",
        vault.x,
        vault.y - 34
    );
}

function drawArtifact() {
    if (!vaultOpen || artifactTaken) return;

    const pulse = Math.sin(elapsed * 5) * 4;

    ctx.save();

    ctx.translate(artifact.x, artifact.y - 3 + pulse);

    ctx.shadowColor = COLORS.cyan;
    ctx.shadowBlur = 24;

    ctx.fillStyle = "#1175a4";
    ctx.fillRect(-12, -12, 24, 24);

    ctx.fillStyle = COLORS.cyan;
    ctx.fillRect(-8, -8, 16, 16);

    ctx.fillStyle = "#eaffff";
    ctx.fillRect(-4, -4, 8, 8);

    ctx.fillStyle = "#102b44";
    ctx.font = "bold 13px monospace";
    ctx.textAlign = "center";
    ctx.fillText("9", 0, 5);

    ctx.restore();
}

function drawExtraction() {
    ctx.save();

    ctx.translate(extraction.x, extraction.y);

    const pulse = Math.sin(elapsed * 3) * 3;

    ctx.strokeStyle = artifactTaken ? COLORS.green : "#41617c";
    ctx.lineWidth = 2;

    ctx.strokeRect(
        -22 - pulse,
        -22 - pulse,
        44 + pulse * 2,
        44 + pulse * 2
    );

    ctx.strokeStyle = artifactTaken ? COLORS.cyan : "#31516d";
    ctx.strokeRect(-14, -14, 28, 28);

    ctx.fillStyle = artifactTaken ? COLORS.green : "#45627d";
    ctx.fillRect(-7, -7, 14, 14);

    ctx.fillStyle = "#071523";
    ctx.font = "bold 10px monospace";
    ctx.textAlign = "center";
    ctx.fillText("E", 0, 4);

    ctx.restore();

    ctx.fillStyle = artifactTaken ? COLORS.green : "#91a7bd";
    ctx.font = "9px monospace";
    ctx.textAlign = "center";

    ctx.fillText("EXTRACTION", extraction.x, extraction.y - 33);
}

function drawPlayer() {
    if (
        player.invulnerable > 0 &&
        Math.floor(elapsed * 14) % 2 === 0
    ) {
        return;
    }

    ctx.save();

    ctx.translate(player.x, player.y);

    if (player.dashTime > 0) {
        ctx.globalAlpha = 0.25;
        ctx.fillStyle = COLORS.cyan;
        ctx.fillRect(-13, -13, 26, 26);
        ctx.globalAlpha = 1;
    }

    const walk = player.moving
        ? Math.sin(player.walkFrame) * 2
        : 0;

    ctx.fillStyle = "rgba(0,0,0,.35)";
    ctx.fillRect(-10, 10, 20, 5);

    ctx.fillStyle = "#174d83";
    ctx.fillRect(-10, -5, 6, 13);

    ctx.fillStyle = "#193d69";
    ctx.fillRect(-7, 6 + walk, 6, 9);
    ctx.fillRect(2, 6 - walk, 6, 9);

    ctx.fillStyle = "#a8c9e5";
    ctx.fillRect(-8, 13 + walk, 7, 3);
    ctx.fillRect(2, 13 - walk, 7, 3);

    ctx.fillStyle = "#1975b8";
    ctx.fillRect(-9, -7, 18, 15);

    ctx.fillStyle = "#48c5ed";
    ctx.fillRect(-7, -6, 14, 3);

    ctx.fillStyle = "#102a45";
    ctx.fillRect(-8, 5, 16, 3);

    ctx.fillStyle = "#d6a77d";
    ctx.fillRect(-7, -18, 14, 12);

    ctx.fillStyle = "#15283e";
    ctx.fillRect(-8, -20, 16, 6);
    ctx.fillRect(-9, -16, 3, 8);
    ctx.fillRect(6, -16, 3, 8);

    ctx.fillStyle = "#061321";

    ctx.fillRect(
        player.facing > 0 ? 2 : -4,
        -13,
        3,
        3
    );

    ctx.fillStyle = COLORS.cyan;

    ctx.fillRect(
        player.facing > 0 ? 7 : -10,
        -2,
        3,
        5
    );

    ctx.restore();
}

// ============================================================
// PARTICLES AND EFFECTS
// ============================================================

function updateEffects(dt) {
    particles.forEach(particle => {
        particle.x += particle.vx * dt;
        particle.y += particle.vy * dt;

        particle.vx *= 0.97;
        particle.vy *= 0.97;

        particle.life -= dt;
    });

    particles = particles.filter(particle => particle.life > 0);

    floatingTexts.forEach(item => {
        item.y -= 25 * dt;
        item.life -= dt;
    });

    floatingTexts = floatingTexts.filter(item => item.life > 0);

    shake = Math.max(0, shake - dt * 18);
    flash = Math.max(0, flash - dt);
}

function drawEffects() {
    particles.forEach(particle => {
        ctx.globalAlpha = clamp(
            particle.life / particle.maxLife,
            0,
            1
        );

        ctx.fillStyle = particle.color;

        ctx.fillRect(
            particle.x,
            particle.y,
            particle.size,
            particle.size
        );
    });

    ctx.globalAlpha = 1;

    floatingTexts.forEach(item => {
        ctx.globalAlpha = clamp(
            item.life / item.maxLife,
            0,
            1
        );

        ctx.fillStyle = item.color;
        ctx.font = "bold 11px monospace";
        ctx.textAlign = "center";

        ctx.fillText(item.text, item.x, item.y);
    });

    ctx.globalAlpha = 1;

    if (flash > 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${flash * 0.5})`;
        ctx.fillRect(0, 0, W, H);
    }
}

// ============================================================
// OBJECTIVE / STATUS DRAWING
// ============================================================

function drawObjective() {
    let text = "OBJECTIVE: COLLECT 9 DATA FRAGMENTS";

    if (fragmentsCollected === 9 && !vaultOpen) {
        text = "OBJECTIVE: REACH THE ROOT TERMINAL";
    } else if (vaultOpen && !artifactTaken) {
        text = "OBJECTIVE: STEAL THE DIGITAL CORE";
    } else if (artifactTaken) {
        text = "OBJECTIVE: REACH THE EXTRACTION POINT";
    }

    ctx.fillStyle = "rgba(4, 12, 23, .82)";
    ctx.fillRect(46, 42, 340, 24);

    ctx.strokeStyle = "rgba(93,234,255,.25)";
    ctx.strokeRect(46, 42, 340, 24);

    ctx.fillStyle = COLORS.cyan;
    ctx.font = "10px monospace";
    ctx.textAlign = "left";
    ctx.fillText(text, 57, 58);

    ctx.fillStyle = "rgba(4,12,23,.82)";
    ctx.fillRect(790, 42, 122, 24);

    ctx.strokeStyle = "rgba(183,138,255,.35)";
    ctx.strokeRect(790, 42, 122, 24);

    ctx.fillStyle = COLORS.purple;
    ctx.fillText("EMP: " + player.empCharges, 802, 58);

    if (overloaded) {
        ctx.fillStyle = "rgba(255,82,110,.12)";
        ctx.fillRect(0, 0, W, 5);

        ctx.fillStyle = COLORS.red;

        ctx.fillRect(
            0,
            0,
            W * (0.4 + Math.sin(elapsed * 8) * 0.08),
            3
        );
    }
}

function drawWorld() {
    ctx.save();

    if (shake > 0) {
        ctx.translate(
            random(-shake, shake),
            random(-shake, shake)
        );
    }

    drawFloor();
    drawObjective();
    drawExtraction();
    drawWalls();
    drawDoors();
    drawLasers();
    drawCameras();
    drawTerminal();
    drawVault();
    drawArtifact();
    drawFragments();
    drawDrones();
    drawBorderTurret();
    drawEnemyBullets();
    drawPlayer();
    drawEffects();

    ctx.restore();
}

// ============================================================
// INTERACTION PROMPT
// ============================================================

function updateInteractionPrompt() {
    const interaction = getNearbyInteraction();

    if (interaction) {
        ui.interactionPrompt.classList.remove("hidden");

        if (interaction === "terminal") {
            ui.interactionPrompt.innerHTML =
                'PRESS <b>E</b> TO HACK TERMINAL';
        } else if (interaction === "artifact") {
            ui.interactionPrompt.innerHTML =
                'PRESS <b>E</b> TO STEAL CORE';
        } else {
            ui.interactionPrompt.innerHTML =
                'PRESS <b>E</b> TO EXTRACT';
        }
    } else {
        ui.interactionPrompt.classList.add("hidden");
    }
}

// ============================================================
// GAME UPDATE LOOP
// ============================================================

function update(dt) {
    if (state !== "playing") return;

    elapsed += dt;
    timeLeft = Math.max(0, timeLeft - dt);

    if (timeLeft <= 0) {
        updateHUD();

        endGame(
            false,
            "Time expired. The security system sealed the facility."
        );

        return;
    }

    updatePlayer(dt);
    updateSecurity(dt);
    updateFragments();
    updateEffects(dt);
    updateInteractionPrompt();

    updateHUD();
}

function render() {
    drawWorld();
}

function gameLoop(timestamp) {
    const dt = Math.min(
        Math.max((timestamp - lastTime) / 1000 || 0, 0),
        0.04
    );

    lastTime = timestamp;
    frame++;

    if (state === "playing") {
        update(dt);
    } else if (state === "won" || state === "lost") {
        updateEffects(dt);
    }

    render();

    requestAnimationFrame(gameLoop);
}

// ============================================================
// INPUT
// ============================================================

window.addEventListener("keydown", event => {
    const key = event.key.toLowerCase();

    if ([
        "arrowup",
        "arrowdown",
        "arrowleft",
        "arrowright",
        " "
    ].includes(key)) {
        event.preventDefault();
    }

    if (key === "escape") {
        if (state === "playing" || state === "paused") {
            pauseGame();
        } else if (state === "hacking") {
            cancelHack();
        }

        return;
    }

    if (key === "enter" && (state === "menu" || state === "won" || state === "lost")) {
        startGame();
        return;
    }

    if (state !== "playing") return;

    if (key === "shift" && !keys[key]) {
        dash();
    }

    if (key === " " && !keys[key]) {
        useEMP();
    }

    if (key === "e" && !keys[key]) {
        interact();
    }

    keys[key] = true;
});

window.addEventListener("keyup", event => {
    keys[event.key.toLowerCase()] = false;
});

window.addEventListener("blur", () => {
    keys = {};

    if (state === "playing") {
        pauseGame();
    }
});

// ============================================================
// BUTTONS
// ============================================================

$("startButton").addEventListener("click", startGame);
$("retryButton").addEventListener("click", startGame);
$("resumeButton").addEventListener("click", pauseGame);
$("pauseRestartButton").addEventListener("click", startGame);
$("cancelHackButton").addEventListener("click", cancelHack);

$("soundButton").addEventListener("click", () => {
    soundEnabled = !soundEnabled;

    $("soundButton").textContent = soundEnabled ? "♫" : "♪";

    $("soundButton").style.color = soundEnabled
        ? COLORS.cyan
        : "#71859e";

    if (soundEnabled) {
        playTone(660, 0.08);
    }
});

const hackCells = [...document.querySelectorAll(".hack-cell")];

hackCells.forEach(cell => {
    cell.addEventListener("click", () => {
        hackCellPressed(Number(cell.dataset.cell));
    });
});

// ============================================================
// INITIALIZE
// ============================================================

function initialDraw() {
    updateHUD();
    drawWorld();
}

initialDraw();

lastTime = performance.now();

requestAnimationFrame(gameLoop);
