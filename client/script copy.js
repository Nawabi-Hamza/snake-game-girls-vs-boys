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
        // Container border
        this.add.rectangle(GAME_SIZE / 2, GAME_SIZE / 2, GAME_SIZE, GAME_SIZE)
            .setStrokeStyle(3, color);

        // Initial snake
        snake = [
            { x: 0, y: 0 },
            { x: 1, y: 0 },
            { x: 2, y: 0 }
        ];

        this.snakeGraphics = this.add.graphics();

        // this.time.addEvent({ delay: 100, loop: true, callback: moveSnake, callbackScope: this });
        this.time.addEvent({
            delay: 200,
            loop: true,
            callbackScope: this,
            callback: () => {
                const directions = ["UP","DOWN","LEFT","RIGHT"];
                const newDir = Phaser.Utils.Array.GetRandom(directions);

                // Prevent reversing
                if (
                    (direction === "LEFT" && newDir === "RIGHT") ||
                    (direction === "RIGHT" && newDir === "LEFT") ||
                    (direction === "UP" && newDir === "DOWN") ||
                    (direction === "DOWN" && newDir === "UP")
                ) return;

                direction = newDir;
            }
        });
    }

    function update() {
        drawSnake(this);
    }

    function moveSnake() {
        if (!roundActive) return;

        let head = { ...snake[0] };

        // Move head based on direction
        if (direction === "RIGHT") head.x++;
        else if (direction === "LEFT") head.x--;
        else if (direction === "UP") head.y--;
        else if (direction === "DOWN") head.y++;

        // Wall detection + smooth turning
        if (head.x >= GRID_SIZE) {
            head.x = GRID_SIZE - 1;
            direction = "DOWN";
        }
        else if (head.x < 0) {
            head.x = 0;
            direction = "UP";
        }
        else if (head.y >= GRID_SIZE) {
            head.y = GRID_SIZE - 1;
            direction = "LEFT";
        }
        else if (head.y < 0) {
            head.y = 0;
            direction = "RIGHT";
        }

        snake.unshift(head);

        // FOOD COLLISION
        if (food && head.x === food.gridX && head.y === food.gridY) {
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
        const len = snake.length;
        snake.forEach((part, index) => {
            const x = part.x * TILE_SIZE;
            const y = part.y * TILE_SIZE;
            scene.snakeGraphics.fillStyle(color, 1);
            scene.snakeGraphics.fillRoundedRect(x+1, y+1, TILE_SIZE-2, TILE_SIZE-2, 8);
        });
    }

    function spawnFood(scene, emoji) {
        if (food || !roundActive) return; // only one at a time and skip during break

        const gridX = Phaser.Math.Between(0, GRID_SIZE-1);
        const gridY = Phaser.Math.Between(0, GRID_SIZE-1);
        const x = gridX * TILE_SIZE + TILE_SIZE/2;
        const y = gridY * TILE_SIZE + TILE_SIZE/2;

        food = {
            gridX,
            gridY,
            sprite: scene.add.text(x, y, emoji, { fontSize: `${TILE_SIZE * 0.8}px` }).setOrigin(0.5)
        };
    }

    // Allow resetting snakes
    return {
        spawn: (emoji) => spawnFood(game.scene.scenes[0], emoji),
        reset: () => {
            snake = [
                { x:0, y:0 }, { x:1, y:0 }, { x:2, y:0 }
            ];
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

function updateLeaderboardUI(latestUserId) {
    if (!latestUserId) return;

    latestUsersOrder = latestUsersOrder.filter(id => id !== latestUserId);
    latestUsersOrder.push(latestUserId);
    latestUsersOrder = latestUsersOrder.slice(-3);

    const leaderboardEl = document.getElementById("leaderboard");
    leaderboardEl.style.position = "relative";
    leaderboardEl.innerHTML = "";

    latestUsersOrder.forEach((id, index) => {
        const u = leaderboard[id];
        const div = document.createElement("div");
        div.className = "flex items-center gap-3 bg-white/10 backdrop-blur-md p-2 rounded-xl mb-2";
        div.dataset.id = id;

        div.innerHTML = `
            <img src="${u.profile}" alt="Profile" class="w-10 h-10 rounded-full object-cover border-2 border-white/30">
            <div class="flex-1">
                <div class="flex justify-between items-center">
                    <span class="font-semibold text-white">${u.username}</span>
                    <span class="text-sm text-gray-300">${u.count}</span>
                </div>
                <div class="text-sm text-gray-200">${u.message || u.gift || ''}</div>
            </div>
        `;
        div.style.transform = `translateY(${index * 70}px)`;
        div.style.position = "absolute";
        div.style.width = "100%";
        leaderboardEl.appendChild(div);
    });
}

// ======================
// ROUND TIMER & RESET
// ======================
let roundActive = true;
let roundTimer = 10; // 2 min game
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