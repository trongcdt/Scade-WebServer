export type DataType = 'BOOL' | 'INT' | 'DINT' | 'REAL' | 'WORD' | 'DWORD' | 'STRING';

export type Quality = 'GOOD' | 'BAD' | 'UNCERTAIN';

export type PlcConfig = {
  id: string;
  code: string;
  name: string;
  host: string;
  rack: number;
  slot: number;
  pollIntervalMs: number;
  enabled: boolean;
};

export type PlcTagConfig = {
  id: string;
  plcId: string;
  tagName: string;
  address: string;
  dataType: DataType;
  writable: boolean;
  scale?: number;
  valOffset?: number;
  unit?: string;
  groupName?: string;
  deadband?: number;
  archive: boolean;
  archiveIntervalMs?: number;
  enabled: boolean;
};

export type TagValue = {
  tag: string;
  plcId: string;
  value: boolean | number | string | null;
  quality: Quality;
  timestamp: string;
};

export type PlcStatus = {
  plcId: string;
  connected: boolean;
  lastSeenAt?: string;
  error?: string;
};

export type WriteCommand = {
  plcId: string;
  tag: string;
  value: boolean | number | string;
  requestedBy: string;
};

export type AlarmEvent = {
  id: string;
  plcId: string;
  alarmCode: string;
  alarmTag: string;
  message: string;
  priority: number;
  active: boolean;
  activeAt: string;
  clearedAt?: string;
  ackBy?: string;
  ackAt?: string;
};
