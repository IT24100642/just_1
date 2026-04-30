import "dotenv/config";
import { bootstrapData } from "./seed/bootstrap.js";
import app from "./app.js";
import { connectDb } from "./config/db.js";

const PORT = Number(process.env.PORT || 5000);

async function main() {
  let dbConnected = false;
  try {
    await connectDb();
    dbConnected = true;
    await bootstrapData();
  } catch (err) {
    console.error("MongoDB connection failed; starting API without DB.");
    console.error(err);
  }

  const startServer = (port, attemptsLeft = 10) => {
    const server = app.listen(port, () => {
      console.log(`API http://localhost:${port}`);
      if (!dbConnected) {
        console.log("DB: disconnected (some endpoints will fail until MongoDB connects)");
      }
    });

    server.on("error", (err) => {
      if (err?.code === "EADDRINUSE" && attemptsLeft > 0) {
        const nextPort = port + 1;
        console.warn(`Port ${port} in use; trying ${nextPort}...`);
        server.close(() => startServer(nextPort, attemptsLeft - 1));
        return;
      }
      throw err;
    });
  };

  startServer(PORT);
}

main().catch((err) => {
  console.error(err);
  console.error("Fatal startup error (API not running).");
});

