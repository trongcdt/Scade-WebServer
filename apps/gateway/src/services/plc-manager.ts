import { SupabaseClient } from "@supabase/supabase-js";
import { Server } from "socket.io";
import { PlcWorker } from "../core/polling-engine";
import { PlcConfig, PlcTagConfig } from "@scada/shared-types";

export class PlcManager {
  private workers: Map<string, PlcWorker> = new Map();
  private configurations: PlcConfig[] = [];
  private tags: PlcTagConfig[] = [];

  constructor(
    private supabase: SupabaseClient,
    private io: Server
  ) {}

  async loadConfig() {
    console.log("Loading PLC configurations from Supabase...");
    
    // Mocking config since we don't have a live DB yet
    // In production, this would be: 
    // const { data: plcs } = await this.supabase.from("plcs").select("*").eq("enabled", true);
    // const { data: tags } = await this.supabase.from("plc_tags").select("*").eq("enabled", true);

    this.configurations = [
      {
        id: "plc_boiler_01",
        code: "BOILER_01",
        name: "Boiler PLC 01",
        host: "192.168.1.10",
        rack: 0,
        slot: 1,
        pollIntervalMs: 500,
        enabled: true
      }
    ];

    this.tags = [
      {
        id: "tag_01",
        plcId: "plc_boiler_01",
        tagName: "boiler.temperature",
        address: "DB1,REAL,0", // Database 1, REAL type, offset 0
        dataType: 'REAL',
        writable: false,
        unit: "°C",
        deadband: 0.1,
        archive: true,
        archiveIntervalMs: 5000,
        enabled: true
      },
      {
        id: "tag_02",
        plcId: "plc_boiler_01",
        tagName: "boiler.pressure",
        address: "DB1,REAL,4",
        dataType: 'REAL',
        writable: false,
        unit: "bar",
        deadband: 0.05,
        archive: true,
        archiveIntervalMs: 5000,
        enabled: true
      },
      {
        id: "tag_03",
        plcId: "plc_boiler_01",
        tagName: "boiler.running",
        address: "DB1,X0.0", // Boolean bit
        dataType: 'BOOL',
        writable: true,
        archive: true,
        enabled: true
      }
    ];

    console.log(`Loaded ${this.configurations.length} PLCs and ${this.tags.length} tags.`);
  }

  startAll() {
    console.log("Starting PLC workers...");

    for (const plc of this.configurations) {
      if (plc.enabled) {
        const plcTags = this.tags.filter(t => t.plcId === plc.id);
        const worker = new PlcWorker(plc, plcTags, this.io, this.supabase);
        this.workers.set(plc.id, worker);
        worker.start();
      }
    }
  }

  stopAll() {
    for (const worker of this.workers.values()) {
      worker.stop();
    }
    this.workers.clear();
  }
}
