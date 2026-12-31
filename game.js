
"use strict";

// ============================================================
// PIXEL HEIST - OPERATION NINEFOLD
// Original canvas-based pixel art stealth game
// ============================================================

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const W = canvas.width;
const H = canvas.height;

ctx.imageSmoothingEnabled = false;

const $ = (id) => document.getElementById(id);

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

let state = "menu";
let lastTime = 0;
let elapsed = 0;
let timeLeft = 60;
let score = 0;
const MAX_LIVES = 5;
let lives = MAX_LIVES;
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
    { x: 865, y: 505, collected: false }   // bait fragment in the trap corner
];

const walls = [
    // Upper partitions
    { x: 285, y: 45, w: 18, h: 125 },
    { x: 475, y: 45, w: 18, h: 105 },
    { x: 700, y: 45, w: 18, h: 110 },

    // Middle structures
    { x: 150, y: 210, w: 150, h: 18 },
    { x: 390, y: 190, w: 18, h: 115 },
    { x: 560, y: 205, w: 155, h: 18 },
    { x: 825, y: 300, w: 90, h: 18 },

    // Lower structures
    { x: 330, y: 365, w: 18, h: 135 },
    { x: 505, y: 395, w: 150, h: 18 },
    { x: 745, y: 395, w: 18, h: 105 },
    { x: 170, y: 455, w: 100, h: 18 }
];

// Shifting walls: [index in walls, x offset, y offset]
const shifters = [[1, -60, 0], [2, -55, 0], [3, 80, 0], [4, 0, 75], [5, 0, 65], [7, 0, -60], [8, 0, -45], [10, 0, -60]].map(([i, ox, oy]) => {
    const wall = walls[i];
    return Object.assign(wall, {
        shifting: true, homeX: wall.x, homeY: wall.y,
        altX: wall.x + ox, altY: wall.y + oy, moved: false
    });
});
let shiftTimer = 0;
let shiftDelay = 1.5;

// Trap corner: the roof is solid, the left gate slams shut when you get close.
// The only way in after that is the gap at the top right.
walls.push({ x: 800, y: 440, w: 70, h: 14 });
const trapGate = { x: 800, y: 454, w: 14, h: 116 };
let trapSprung = false;

const lasers = [
    { x: 315, y: 230, w: 65, h: 5, phase: 0.2, active: true },
    { x: 430, y: 160, w: 115, h: 5, phase: 1.7, active: true },
    { x: 735, y: 260, w: 90, h: 5, phase: 2.6, active: true },
    { x: 365, y: 490, w: 125, h: 5, phase: 3.4, active: true },
    { x: 550, y: 345, w: 5, h: 55, phase: 4.3, active: true }
];

// Fake fragment, boxed in by timed lasers (the third side is in the list above).
lasers.push(
    { x: 390, y: 495, w: 5, h: 70, phase: 1.0, active: true },
    { x: 480, y: 495, w: 5, h: 70, phase: 3.1, active: true }
);
const fake = { x: 435, y: 530, triggered: false };
let alarmTime = 0;

const shooter = { x: 600, y: 465, homeX: 600, homeY: 465, radius: 13, cooldown: 2, stun: 0 };
let bullets = [];
let parryTime = 0;
let parryCooldown = 0;

const doors = [
    { x: 485, y: 245, w: 12, h: 80, phase: 0.5, open: false },
    { x: 735, y: 440, w: 12, h: 80, phase: 2.5, open: false },
    { x: 125, y: 285, w: 85, h: 12, phase: 4.5, open: false }
];

