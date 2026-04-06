import dotenv from "dotenv";
import { Server } from "socket.io";
import { createServer } from "http";
import { createClient } from "@supabase/supabase-js";
import { PlcManager } from "./services/plc-manager";

dotenv.config();

const SUPABASE_URL = process.env.SUPABASE_URL || "";
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const PORT = process.env.PORT || 8080;

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
const httpServer = createServer();
const io = new Server(httpServer, {
  cors: {
    origin: process.env.GATEWAY_CORS_ORIGIN || "*",
    methods: ["GET", "POST"]
  }
});

const plcManager = new PlcManager(supabase, io);

async function start() {
  console.log("Starting PLC Gateway Service...");
  
  // Load configuration from Supabase
  await plcManager.loadConfig();
  
  // Start PLC workers
  plcManager.startAll();

  io.on("connection", (socket) => {
    console.log(`Client connected: ${socket.id}`);
    
    socket.on("subscribe", (data) => {
      const { plcIds, tags } = data;
      console.log(`Client ${socket.id} subscribing to tags for PLCs: ${plcIds.join(", ")}`);
      // Join rooms based on PLC IDs
      plcIds.forEach((id: string) => socket.join(`plc:${id}`));
    });

    socket.on("disconnect", () => {
      console.log(`Client disconnected: ${socket.id}`);
    });
  });

  httpServer.listen(PORT, () => {
    console.log(`Gateway server listening on port ${PORT}`);
  });
}

start().catch(console.error);
