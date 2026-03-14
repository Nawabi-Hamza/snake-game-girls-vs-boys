// Connect to Socket.IO
const socket = io();

// SCORES
let boysScore = 0;
let girlsScore = 0;

// Leaderboard
let leaderboard = {};
let latestUsersOrder = [];

// GRID SETTINGS
const GRID_SIZE = 12;
const containerWidth = Math.min(window.innerWidth - 40, 420);
const TILE_SIZE = Math.floor(containerWidth / GRID_SIZE);
const GAME_SIZE = TILE_SIZE * GRID_SIZE;

// SOUND
const giftSound = new Audio("https://actions.google.com/sounds/v1/cartoon/clang_and_wobble.ogg");
document.body.addEventListener("click", () => {
    giftSound.play().then(() => giftSound.pause()).catch(() => {});
}, { once: true });

// ======================
// CREATE SNAKE GAME
// ======================
function createSnakeGame(containerId, color) {
    let snake = [];
    let direction = "RIGHT";
    let food = null;

    const config = {
        type: Phaser.AUTO,
        width: GAME_SIZE,
        height: GAME_SIZE,
        scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
        parent: containerId,
        backgroundColor: "#0f172a",
        scene: { preload, create, update }
    };
    const game = new Phaser.Game(config);

    function preload() {}

    function create() {

        // Border
        this.add.rectangle(GAME_SIZE / 2, GAME_SIZE / 2, GAME_SIZE, GAME_SIZE)
            .setStrokeStyle(3, color);

        snake = [
            { x: 0, y: GRID_SIZE - 1 },
            { x: 0, y: GRID_SIZE - 2 },
            { x: 0, y: GRID_SIZE - 3 }
        ];

        direction = "UP";

        this.snakeGraphics = this.add.graphics();

        this.time.addEvent({
            delay: 100,
            loop: true,
            callback: moveSnake,
            callbackScope: this
        });
    }

    function update() {
        drawSnake(this);
    }

    function moveSnake() {
        if (!roundActive) return;

        let head = { ...snake[0] };

        // MOVE
        if (direction === "UP") head.y--;
        else if (direction === "DOWN") head.y++;
        else if (direction === "RIGHT") head.x++;
        else if (direction === "LEFT") head.x--;

        // ==========================
        // PHASE 1: GO UP FIRST
        // ==========================
        if (direction === "UP" && head.y < 0) {
            head.y = 0;
            direction = "RIGHT";
        }

        // ==========================
        // TOP ROW MOVING RIGHT
        // ==========================
        if (direction === "RIGHT" && head.x >= GRID_SIZE) {
            head.x = GRID_SIZE - 1;
            head.y++;             // go down one
            direction = "LEFT";
        }

        // ==========================
        // MOVING LEFT
        // ==========================
        if (direction === "LEFT" && head.x < 0) {
            head.x = 0;
            head.y++;             // go down one
            direction = "RIGHT";
        }

        // ==========================
        // IF HIT BOTTOM → GO UP FINAL
        // ==========================
        if (head.y >= GRID_SIZE) {
            head.y = GRID_SIZE - 1;
            direction = "UP";
        }

        snake.unshift(head);

        // FOOD COLLISION
        if (food && head.x === food.gridX && head.y === food.gridY) {
            giftSound.currentTime = 0;
            giftSound.play().catch(() => {});
            food.sprite.destroy();
            food = null;

            socket.emit("eaten", {
                team: containerId === "boysGame" ? "boys" : "girls"
            });
        } else {
            snake.pop();
        }
    }

    function drawSnake(scene) {
        scene.snakeGraphics.clear();

        snake.forEach((part, index) => {
            const x = part.x * TILE_SIZE;
            const y = part.y * TILE_SIZE;

            // HEAD
            if (index === 0) {
                drawHead(scene, x, y);
            } else {
                scene.snakeGraphics.fillStyle(color, 1);
                scene.snakeGraphics.fillRoundedRect(
                    x + 2,
                    y + 2,
                    TILE_SIZE - 4,
                    TILE_SIZE - 4,
                    10
                );
            }
        });
    }

    function drawHead(scene, x, y) {
        const g = scene.snakeGraphics;

        g.fillStyle(color, 1);
        g.fillRoundedRect(
            x + 1,
            y + 1,
            TILE_SIZE - 2,
            TILE_SIZE - 2,
            14
        );

        // Eye positions based on direction
        let eyeOffset1 = {};
        let eyeOffset2 = {};

        const eyeSize = TILE_SIZE / 6;

        if (direction === "RIGHT") {
            eyeOffset1 = { x: TILE_SIZE - 8, y: 6 };
            eyeOffset2 = { x: TILE_SIZE - 8, y: TILE_SIZE - 12 };
        }
        if (direction === "LEFT") {
            eyeOffset1 = { x: 6, y: 6 };
            eyeOffset2 = { x: 6, y: TILE_SIZE - 12 };
        }
        if (direction === "UP") {
            eyeOffset1 = { x: 6, y: 6 };
            eyeOffset2 = { x: TILE_SIZE - 12, y: 6 };
        }
        if (direction === "DOWN") {
            eyeOffset1 = { x: 6, y: TILE_SIZE - 12 };
            eyeOffset2 = { x: TILE_SIZE - 12, y: TILE_SIZE - 12 };
        }

        g.fillStyle(0xffffff, 1);
        g.fillCircle(x + eyeOffset1.x, y + eyeOffset1.y, eyeSize);
        g.fillCircle(x + eyeOffset2.x, y + eyeOffset2.y, eyeSize);
    }

    function spawnFood(scene, emoji) {
        if (food || !roundActive) return;

        let gridX, gridY;
        let valid = false;

        while (!valid) {
            gridX = Phaser.Math.Between(0, GRID_SIZE - 1);
            gridY = Phaser.Math.Between(0, GRID_SIZE - 1);

            valid = !snake.some(part => part.x === gridX && part.y === gridY);
        }

        const x = gridX * TILE_SIZE + TILE_SIZE / 2;
        const y = gridY * TILE_SIZE + TILE_SIZE / 2;

        food = {
            gridX,
            gridY,
            sprite: scene.add.text(x, y, emoji, {
                fontSize: `${TILE_SIZE * 0.8}px`
            }).setOrigin(0.5)
        };
    }

    // Allow resetting snakes
    return {
        spawn: (emoji) => spawnFood(game.scene.scenes[0], emoji),
        reset: () => {
            snake = [
                { x: 0, y: GRID_SIZE - 1 },
                { x: 0, y: GRID_SIZE - 2 },
                { x: 0, y: GRID_SIZE - 3 }
            ];
            direction = "UP";
            food?.sprite?.destroy();
            food = null;
        }
    };
}