const cameras = [
    { x: 205, y: 65, angle: Math.PI / 2, range: 170, sweep: 0.7, base: Math.PI / 2, phase: 0 },
    { x: 580, y: 65, angle: Math.PI / 2, range: 180, sweep: 0.8, base: Math.PI / 2, phase: 2 },
    { x: 875, y: 170, angle: Math.PI, range: 155, sweep: 0.65, base: Math.PI, phase: 4 }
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

const terminal = { x: 825, y: 105, radius: 27 };
const vault = { x: 825, y: 175, radius: 30 };
const artifact = { x: 825, y: 175 };
const extraction = { x: 75, y: 525, radius: 31 };

let hackSequence = [];
let hackInput = [];
let hackAttempts = 3;
let hackLocked = false;
let hackTimers = [];

// ============================================================
// AUDIO
// ============================================================

function playTone(frequency = 440, duration = 0.08, type = "square", volume = 0.035) {
    if (!soundEnabled) return;

    try {
        audioContext = audioContext || new (window.AudioContext || window.webkitAudioContext)();

        if (audioContext.state === "suspended") {
            audioContext.resume();
        }

        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();

        oscillator.type = type;
        oscillator.frequency.setValueAtTime(frequency, audioContext.currentTime);

        gain.gain.setValueAtTime(volume, audioContext.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration);

        oscillator.connect(gain);
        gain.connect(audioContext.destination);

        oscillator.start();
        oscillator.stop(audioContext.currentTime + duration);
    } catch (error) {
        // Audio is optional; gameplay continues without it.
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
        x, y, text, color,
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
    return [
        ...walls,
        ...(trapSprung ? [trapGate] : []),
        ...isDoorBlocking()
    ];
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
    const nextX = player.x + dx;
    if (!collidesWithObstacle(nextX, player.y)) {
        player.x = nextX;
    }

    const nextY = player.y + dy;
    if (!collidesWithObstacle(player.x, nextY)) {
        player.y = nextY;
    }

    player.x = clamp(player.x, 48, W - 48);
    player.y = clamp(player.y, 55, H - 45);
}

// ============================================================
// GAME INITIALIZATION
// ============================================================

function resetGame() {
    elapsed = 0;
    timeLeft = 60;
    score = 0;
    lives = MAX_LIVES;
    fragmentsCollected = 0;
    detection = 0;
    overloaded = false;
    vaultOpen = false;
    artifactTaken = false;
    shake = 0;
    flash = 0;
    particles = [];
    floatingTexts = [];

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
    });

    doors.forEach(door => {
        door.open = false;
    });

    drones.forEach((drone, i) => {
        drone.x = drone.homeX;
        drone.y = drone.homeY;
        drone.stun = 0;
        drone.alert = false;
        drone.patrol = i * 1.8;
    });

    cameras.forEach(camera => {
        camera.angle = camera.base;
    });

    shiftTimer = 0;
    shifters.forEach(wall => {
        wall.x = wall.homeX;
        wall.y = wall.homeY;
        wall.moved = false;
        wall.warn = 0;
    });
    shiftDelay = 1.5;
    trapSprung = false;
    fake.triggered = false;
    alarmTime = 0;
    Object.assign(shooter, { x: shooter.homeX, y: shooter.homeY, cooldown: 2, stun: 0 });
    bullets = [];
    parryTime = 0;
    parryCooldown = 0;

    // Clear leftover EMP effects from the previous run.
    [...lasers, ...cameras].forEach(item => item.empUntil = 0);

    keys = {};
    ui.missionStatus.textContent = "INFILTRATION IN PROGRESS";
    ui.startScreen.classList.add("hidden");
    ui.pauseScreen.classList.add("hidden");
    ui.hackScreen.classList.add("hidden");
    ui.resultScreen.classList.add("hidden");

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
        ui.pauseScreen.classList.remove("hidden");
        ui.missionStatus.textContent = "MISSION PAUSED";
    } else if (state === "paused") {
        state = "playing";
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

        if (mx !== 0) player.facing = mx > 0 ? 1 : -1;
        player.walkFrame += dt * 10;
    } else {
        player.moving = false;
    }

    player.dashCooldown = Math.max(0, player.dashCooldown - dt);
    player.empCooldown = Math.max(0, player.empCooldown - dt);
    player.invulnerable = Math.max(0, player.invulnerable - dt);
    player.dashTime = Math.max(0, player.dashTime - dt);

    let speed = player.speed;

    if (player.dashTime > 0) {
        speed = 390;
    }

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

    if (dx === 0 && dy === 0) dx = player.facing;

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
            laser.empUntil = elapsed + 3.5;
        }
    });

    cameras.forEach(camera => {
        if (distance(player.x, player.y, camera.x, camera.y) < 165) {
            camera.empUntil = elapsed + 3.5;
        }
    });

    if (distance(player.x, player.y, shooter.x, shooter.y) < 165) {
        shooter.stun = 4.5;
    }

    addParticles(player.x, player.y, COLORS.purple, 30, 190);
    flash = 0.16;
    shake = 5;
    playTone(100, 0.3, "sawtooth", 0.06);
    showToast("EMP PULSE // SECURITY DISABLED");
}

// ============================================================
// SHIFTING WALLS AND TRAP
// ============================================================

