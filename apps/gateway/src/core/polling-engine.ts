import { Server } from "socket.io";
import { SupabaseClient } from "@supabase/supabase-js";
import { PlcConfig, PlcTagConfig, TagValue } from "@scada/shared-types";
// import snap7 from "node-snap7"; // Uncomment in production

export class PlcWorker {
  private cache: Map<string, any> = new Map();
  private stopped = false;
  private client: any; // snap7.S7Client
  private timer: NodeJS.Timeout | null = null;
  private connected = false;

  constructor(
    private config: PlcConfig,
    private tags: PlcTagConfig[],
    private io: Server,
    private supabase: SupabaseClient
  ) {
    // this.client = new snap7.S7Client();
    this.client = this.createMockClient(); // Mock for dev
  }

  private createMockClient() {
    return {
      ConnectTo: (host: string, rack: number, slot: number, cb: (err: any) => void) => {
        console.log(`[MOCK] Connecting to ${host}...`);
        this.connected = true;
        setTimeout(() => cb(null), 100);
      },
      Disconnect: () => { this.connected = false; },
      Connected: () => this.connected,
      DBRead: (db: number, start: number, size: number, cb: (err: any, data: Buffer) => void) => {
        const buf = Buffer.alloc(size);
        for (let i = 0; i < size; i++) buf[i] = Math.floor(Math.random() * 256);
        cb(null, buf);
      }
    };
  }

  async start() {
    this.stopped = false;
    this.connect();
  }

  private connect() {
    this.client.ConnectTo(this.config.host, this.config.rack, this.config.slot, (err: any) => {
      if (err) {
        console.error(`PLC ${this.config.id} Connection Error:`, err);
        setTimeout(() => this.connect(), 5000); // Retry after 5s
        return;
      }
      this.connected = true;
      this.runLoop();
    });
  }

  async runLoop() {
    if (this.stopped) return;
    if (!this.connected) return;

    const startedAt = Date.now();

    try {
      // Group tags by DB to optimize reading, for MVP we do individual mock reads
      const changes: TagValue[] = [];

      for (const tag of this.tags) {
        const newValue = this.simulateValue(tag);
        const oldValue = this.cache.get(tag.tagName);
        
        if (this.detectChanges(tag, oldValue, newValue)) {
          const tagValue: TagValue = {
            tag: tag.tagName,
            plcId: this.config.id,
            value: newValue,
            quality: 'GOOD',
            timestamp: new Date().toISOString()
          };
          
          this.cache.set(tag.tagName, newValue);
          changes.push(tagValue);
        }
      }

      if (changes.length > 0) {
        this.io.to(`plc:${this.config.id}`).emit("tag_changes", {
          plcId: this.config.id,
          timestamp: new Date().toISOString(),
          changes
        });
        
        // Log history asynchronously
        this.persistHistory(changes).catch(err => console.error("History log error:", err));
      }

    } catch (err) {
      console.error(`Polling Error (${this.config.id}):`, err);
    }

    const elapsed = Date.now() - startedAt;
    const delay = Math.max(10, this.config.pollIntervalMs - elapsed);
    this.timer = setTimeout(() => this.runLoop(), delay);
  }

  private simulateValue(tag: PlcTagConfig) {
    if (tag.dataType === 'BOOL') {
       const curr = this.cache.get(tag.tagName) ?? false;
       return Math.random() > 0.98 ? !curr : curr;
    }
    if (tag.dataType === 'REAL') {
       const base = this.cache.get(tag.tagName) ?? 45.0;
       return base + (Math.random() - 0.5) * 1.5;
    }
    return 0;
  }

  private detectChanges(tag: PlcTagConfig, oldValue: any, newValue: any): boolean {
    if (oldValue === undefined) return true;
    if (tag.dataType === 'REAL' && tag.deadband !== undefined) {
      return Math.abs(newValue - oldValue) > tag.deadband;
    }
    return oldValue !== newValue;
  }

  private async persistHistory(changes: TagValue[]) {
    // In production, insert into Supabase:
    // const archiveChanges = changes.filter(c => this.tags.find(t => t.tagName === c.tag)?.archive);
    // if (archiveChanges.length > 0) { ... }
  }

  stop() {
    this.stopped = true;
    this.client.Disconnect();
    if (this.timer) clearTimeout(this.timer);
  }
}