// ======================
// CREATE GAMES
// ======================
const boysGame = createSnakeGame("boysGame", 0x10b981);
const girlsGame = createSnakeGame("girlsGame", 0xec4899);

// ======================
// SOCKET EVENTS
// ======================
socket.on("spawnApple", data => {
    const game = data.team === "boys" ? boysGame : girlsGame;
    const emoji = data.gift || (data.team === "boys" ? "🍎" : "🎂");
    game.spawn(emoji);

    if (!roundActive) return; // ignore scoring during break

    if (data.team === "boys") boysScore++;
    if (data.team === "girls") girlsScore++;

    // Update leaderboard
    const userId = data.username;
    leaderboard[userId] = {
        username: data.username,
        profile: data.profile || "https://via.placeholder.com/40",
        gift: data.gift,
        message: data.message,
        count: leaderboard[userId]?.count ? leaderboard[userId].count + 1 : 1
    };

    updateLeaderboardUI(userId);
    updateScoreUI();
});

// ======================
// LEADERBOARD & SCORE UI
// ======================
function updateScoreUI() {
    const total = boysScore + girlsScore;
    const boysPercent = total === 0 ? 0 : (boysScore / total) * 100;
    const girlsPercent = total === 0 ? 0 : (girlsScore / total) * 100;

    document.getElementById("boysBar").style.width = boysPercent.toFixed(1) + "%";
    document.getElementById("girlsBar").style.width = girlsPercent.toFixed(1) + "%";
    document.getElementById("boysPercentage").innerText = boysPercent.toFixed(1) + "%";
    document.getElementById("girlsPercentage").innerText = girlsPercent.toFixed(1) + "%";

    document.getElementById("boysCount").innerText = boysScore;
    document.getElementById("girlsCount").innerText = girlsScore;
}