function updateShiftingWalls(dt) {
    // Warned walls finish their countdown even if the player stops.
    shifters.forEach(wall => {
        if (wall.warn > 0) {
            wall.warn -= dt;
            if (wall.warn <= 0) {
                wall.moved = !wall.moved;
                playTone(90, 0.18, "triangle", 0.05);
                shake = Math.max(shake, 4);
            }
        }
    });

    // New shifts are only planned while the player is moving.
    if (player.moving) shiftTimer += dt;

    if (shiftTimer >= shiftDelay) {
        shiftTimer = 0;
        shiftDelay = overloaded ? random(0.5, 1.1) : random(0.8, 1.8);

        // Mostly pick walls just ahead of the player, sometimes any wall.
        const aheadX = player.x + (Number(!!(keys["d"] || keys["arrowright"])) - Number(!!(keys["a"] || keys["arrowleft"]))) * 90;
        const aheadY = player.y + (Number(!!(keys["s"] || keys["arrowdown"])) - Number(!!(keys["w"] || keys["arrowup"]))) * 90;
        const gap = wall => distance(aheadX, aheadY, wall.x + wall.w / 2, wall.y + wall.h / 2);

        const choices = [...shifters].sort((p, q) => gap(p) - gap(q));
        const count = fragmentsCollected >= 5 ? 3 : 2;

        for (let i = 0; i < count; i++) {
            const index = Math.random() < 0.7 ? 0 : Math.floor(Math.random() * choices.length);
            const [wall] = choices.splice(index, 1);
            wall.warn = 0.35;
        }
        playTone(1100, 0.04, "square", 0.02);
    }

    shifters.forEach(wall => {
        const step = 160 * dt;
        const next = {
            x: wall.x + clamp((wall.moved ? wall.altX : wall.homeX) - wall.x, -step, step),
            y: wall.y + clamp((wall.moved ? wall.altY : wall.homeY) - wall.y, -step, step),
            w: wall.w,
            h: wall.h
        };

        // A wall waits instead of crushing the player or a drone.
        const blocked = rectsOverlap(next, playerRect()) ||
            drones.some(drone => circleRect(drone.x, drone.y, drone.radius * 1.5, next));

        if (!blocked) {
            wall.x = next.x;
            wall.y = next.y;
        }
    });
}

function updateTrap() {
    if (trapSprung || fragments[8].collected) return;

    // Triggered only by approaching the open side from the left.
    if (player.x > 720 && player.x < 789 && player.y > 455) {
        trapSprung = true;
        shake = 8;
        flash = 0.15;
        playTone(80, 0.35, "sawtooth", 0.06);
        showToast("TRAP TRIGGERED // FIND ANOTHER WAY IN", 2500);
    }
}

// ============================================================
// FAKE FRAGMENT, SHOOTER AND PARRY
// ============================================================

function updateFake(dt) {
    alarmTime = Math.max(0, alarmTime - dt);

    if (!fake.triggered && near(fake.x, fake.y, 23)) {
        fake.triggered = true;
        alarmTime = 6;
        drones.forEach(drone => drone.stun = 0);
        shooter.stun = 0;
        shake = 8;
        flash = 0.22;
        for (let i = 0; i < 8; i++) {
            setTimeout(() => playTone(i % 2 ? 620 : 880, 0.2, "square", 0.05), i * 220);
        }
        showToast("FAKE DATA // ALARM TRIGGERED", 2500);
    }
}

function parry() {
    if (state !== "playing" || parryCooldown > 0) return;
    parryTime = 0.2;
    parryCooldown = 0.55;
    playTone(300, 0.05, "triangle");
}

function updateShooter(dt) {
    parryTime = Math.max(0, parryTime - dt);
    parryCooldown = Math.max(0, parryCooldown - dt);
    shooter.stun = Math.max(0, shooter.stun - dt);

    const dist = distance(shooter.x, shooter.y, player.x, player.y);

    if (shooter.stun <= 0) {
        if (alarmTime > 0 && dist > 90) {
            shooter.x += (player.x - shooter.x) / dist * 80 * dt;
            shooter.y += (player.y - shooter.y) / dist * 80 * dt;
        }

        shooter.cooldown -= dt;
        if (shooter.cooldown <= 0 && dist < 320) {
            const angle = Math.atan2(player.y - shooter.y, player.x - shooter.x);
            bullets.push({
                x: shooter.x, y: shooter.y,
                vx: Math.cos(angle) * 210, vy: Math.sin(angle) * 210,
                reflected: false
            });
            shooter.cooldown = 2.2;
            playTone(200, 0.1, "square");
        }

        if (dist < 24) damagePlayer("GUNNER ROBOT");
    }

    bullets = bullets.filter(b => {
        b.x += b.vx * dt;
        b.y += b.vy * dt;

        if (b.x < 30 || b.x > W - 30 || b.y < 30 || b.y > H - 30) return false;

        if (b.reflected) {
            if (distance(b.x, b.y, shooter.x, shooter.y) < 18) {
                shooter.stun = 5;
                addParticles(shooter.x, shooter.y, COLORS.green, 20, 140);
                updateScore(300);
                return false;
            }
            return true;
        }

        const toPlayer = distance(b.x, b.y, player.x, player.y);

        if (parryTime > 0 && toPlayer < 42) {
            const angle = Math.atan2(shooter.y - b.y, shooter.x - b.x);
            b.vx = Math.cos(angle) * 420;
            b.vy = Math.sin(angle) * 420;
            b.reflected = true;
            addFloatingText(player.x, player.y - 28, "PARRY!", COLORS.green);
            playTone(900, 0.12, "square", 0.05);
            return true;
        }

        if (allObstacles().some(o => circleRect(b.x, b.y, 4, o))) return false;

        if (toPlayer < 13) {
            damagePlayer("GUNNER SHOT");
            return false;
        }
        return true;
    });
}

