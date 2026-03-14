const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const { WebcastPushConnection } = require("tiktok-live-connector");
require("dotenv").config();
const path = require("path");


const app = express();
// Serve static frontend files
app.use(express.static(path.join(__dirname, "../client")));

const server = http.createServer(app);
const io = new Server(server);
// const io = new Server(server, {
//   cors: {
//     origin: [
//       "http://127.0.0.1:5500",
//       "http://localhost:5500",
//       // "https://inconvincible-francisco-noncondimental.ngrok-free.dev"
//     ],
//     methods: ["GET", "POST"]
//   }
// });

// ===============================
// ⚙️ CONFIG
// ===============================
const PORT = process.env.PORT || 3131;
const TEST_MODE = process.env.TEST_MODE === "true";
const tiktokUsername = process.env.TIKTOK_USERNAME;

// Gift → Team mapping
const giftTeamMap = {
  Rose: "girls",
  Teddy: "boys"
};

// ===============================
// 🎮 FAKE GIFT GENERATOR
// ===============================
if (TEST_MODE) {
  console.log("🧪 TEST MODE ENABLED");

  const fakeUsers = [
    { username: "Ali", profile: "https://i.pravatar.cc/40?u=ali" },
    { username: "Sara", profile: "https://i.pravatar.cc/40?u=sara" },
    { username: "John", profile: "https://i.pravatar.cc/40?u=john" },
    { username: "Mina", profile: "https://i.pravatar.cc/40?u=mina" },
    { username: "David", profile: "https://i.pravatar.cc/40?u=david" }
  ];

  const teams = ["boys", "girls"];

  setInterval(() => {
    const team = teams[Math.floor(Math.random() * teams.length)];
    const user = fakeUsers[Math.floor(Math.random() * fakeUsers.length)];

    io.emit("spawnApple", {
      team,
      username: user.username,
      profile: user.profile,
      gift: team === "boys" ? "🧸" : "🌹",
      message: team === "boys" ? "Sent an 🧸!" : "Sent a 🌹!"
    });

    console.log(`🎁 Fake gift from ${user.username} → ${team}`);
  }, 1000);

  // Manual test route
  app.get("/fake/:team/:username", (req, res) => {
    const { team, username } = req.params;
    const user = { username, profile: `https://i.pravatar.cc/40?u=${username}` };

    io.emit("spawnApple", {
      team,
      username: user.username,
      profile: user.profile,
      gift: team === "boys" ? "🍎" : "🎂",
      message: team === "boys" ? "Sent an apple!" : "Sent a cake!"
    });

    console.log(`🎁 Manual fake gift from ${username} → ${team}`);
    res.json({ success: true });
  });

} else {
  // ===============================
  // 🎥 REAL TIKTOK CONNECTION
  // ===============================
  if (!tiktokUsername) {
    console.error("❌ TIKTOK_USERNAME not set in .env!");
    process.exit(1);
  }

  const connection = new WebcastPushConnection(tiktokUsername);

  const connectTikTok = async () => {
    try {
      const state = await connection.connect();
      console.log("✅ Connected to TikTok Live!");
      console.log("Room ID:", state.roomId);
    } catch (err) {
      console.error("❌ User is NOT live or username invalid.", err.message);
      setTimeout(connectTikTok, 5000); // Retry
    }
  };

  connectTikTok();

  connection.on("gift", data => {
    // Only process the final gift in a combo
    if (!data.repeatEnd) return;

    const team = giftTeamMap[data.giftName];
    if (!team) return; // Ignore gifts not mapped

    io.emit("spawnApple", {
      team,
      username: data.uniqueId,
      profile: data.profilePicture || "https://via.placeholder.com/40",
      gift: data.giftName,
      message: `Sent a ${data.giftName}!`
    });

    console.log(`🎁 Real gift from ${data.uniqueId} → ${team}`);
  });

  connection.on("disconnected", () => {
    console.warn("⚠️ Disconnected from TikTok Live. Reconnecting in 5s...");
    setTimeout(connectTikTok, 5000);
  });
}

// ===============================
// 🔌 SOCKET CONNECTIONS
// ===============================
io.on("connection", socket => {
  console.log("⚡ Client connected:", socket.id);

  socket.on("eaten", data => {
    console.log("🍽️ Snake ate for team:", data);
    io.emit("snakeAte", data); // Broadcast to all clients
  });

  socket.on("disconnect", () => {
    console.log("⚠️ Client disconnected:", socket.id);
  });
});

// ===============================
// 🚀 START SERVER
// ===============================
server.listen(PORT, () => {
  console.log("🚀 Server running on port " + PORT);
});