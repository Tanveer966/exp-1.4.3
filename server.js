require("dotenv").config();
console.log("URL:", process.env.UPSTASH_REDIS_REST_URL);
console.log("TOKEN:", process.env.UPSTASH_REDIS_REST_TOKEN);
console.log("TOKEN LENGTH:", process.env.UPSTASH_REDIS_REST_TOKEN?.length);
const express = require("express");
const { Redis } = require("@upstash/redis");
const { v4: uuidv4 } = require("uuid");

const app = express();
app.use(express.json());

// ✅ Upstash Redis (REST)
const redisClient = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.UPSTASH_REDIS_REST_TOKEN,
});

const TOTAL_SEATS = 100;

// Initialize seats if not exists
async function initializeSeats() {
  const seatsExist = await redisClient.get("available_seats");
  if (!seatsExist) {
    await redisClient.set("available_seats", TOTAL_SEATS);
  }
}

app.post("/api/book", async (req, res) => {
  const lockKey = "seat_lock";
  const lockValue = uuidv4();

  try {
    // Simple lock using setnx logic
    const lock = await redisClient.set(lockKey, lockValue, { nx: true });

    if (!lock) {
      return res.status(429).json({
        success: false,
        message: "System busy. Try again."
      });
    }

    let seats = parseInt(await redisClient.get("available_seats"));

    if (seats <= 0) {
      return res.status(400).json({
        success: false,
        message: "No seats available"
      });
    }

    seats -= 1;
    await redisClient.set("available_seats", seats);

    res.json({
      success: true,
      bookingId: uuidv4(),
      remainingSeats: seats
    });

  } catch (err) {
    res.status(500).json({ error: "Internal Server Error" });
  } finally {
    await redisClient.del(lockKey);
  }
});

app.get("/", (req, res) => {
  res.send("Concurrent Ticket Booking System Running");
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, async () => {
  await initializeSeats();
  console.log(`Server running on port ${PORT}`);
});