// function updateLeaderboardUI(latestUserId = null) {
//     if (!latestUserId) return;

//     latestUsersOrder = latestUsersOrder.filter(id => id !== latestUserId);
//     latestUsersOrder.unshift(latestUserId);
//     latestUsersOrder = latestUsersOrder.slice(0, 3);

//     const leaderboardEl = document.getElementById("leaderboard");

//     latestUsersOrder.forEach((id, index) => {
//         const u = leaderboard[id];

//         let div = leaderboardEl.querySelector(`[data-id="${id}"]`);

//         if (!div) {
//             div = document.createElement("div");
//             div.dataset.id = id;
//             div.className =
//                 "flex items-center gap-3 bg-white/10 backdrop-blur-md p-2 rounded-xl absolute w-full transition-all duration-500 ease-in-out";

//             leaderboardEl.appendChild(div);
//         }

//         div.innerHTML = `
//             <img src="${u.profile}" class="w-10 h-10 rounded-full object-cover border-2 border-white/30">
//             <div class="flex-1">
//                 <div class="flex justify-between items-center">
//                     <span class="font-semibold text-white">${u.username}</span>
//                     <span class="text-sm text-gray-300">${u.count}</span>
//                 </div>
//                 <div class="text-sm text-gray-200">${u.message || u.gift || ''}</div>
//             </div>
//         `;

//         div.style.transform = `translateY(${index * 70}px)`;
//     });
// }

// ======================
// ROUND TIMER & RESET
// ======================
let roundActive = true;
let roundTimer = 120; // 2 min game
let resetTimer = 15;  // 30s break

function startRound() {
    roundActive = true;
    boysScore = 0;
    girlsScore = 0;
    leaderboard = {};
    latestUsersOrder = [];

    boysGame.reset();
    girlsGame.reset();

    timeLeft = roundTimer;
    updateScoreUI();
    updateLeaderboardUI();
}

function endRound() {
    roundActive = false;

    // Determine winner
    let winnerText = "Draw!";
    let winnerEmoji = "🤝";
    if (boysScore > girlsScore) { winnerText = "Boys win!"; winnerEmoji = "🟢"; }
    else if (girlsScore > boysScore) { winnerText = "Girls win!"; winnerEmoji = "💖"; }

    // Show modal
    const modal = document.getElementById("winnerModal");
    const winnerEl = document.getElementById("winnerText");
    const countdownEl = document.getElementById("breakCountdown");
    const emojiEl = document.getElementById("emojiWinner");

    winnerEl.innerText = winnerText;
    emojiEl.innerText = winnerEmoji;
    countdownEl.innerText = resetTimer;

    // Animate scale-in
    const modalContent = modal.firstElementChild;
    modal.classList.remove("hidden");
    setTimeout(() => modalContent.classList.add("scale-100"), 50); // trigger scale animation

    // Countdown for break
    let remaining = resetTimer;
    const interval = setInterval(() => {
        remaining--;
        countdownEl.innerText = remaining;
        if (remaining <= 0) clearInterval(interval);
    }, 1000);

    // After 30s, hide modal and start new round
    setTimeout(() => {
        modalContent.classList.remove("scale-100");
        setTimeout(() => modal.classList.add("hidden"), 300); // fade out
        startRound();
    }, resetTimer * 1000);
}

// Timer interval
let timeLeft = roundTimer;
setInterval(() => {
    if (!roundActive) return;

    timeLeft--;
    const timerEl = document.getElementById("timer");
    timerEl.innerText = timeLeft <= 0 ? "Finished!" : `${timeLeft}s`;

    if (timeLeft <= 0) {
        endRound();
    }
}, 1000);

// Start the first round
startRound();