function drawShooter() {
    // Fake fragment: looks real, but flickers now and then.
    if (!fake.triggered && elapsed % 2.5 > 0.12) {
        ctx.fillStyle = "#1477b9";
        ctx.fillRect(fake.x - 8, fake.y - 8, 16, 16);
        ctx.fillStyle = COLORS.cyan;
        ctx.fillRect(fake.x - 5, fake.y - 5, 10, 10);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(fake.x - 2, fake.y - 2, 4, 4);
    }

    const stunned = shooter.stun > 0;
    ctx.fillStyle = stunned ? COLORS.purple : "#a5485a";
    ctx.fillRect(shooter.x - 12, shooter.y - 12, 24, 24);
    // The eye turns yellow just before it fires.
    ctx.fillStyle = stunned ? COLORS.cyan : shooter.cooldown < 0.5 ? "#ffe45c" : "#2a0a12";
    ctx.fillRect(shooter.x - 5, shooter.y - 5, 10, 10);

    bullets.forEach(b => {
        ctx.fillStyle = b.reflected ? COLORS.green : "#ffe45c";
        ctx.fillRect(b.x - 4, b.y - 4, 8, 8);
    });

    if (parryTime > 0) {
        ctx.strokeStyle = COLORS.green;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(player.x, player.y, 28, 0, Math.PI * 2);
        ctx.stroke();
    }
}

// ============================================================
// SECURITY SYSTEMS
// ============================================================

function updateSecurity(dt) {
    lasers.forEach(laser => {
        const cycle = (elapsed + laser.phase) % 4.2;
        laser.active = cycle > 1.05 && cycle < 3.35;
    });

    doors.forEach(door => {
        const cycle = (elapsed + door.phase) % 5;
        door.open = cycle > 2.1 && cycle < 3.8;
    });

    cameras.forEach(camera => {
        if (camera.empUntil && elapsed < camera.empUntil) return;

        camera.angle = camera.base +
            Math.sin(elapsed * 0.9 + camera.phase) * camera.sweep;
    });

    updateDrones(dt);
    checkLaserDamage();
    checkCameraDetection(dt);
}

