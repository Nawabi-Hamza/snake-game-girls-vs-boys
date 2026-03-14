// Connect to Socket.IO
const socket = io();

// SCORES
let boysScore = 0;
let girlsScore = 0;

// Leaderboard
let leaderboard = {};
let latestUsersOrder = [];

// GRID SETTINGS
const GRID_SIZE = 15;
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
    let foods = []; // <-- store multiple foods
    let path = [];
    let headIndex = 0;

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
        this.add.rectangle(GAME_SIZE / 2, GAME_SIZE / 2, GAME_SIZE, GAME_SIZE)
            .setStrokeStyle(3, color);
        // Build a Hamiltonian cycle path that visits every grid cell once.
        path = generateHamiltonianCycle(GRID_SIZE);

        // Initialize snake to occupy three consecutive positions on the cycle.
        // Prefer a start index at the right edge where the next step is to the left
        // so the snake will appear coming FROM the right and move leftwards.
        const L = path.length;
        let startIdx = -1;
        for (let i = 0; i < L; i++) {
            const cur = path[i];
            const nxt = path[(i + 1) % L];
            if (cur.x === GRID_SIZE - 1 && cur.y === nxt.y && ((cur.x - nxt.x + GRID_SIZE) % GRID_SIZE) === 1) {
                startIdx = i;
                break;
            }
        }
        if (startIdx === -1) startIdx = path.findIndex(p => p.x === GRID_SIZE - 1 && p.y === 0);
        headIndex = startIdx >= 0 ? startIdx : 0;
        snake = [
            { x: path[headIndex].x, y: path[headIndex].y },
            { x: path[(headIndex - 1 + L) % L].x, y: path[(headIndex - 1 + L) % L].y },
            { x: path[(headIndex - 2 + L) % L].x, y: path[(headIndex - 2 + L) % L].y }
        ];
        // set initial direction toward the next cell so head faces movement source
        const next = path[(headIndex + 1) % L];
        const prev = snake[0];
        if (next.x > prev.x) direction = 'RIGHT';
        else if (next.x < prev.x) direction = 'LEFT';
        else if (next.y > prev.y) direction = 'DOWN';
        else direction = 'UP';
     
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

        // Advance along the Hamiltonian cycle
        const L = path.length;
        headIndex = (headIndex + 1) % L;
        const newHead = { x: path[headIndex].x, y: path[headIndex].y };

        // Determine direction for rendering (taking wrapping into account)
        const prev = snake[0];
        let dx = newHead.x - prev.x;
        let dy = newHead.y - prev.y;
        // wrap adjustments
        if (dx === GRID_SIZE - 1) dx = -1;
        if (dx === -(GRID_SIZE - 1)) dx = 1;
        if (dy === GRID_SIZE - 1) dy = -1;
        if (dy === -(GRID_SIZE - 1)) dy = 1;
        if (dx === 1) direction = 'RIGHT';
        else if (dx === -1) direction = 'LEFT';
        else if (dy === 1) direction = 'DOWN';
        else if (dy === -1) direction = 'UP';

        snake.unshift(newHead);


        // FOOD COLLISION
        for (let i = foods.length - 1; i >= 0; i--) {
            const food = foods[i];
            if (newHead.x === food.gridX && newHead.y === food.gridY) {
                giftSound.currentTime = 0;
                giftSound.play().catch(() => {});
                food.sprite.destroy();
                foods.splice(i, 1); // remove eaten food
                socket.emit("eaten", { team: containerId === "boysGame" ? "boys" : "girls" });

                // Snake grows by **not popping the tail**
                return;
            }
        }

        // If no food eaten, pop tail (normal movement)
        snake.pop();
    }

    function drawSnake(scene) {
        scene.snakeGraphics.clear();
        snake.forEach((part, index) => {
            const x = part.x * TILE_SIZE;
            const y = part.y * TILE_SIZE;
            if (index === 0) drawHead(scene, x, y);
            else {
                scene.snakeGraphics.fillStyle(color, 1);
                scene.snakeGraphics.fillRoundedRect(x + 2, y + 2, TILE_SIZE - 4, TILE_SIZE - 4, 10);
            }
        });
    }

    function drawHead(scene, x, y) {
        const g = scene.snakeGraphics;
        g.fillStyle(color, 1);
        g.fillRoundedRect(x + 1, y + 1, TILE_SIZE - 2, TILE_SIZE - 2, 14);

        // eyes
        let eyeOffset1 = {}, eyeOffset2 = {};
        const eyeSize = TILE_SIZE / 6;
        if (direction === "RIGHT") { eyeOffset1 = {x: TILE_SIZE-8, y:6}; eyeOffset2 = {x:TILE_SIZE-8, y:TILE_SIZE-12}; }
        if (direction === "LEFT") { eyeOffset1 = {x:6,y:6}; eyeOffset2 = {x:6,y:TILE_SIZE-12}; }
        if (direction === "UP") { eyeOffset1 = {x:6,y:6}; eyeOffset2 = {x:TILE_SIZE-12,y:6}; }
        if (direction === "DOWN") { eyeOffset1 = {x:6,y:TILE_SIZE-12}; eyeOffset2 = {x:TILE_SIZE-12,y:TILE_SIZE-12}; }
        g.fillStyle(0xffffff,1);
        g.fillCircle(x+eyeOffset1.x, y+eyeOffset1.y, eyeSize);
        g.fillCircle(x+eyeOffset2.x, y+eyeOffset2.y, eyeSize);
    }

    function spawnFood(scene, emoji) {
        if (!roundActive) return;

        let gridX, gridY, valid = false;
        while (!valid) {
            gridX = Phaser.Math.Between(0, GRID_SIZE - 1);
            gridY = Phaser.Math.Between(0, GRID_SIZE - 1);
            valid = !snake.some(part => part.x === gridX && part.y === gridY) &&
                    !foods.some(f => f.gridX === gridX && f.gridY === gridY);
        }

        const x = gridX * TILE_SIZE + TILE_SIZE / 2;
        const y = gridY * TILE_SIZE + TILE_SIZE / 2;

        foods.push({
            gridX,
            gridY,
            sprite: scene.add.text(x, y, emoji, {
                fontSize: `${TILE_SIZE * 0.8}px`
            }).setOrigin(0.5)
        });
    }

    // Generate a Hamiltonian cycle for even-sized square grids.
    // Construction: for each row push all but last column in serpentine order,
    // then traverse the last column bottom->top to close the loop. Works for even N.
    function generateHamiltonianCycle(N) {
        const p = [];
        for (let y = 0; y < N; y++) {
            if (y % 2 === 0) {
                for (let x = 0; x < N - 1; x++) p.push({ x, y });
            } else {
                for (let x = N - 2; x >= 0; x--) p.push({ x, y });
            }
        }
        for (let y = N - 1; y >= 0; y--) p.push({ x: N - 1, y });
        return p;
    }

    return {
        spawn: (emoji) => spawnFood(game.scene.scenes[0], emoji),
        reset: () => {
            // Reinitialize snake on the Hamiltonian path if available
            if (path && path.length === GRID_SIZE * GRID_SIZE) {
                        // pick a start index on the path that results in leftward first move
                        const L = path.length;
                        let startIdx = -1;
                        for (let i = 0; i < L; i++) {
                            const cur = path[i];
                            const nxt = path[(i + 1) % L];
                            if (cur.x === GRID_SIZE - 1 && cur.y === nxt.y && ((cur.x - nxt.x + GRID_SIZE) % GRID_SIZE) === 1) {
                                startIdx = i;
                                break;
                            }
                        }
                        if (startIdx === -1) startIdx = 0;
                        headIndex = startIdx;
                        const L2 = path.length;
                        snake = [
                            { x: path[headIndex].x, y: path[headIndex].y },
                            { x: path[(headIndex - 1 + L2) % L2].x, y: path[(headIndex - 1 + L2) % L2].y },
                            { x: path[(headIndex - 2 + L2) % L2].x, y: path[(headIndex - 2 + L2) % L2].y }
                        ];
                // set a default direction toward next cell
                const next = path[(headIndex + 1) % L];
                const prev = snake[0];
                if (next.x > prev.x) direction = 'RIGHT';
                else if (next.x < prev.x) direction = 'LEFT';
                else if (next.y > prev.y) direction = 'DOWN';
                else direction = 'UP';
            } else {
                snake = [
                    { x: 0, y: GRID_SIZE - 1 },
                    { x: 0, y: GRID_SIZE - 2 },
                    { x: 0, y: GRID_SIZE - 3 }
                ];
                direction = "UP";
            }
            // destroy all foods
            foods.forEach(f => f.sprite.destroy());
            foods = [];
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
    const emoji = data.gift || "🍎";

    if (!roundActive) return; // ignore during break

    // Special gifts
    if ((data.gift === "🧸" && data.team === "boys") || (data.gift === "🌹" && data.team === "girls")) {
        for (let i = 0; i < 5; i++) {
            game.spawn("🍎");
        }
        // Increase score by 5
        if (data.team === "boys") boysScore += 5;
        if (data.team === "girls") girlsScore += 5;
    } else {
        // Normal single spawn
        game.spawn(emoji);

        if (data.team === "boys") boysScore++;
        if (data.team === "girls") girlsScore++;
    }

    // Update leaderboard
    const userId = data.username;
    leaderboard[userId] = {
        username: data.username,
        profile: data.profile || "https://via.placeholder.com/40",
        gift: data.gift,
        message: data.message,
        count: leaderboard[userId]?.count ? leaderboard[userId].count + 1 : 1
    };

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
    // updateLeaderboardUI();
}

function endRound() {
    roundActive = false;

    // Determine winner
    let winnerText = "Draw!";
    let winnerEmoji = "🤝";
    if (boysScore > girlsScore) { winnerText = "Boys win!"; winnerEmoji = "👑"; }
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