function updateDrones(dt) {
    drones.forEach((drone, index) => {
        if (drone.stun > 0) {
            drone.stun -= dt;
            return;
        }

        const dist = distance(drone.x, drone.y, player.x, player.y);
        const chaseRange = overloaded ? 270 : 165;

        if (alarmTime > 0 || dist < chaseRange || detection > 0.38) {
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
            speed = alarmTime > 0 ? 120 : overloaded ? 108 : 88;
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

        // A drone already inside a wall after an alarm is allowed to fly out.
        const inside = allObstacles().some(o => circleRect(drone.x, drone.y, drone.radius, o));
        const blocked = alarmTime <= 0 && !inside &&
            allObstacles().some(obstacle => rectsOverlap(droneRect, obstacle));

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

function checkLaserDamage() {
    if (player.invulnerable > 0) return;

    const rect = playerRect();

    for (const laser of lasers) {
        if (!laser.active) continue;
        if (laser.empUntil && elapsed < laser.empUntil) continue;

        if (rectsOverlap(rect, laser)) {
            damagePlayer("LASER GRID");
            break;
        }
    }
}

function checkCameraDetection(dt) {
    let cameraSeesPlayer = false;

    cameras.forEach(camera => {
        if (camera.empUntil && elapsed < camera.empUntil) return;

        const dx = player.x - camera.x;
        const dy = player.y - camera.y;
        const dist = Math.hypot(dx, dy);

        if (dist > camera.range) return;

        const targetAngle = Math.atan2(dy, dx);
        let difference = targetAngle - camera.angle;

        while (difference > Math.PI) difference -= Math.PI * 2;
        while (difference < -Math.PI) difference += Math.PI * 2;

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

    if (detection >= 1) {
        if (player.invulnerable <= 0) {
            damagePlayer("SECURITY DETECTED");
            detection = 0.45;
        }
    }
}

function damagePlayer(reason) {
    if (player.invulnerable > 0 || state !== "playing") return;

    lives--;
    player.invulnerable = 1.35;
    shake = 8;
    flash = 0.22;

    addParticles(player.x, player.y, COLORS.red, 16, 130);
    addFloatingText(player.x, player.y - 25, "-1 INTEGRITY", COLORS.red);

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

            showToast("DATA FRAGMENT " + fragmentsCollected + " / 9 ACQUIRED");
            updateHUD();

            if (fragmentsCollected === 9) {
                showToast("ALL 9 FRAGMENTS FOUND // VAULT TERMINAL UNLOCKED", 2800);
                addFloatingText(terminal.x, terminal.y - 35, "ROOT ACCESS READY", COLORS.green);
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

    if (fragmentsCollected < 9 && near(terminal.x, terminal.y, 55)) {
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
    if (!vaultOpen || artifactTaken) return;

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
    if (!artifactTaken) return;

    const timeBonus = Math.floor(timeLeft * 100);
    const cleanBonus = lives * 500;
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
}

function startHack() {
    if (state !== "playing" || vaultOpen) return;

    state = "hacking";
    hackSequence = [];
    hackInput = [];
    hackAttempts = 3;
    hackLocked = true;

    const sequenceLength = 4;
    for (let i = 0; i < sequenceLength; i++) {
        let next = Math.floor(Math.random() * 9);

        while (hackSequence.length > 0 && hackSequence[hackSequence.length - 1] === next) {
            next = Math.floor(Math.random() * 9);
        }

        hackSequence.push(next);
    }

    $("hackAttempts").textContent = hackAttempts;
    $("hackSequenceLength").textContent = sequenceLength + " NODES";
    $("hackStatus").textContent = "MEMORIZE THE SEQUENCE";

    ui.hackScreen.classList.remove("hidden");

    const cells = [...document.querySelectorAll(".hack-cell")];
    cells.forEach(cell => {
        cell.classList.remove("lit");
        cell.disabled = true;
    });

    clearHackTimers();

    let delay = 650;

    hackSequence.forEach((node, index) => {
        const onTimer = setTimeout(() => {
            cells[node].classList.add("lit");
            playTone(500 + node * 35, 0.12, "sine");
        }, delay);

        const offTimer = setTimeout(() => {
            cells[node].classList.remove("lit");
        }, delay + 350);

        hackTimers.push(onTimer, offTimer);
        delay += 620;
    });

    const readyTimer = setTimeout(() => {
        hackLocked = false;
        $("hackStatus").textContent = "ENTER THE SEQUENCE";
        cells.forEach(cell => cell.disabled = false);
    }, delay + 100);

    hackTimers.push(readyTimer);
}

function hackCellPressed(index) {
    if (state !== "hacking" || hackLocked) return;

    const cells = [...document.querySelectorAll(".hack-cell")];
    const cell = cells[index];

    cell.classList.add("lit");
    setTimeout(() => cell.classList.remove("lit"), 150);

    playTone(350 + index * 45, 0.07, "square");

    const expected = hackSequence[hackInput.length];

    if (index === expected) {
        hackInput.push(index);

        if (hackInput.length === hackSequence.length) {
            hackingSucceeded();
        }
    } else {
        hackAttempts--;
        $("hackAttempts").textContent = hackAttempts;
        $("hackStatus").textContent = "ACCESS ERROR // TRY AGAIN";
        hackInput = [];
        playTone(120, 0.2, "sawtooth");

        if (hackAttempts <= 0) {
            hackFailed();
        } else {
            hackLocked = true;
            setTimeout(() => {
                hackSequence = [];
                for (let i = 0; i < 4; i++) {
                    hackSequence.push(Math.floor(Math.random() * 9));
                }

                $("hackStatus").textContent = "NEW SEQUENCE // MEMORIZE";
                cells.forEach(button => {
                    button.disabled = true;
                    button.classList.remove("lit");
                });

                clearHackTimers();

                let delay = 500;
                hackSequence.forEach(node => {
                    hackTimers.push(setTimeout(() => {
                        cells[node].classList.add("lit");
                        playTone(500 + node * 35, 0.12, "sine");
                    }, delay));

                    hackTimers.push(setTimeout(() => {
                        cells[node].classList.remove("lit");
                    }, delay + 350));

                    delay += 620;
                });

                hackTimers.push(setTimeout(() => {
                    hackLocked = false;
                    hackInput = [];
                    $("hackStatus").textContent = "ENTER THE SEQUENCE";
                    cells.forEach(button => button.disabled = false);
                }, delay + 100));
            }, 450);
        }
    }
}

function hackingSucceeded() {
    clearHackTimers();
    state = "playing";
    vaultOpen = true;
    overloaded = true;

    ui.hackScreen.classList.add("hidden");

    updateScore(2000);
    addParticles(terminal.x, terminal.y, COLORS.green, 35, 180);
    addFloatingText(terminal.x, terminal.y - 25, "ROOT ACCESS", COLORS.green);

    playHackSuccess();
    showToast("VAULT UNLOCKED // NINEFOLD OVERLOAD", 2800);

    ui.missionStatus.textContent = "VAULT BREACHED // STEAL THE CORE";
}

function hackFailed() {
    clearHackTimers();
    ui.hackScreen.classList.add("hidden");
    state = "playing";

    detection = Math.max(detection, 0.65);
    showToast("HACK FAILED // SECURITY ALERT");
    shake = 7;
    flash = 0.2;

    drones.forEach(drone => {
        drone.alert = true;
    });
}

function cancelHack() {
    if (state !== "hacking") return;

    clearHackTimers();
    state = "playing";
    ui.hackScreen.classList.add("hidden");
    showToast("HACK ABORTED");
}

// ============================================================
// HUD AND GAME END
// ============================================================

function updateHUD() {
    ui.timer.textContent = Math.max(0, timeLeft).toFixed(1);
    ui.timer.classList.toggle("danger", timeLeft < 15);

    ui.lives.textContent = Array.from({ length: MAX_LIVES }, (_, i) => i < lives ? "♥" : "♡").join(" ");

    ui.fragmentCount.textContent = fragmentsCollected;
    ui.fragmentProgress.style.width = (fragmentsCollected / 9 * 100) + "%";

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
    if (state === "won" || state === "lost") return;

    state = won ? "won" : "lost";
    clearHackTimers();

    ui.pauseScreen.classList.add("hidden");
    ui.hackScreen.classList.add("hidden");
    ui.resultScreen.classList.remove("hidden");

    $("resultIcon").textContent = won ? "✦" : "×";
    $("resultEyebrow").textContent = won ? "OPERATION COMPLETE" : "MISSION COMPROMISED";
    $("resultTitle").innerHTML = won
        ? 'HEIST <span>COMPLETE</span>'
        : 'HEIST <span>FAILED</span>';

    $("resultMessage").textContent = message;
    $("finalScore").textContent = String(score).padStart(6, "0");
    $("finalFragments").textContent = fragmentsCollected + " / 9";
    $("finalTime").textContent = "00:" + String(Math.floor(Math.max(0, timeLeft))).padStart(2, "0");

    ui.missionStatus.textContent = won ? "EXTRACTION SUCCESSFUL" : "MISSION FAILED";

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

    // Floor tiles
    for (let y = 0; y < H; y += 32) {
        for (let x = 0; x < W; x += 32) {
            const alternate = ((x / 32 + y / 32) % 2) === 0;

            ctx.fillStyle = alternate ? COLORS.floor : COLORS.floor2;
            ctx.fillRect(x, y, 32, 32);

            ctx.strokeStyle = "rgba(65, 115, 155, 0.08)";
            ctx.strokeRect(x + 0.5, y + 0.5, 31, 31);
        }
    }

    // Circuit paths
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
        ctx.fillRect(points[points.length - 2] - 2, points[points.length - 1] - 2, 4, 4);
    });

    // Outer border
    ctx.strokeStyle = "#244765";
    ctx.lineWidth = 5;
    ctx.strokeRect(30, 30, W - 60, H - 60);

    ctx.strokeStyle = "rgba(93, 234, 255, .12)";
    ctx.lineWidth = 1;
    ctx.strokeRect(37, 37, W - 74, H - 74);

    // Decorative corner lights
    const corners = [
        [42, 42], [W - 50, 42], [42, H - 50], [W - 50, H - 50]
    ];

    corners.forEach(([x, y]) => {
        ctx.fillStyle = COLORS.cyan;
        ctx.fillRect(x, y, 8, 8);
    });
}

function drawWalls() {
    walls.forEach(wall => {
        ctx.fillStyle = COLORS.wall;
        ctx.fillRect(wall.x, wall.y, wall.w, wall.h);

        ctx.fillStyle = COLORS.wallEdge;
        ctx.fillRect(wall.x, wall.y, wall.w, 3);
        ctx.fillRect(wall.x, wall.y, 3, wall.h);

        ctx.fillStyle = "rgba(0,0,0,.25)";
        ctx.fillRect(wall.x + wall.w - 3, wall.y + 3, 3, Math.max(0, wall.h - 3));
        ctx.fillRect(wall.x + 3, wall.y + wall.h - 3, Math.max(0, wall.w - 3), 3);

        if (wall.warn > 0) {
            // Flash just before the wall moves.
            ctx.fillStyle = "rgba(255,228,92,.75)";
            ctx.fillRect(wall.x, wall.y, wall.w, wall.h);
        }

        if (wall.shifting) {
            // Purple outline marks walls that can move.
            ctx.strokeStyle = "rgba(183,138,255,.6)";
            ctx.lineWidth = 1;
            ctx.strokeRect(wall.x + 0.5, wall.y + 0.5, wall.w - 1, wall.h - 1);
        }

        if (wall.w > wall.h) {
            for (let x = wall.x + 12; x < wall.x + wall.w - 5; x += 20) {
                ctx.fillStyle = "#385873";
                ctx.fillRect(x, wall.y + 7, 5, 3);
            }
        }
    });
}

function drawDoors() {
    if (trapSprung) {
        ctx.fillStyle = COLORS.red;
        ctx.fillRect(trapGate.x, trapGate.y, trapGate.w, trapGate.h);
    }

    doors.forEach(door => {
        ctx.fillStyle = door.open ? "rgba(82,245,178,.13)" : "#344a62";
        ctx.fillRect(door.x, door.y, door.w, door.h);

        if (!door.open) {
            ctx.fillStyle = COLORS.red;
            if (door.w < door.h) {
                for (let y = door.y + 5; y < door.y + door.h - 3; y += 12) {
                    ctx.fillRect(door.x + 3, y, door.w - 6, 5);
                }
            } else {
                for (let x = door.x + 5; x < door.x + door.w - 3; x += 12) {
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
        const disabled = laser.empUntil && elapsed < laser.empUntil;

        if (!laser.active || disabled) {
            ctx.fillStyle = disabled ? "rgba(183,138,255,.2)" : "rgba(255,82,110,.12)";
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
        const disabled = camera.empUntil && elapsed < camera.empUntil;

        ctx.save();

        if (!disabled) {
            ctx.fillStyle = "rgba(255,82,110,.075)";
            ctx.beginPath();
            ctx.moveTo(camera.x, camera.y);
            ctx.arc(camera.x, camera.y, camera.range, camera.angle - .42, camera.angle + .42);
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

    ctx.fillStyle = fragmentsCollected === 9 ? COLORS.green : COLORS.blue;
    ctx.fillRect(-11, -7, 22, 13);

    ctx.fillStyle = "#071a2c";
    ctx.fillRect(-7, -4, 14, 7);

    ctx.fillStyle = fragmentsCollected === 9 ? COLORS.green : COLORS.cyan;
    for (let i = 0; i < 3; i++) {
        ctx.fillRect(-5 + i * 5, -2, 2, 3);
    }

    ctx.fillStyle = "#a6cce4";
    ctx.fillRect(-4, 14, 8, 4);

    ctx.restore();

    ctx.fillStyle = fragmentsCollected === 9 ? COLORS.green : "#8ba5be";
    ctx.font = "9px monospace";
    ctx.textAlign = "center";
    ctx.fillText("ROOT TERMINAL", terminal.x, terminal.y - 25);
}

function drawVault() {
    ctx.save();
    ctx.translate(vault.x, vault.y);

    const pulse = Math.sin(elapsed * 3) * 2;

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
    ctx.fillText(vaultOpen ? "VAULT OPEN" : "NINEFOLD VAULT", vault.x, vault.y - 34);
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
    ctx.strokeRect(-22 - pulse, -22 - pulse, 44 + pulse * 2, 44 + pulse * 2);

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
    if (player.invulnerable > 0 && Math.floor(elapsed * 14) % 2 === 0) {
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

    const walk = player.moving ? Math.sin(player.walkFrame) * 2 : 0;

    // Shadow
    ctx.fillStyle = "rgba(0,0,0,.35)";
    ctx.fillRect(-10, 10, 20, 5);

    // Backpack
    ctx.fillStyle = "#174d83";
    ctx.fillRect(-10, -5, 6, 13);

    // Legs
    ctx.fillStyle = "#193d69";
    ctx.fillRect(-7, 6 + walk, 6, 9);
    ctx.fillRect(2, 6 - walk, 6, 9);

    // Boots
    ctx.fillStyle = "#a8c9e5";
    ctx.fillRect(-8, 13 + walk, 7, 3);
    ctx.fillRect(2, 13 - walk, 7, 3);

    // Body
    ctx.fillStyle = "#1975b8";
    ctx.fillRect(-9, -7, 18, 15);

    ctx.fillStyle = "#48c5ed";
    ctx.fillRect(-7, -6, 14, 3);

    // Belt
    ctx.fillStyle = "#102a45";
    ctx.fillRect(-8, 5, 16, 3);

    // Head
    ctx.fillStyle = "#d6a77d";
    ctx.fillRect(-7, -18, 14, 12);

    // Hair / hood
    ctx.fillStyle = "#15283e";
    ctx.fillRect(-8, -20, 16, 6);
    ctx.fillRect(-9, -16, 3, 8);
    ctx.fillRect(6, -16, 3, 8);

    // Eye
    ctx.fillStyle = "#061321";
    ctx.fillRect(player.facing > 0 ? 2 : -4, -13, 3, 3);

    // Wrist device
    ctx.fillStyle = COLORS.cyan;
    ctx.fillRect(player.facing > 0 ? 7 : -10, -2, 3, 5);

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
        ctx.globalAlpha = clamp(particle.life / particle.maxLife, 0, 1);
        ctx.fillStyle = particle.color;
        ctx.fillRect(particle.x, particle.y, particle.size, particle.size);
    });

    ctx.globalAlpha = 1;

    floatingTexts.forEach(item => {
        ctx.globalAlpha = clamp(item.life / item.maxLife, 0, 1);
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

    // EMP charges
    ctx.fillStyle = "rgba(4,12,23,.82)";
    ctx.fillRect(790, 42, 122, 24);

    ctx.strokeStyle = "rgba(183,138,255,.35)";
    ctx.strokeRect(790, 42, 122, 24);

    ctx.fillStyle = COLORS.purple;
    ctx.fillText("EMP: " + player.empCharges, 802, 58);

    // Overload status
    if (overloaded) {
        ctx.fillStyle = "rgba(255,82,110,.12)";
        ctx.fillRect(0, 0, W, 5);

        ctx.fillStyle = COLORS.red;
        ctx.fillRect(0, 0, W * (0.4 + Math.sin(elapsed * 8) * 0.08), 3);
    }
}

function drawWorld() {
    ctx.save();

    if (shake > 0) {
        ctx.translate(random(-shake, shake), random(-shake, shake));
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
    drawShooter();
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
            ui.interactionPrompt.innerHTML = 'PRESS <b>E</b> TO HACK TERMINAL';
        } else if (interaction === "artifact") {
            ui.interactionPrompt.innerHTML = 'PRESS <b>E</b> TO STEAL CORE';
        } else {
            ui.interactionPrompt.innerHTML = 'PRESS <b>E</b> TO EXTRACT';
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
    timeLeft -= dt;

    if (timeLeft <= 0) {
        timeLeft = 0;
        updateHUD();
        endGame(false, "Time expired. The security system sealed the facility.");
        return;
    }

    updatePlayer(dt);
    updateShiftingWalls(dt);
    updateTrap();
    updateFake(dt);
    updateSecurity(dt);
    updateShooter(dt);
    updateFragments();
    updateEffects(dt);
    updateInteractionPrompt();

    if (overloaded) {
        // The final security phase becomes more dangerous.
        if (Math.floor(elapsed * 2) % 12 === 0) {
            // Intentionally reserved for the animated overload atmosphere.
        }
    }

    updateHUD();
}

function render() {
    if (state === "menu") {
        drawWorld();
        return;
    }

    drawWorld();
}

function gameLoop(timestamp) {
    const dt = Math.min((timestamp - lastTime) / 1000 || 0, 0.04);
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
        "arrowup", "arrowdown", "arrowleft", "arrowright", " "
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

    if (key === "enter" && state === "menu") {
        startGame();
        return;
    }

    if (key === "enter" && (state === "won" || state === "lost")) {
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

    if (key === "j" && !keys[key]) {
        parry();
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
    $("soundButton").style.color = soundEnabled ? COLORS.cyan : "#71859e";

    if (soundEnabled) playTone(660, 0.08);
});

document.querySelectorAll(".hack-cell").forEach(cell => {
    cell.addEventListener("click", () => {
        hackCellPressed(Number(cell.dataset.cell));
    });
});

// ============================================================
// INITIALIZE
// ============================================================

function initialDraw() {
    drawWorld();
    updateHUD();
}

initialDraw();
lastTime = performance.now();
requestAnimationFrame(gameLoop);
