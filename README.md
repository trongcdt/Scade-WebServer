# Web SCADA cho PLC Siemens S7-1200 với Node.js + React + Supabase + Vercel

## 1. Mục tiêu

Xây dựng một hệ thống **SCADA web** có các đặc điểm sau:

- Kết nối **PLC Siemens S7-1200** qua **TCP/IP**.
- Backend dùng **Node.js** để đọc/ghi PLC.
- Frontend dùng **React.js** để hiển thị dữ liệu real-time.
- Mã nguồn quản lý trên **GitHub**.
- Frontend/API ngắn hạn deploy trên **Vercel**.
- Dữ liệu cấu hình, sự kiện, lịch sử, cảnh báo lưu trên **Supabase**.
- Hỗ trợ **nhiều PLC** bằng cấu hình mở rộng.
- Có cơ chế **polling bất đồng bộ (async)** nhưng chỉ đẩy dữ liệu khi có thay đổi để tiết kiệm tài nguyên.
- Dùng **WebSocket** để đưa dữ liệu lên client nhanh.
- Cho phép ánh xạ dữ liệu PLC theo **tag name** thay vì hard-code địa chỉ ở UI.

---

## 2. Kết luận kiến trúc quan trọng ngay từ đầu

### Không nên để dịch vụ đọc PLC chạy trực tiếp trên Vercel

Vì bài toán của bạn có:

- kết nối TCP/IP lâu dài tới PLC,
- polling liên tục,
- giữ WebSocket connection để push real-time,
- cần cơ chế reconnect, debounce, cache trạng thái,

nên **không phù hợp** để chạy hoàn toàn trong Vercel Functions.

### Kiến trúc phù hợp nhất

Tách hệ thống thành **3 lớp**:

1. **PLC Gateway Service (Node.js)**

   - chạy trên VPS/Docker/Edge server trong mạng có nhìn thấy PLC.
   - nhiệm vụ: kết nối PLC, polling, detect change, phát event.
2. **Web App (React / Next.js)**

   - deploy trên **Vercel**.
   - nhiệm vụ: dashboard, trends, alarm view, cấu hình tag, user auth.
3. **Supabase**

   - lưu cấu hình hệ thống, metadata của PLC, tag map, alarm log, event log, audit log, dữ liệu history cần lưu lâu dài.
   - có thể dùng thêm Realtime cho các event DB-based nếu cần.

> Tóm lại: **Vercel chỉ nên làm phần web/app**, còn **dịch vụ giao tiếp PLC phải chạy ở nơi có thể giữ kết nối lâu dài**.

---

## 3. Kiến trúc tổng thể đề xuất

```text
+------------------+        TCP/IP         +----------------------+
|  Siemens PLC #1  | <-------------------> |                      |
+------------------+                       |                      |
                                           |   PLC Gateway        |
+------------------+        TCP/IP         |   Node.js Service    |
|  Siemens PLC #2  | <-------------------> |   (PM2/Docker/VPS)   |
+------------------+                       |                      |
                                           +----------+-----------+
                                                      |
                                                      | WebSocket / HTTPS
                                                      |
                                            +---------v---------+
                                            |   Web App         |
                                            | React / Next.js   |
                                            | Deploy on Vercel  |
                                            +---------+---------+
                                                      |
                                                      | HTTPS / SDK
                                                      |
                                            +---------v---------+
                                            |    Supabase       |
                                            | Postgres/Auth/RLS |
                                            +-------------------+
```

---

## 4. Thành phần công nghệ nên dùng

## 4.1 Frontend

Khuyến nghị:

- **Next.js (React)** thay vì React thuần.
- Lý do:
  - deploy Vercel rất mượt,
  - dễ tổ chức route,
  - có API route cho việc phụ trợ nhẹ,
  - dễ auth với Supabase,
  - tối ưu dashboard production tốt hơn.

## 4.2 PLC Gateway

- **Node.js + TypeScript**
- WebSocket server: **Socket.IO** hoặc **ws**
- PLC library:
  - ưu tiên thực tế: **node-snap7**
- Scheduler/polling:
  - dùng vòng lặp `async` + `setInterval`/`setTimeout` có kiểm soát
  - hoặc dùng queue nhẹ để tránh chồng chu kỳ đọc

## 4.3 Database / Auth

- **Supabase Postgres**
- **Supabase Auth** cho đăng nhập
- **Supabase Storage** nếu sau này cần lưu file cấu hình/export/report

## 4.4 Realtime

- **WebSocket riêng từ Gateway đến client** cho dữ liệu live tốc độ cao.
- **Supabase Realtime** chỉ dùng cho:
  - config thay đổi,
  - alarm đã ghi DB,
  - notification từ database,
  - đồng bộ UI theo dữ liệu đã lưu.

---

## 5. Hướng tư duy dữ liệu: live data và historical data phải tách nhau

Đây là chỗ rất nhiều hệ SCADA web làm sai.

### 5.1 Live data

Là dữ liệu trạng thái hiện thời:

- motor running/stopped
- nhiệt độ hiện tại
- mức tank hiện tại
- pressure hiện tại
- alarm active

**Không nên ghi toàn bộ live data liên tục vào database** theo từng chu kỳ polling, vì sẽ rất nặng.

Thay vào đó:

- giữ trong **memory cache** tại Gateway,
- chỉ push qua WebSocket khi có thay đổi,
- chỉ ghi DB khi cần.

### 5.2 Historical data

Chỉ lưu những gì cần phân tích lâu dài:

- alarm event
- state transition
- production count theo chu kỳ
- trend point theo chu kỳ thưa hơn (1s/5s/10s/1m tuỳ nhu cầu)
- audit log ghi ai thay đổi setpoint, ai acknowledge alarm

---

## 6. Mô hình mở rộng nhiều PLC

Bạn muốn “có thể tùy chọn thêm số lượng PLC qua các khai báo”. Cách đúng là **khai báo theo cấu hình**, không hard-code.

Ví dụ file cấu hình:

```json
{
  "plcs": [
    {
      "id": "plc_boiler_01",
      "name": "Boiler PLC 01",
      "host": "192.168.1.10",
      "rack": 0,
      "slot": 1,
      "pollIntervalMs": 500,
      "enabled": true
    },
    {
      "id": "plc_pack_01",
      "name": "Packing PLC 01",
      "host": "192.168.1.11",
      "rack": 0,
      "slot": 1,
      "pollIntervalMs": 300,
      "enabled": true
    }
  ]
}
```

Mỗi PLC sẽ có một **driver instance** độc lập:

- kết nối riêng,
- chu kỳ polling riêng,
- cache riêng,
- reconnect riêng,
- danh sách tag riêng.

---

## 7. Mô hình Tag Name

Thay vì UI biết `DB1.DBX0.0` hay `DB20.DBD4`, UI chỉ nên biết:

- `boiler.temperature`
- `boiler.pressure`
- `packing.conveyor.running`
- `tank.level`

### 7.1 Cấu trúc tag đề xuất

```ts
export type PlcTagConfig = {
  id: string;
  plcId: string;
  tagName: string;
  address: string;      // ví dụ: DB1,DINT,0 hoặc DB1,REAL,4 hoặc M,BOOL,10.1
  dataType: 'BOOL' | 'INT' | 'DINT' | 'REAL' | 'WORD' | 'DWORD' | 'STRING';
  writable: boolean;
  scale?: number;
  offset?: number;
  unit?: string;
  group?: string;
  deadband?: number;
  archive?: boolean;
  archiveIntervalMs?: number;
};
```

### 7.2 Ý nghĩa

- `tagName`: tên logic để UI gọi
- `address`: địa chỉ thật trong PLC
- `dataType`: kiểu dữ liệu
- `writable`: có cho phép ghi không
- `scale`, `offset`: chuyển đổi kỹ thuật
- `deadband`: chỉ coi là thay đổi khi vượt ngưỡng
- `archive`: có lưu history không
- `archiveIntervalMs`: tần suất lưu trend

---

## 8. Tổ chức địa chỉ đọc từ PLC

### Cách  tạo riêng một DB giao tiếp SCADA

Khuyến nghị mạnh:

- tạo một **DB_SCADA** hoặc nhiều DB giao tiếp riêng,
- gom toàn bộ tag cần HMI/SCADA vào đây,
- sắp xếp địa chỉ rõ ràng,
- tránh đọc lung tung nhiều DB hệ thống.

Ví dụ:

```text
DB100 - DB_SCADA
0.0   BOOL  Pump_RunFb
0.1   BOOL  Pump_Fault
2     INT   TemperatureRaw
4     REAL  PressureBar
8     DINT  TotalCount
12    REAL  TankLevel
```

### Khuyến nghị thực tế

- Tạo **DB giao tiếp chuẩn cho SCADA**.
- Dùng naming convention rõ ràng.
- Không cho frontend truy cập địa chỉ thô.

---

## 9. Chiến lược polling đúng cho SCADA web

Bạn yêu cầu:

- async,
- polling real-time,
- chỉ báo khi có thay đổi,
- không tốn tài nguyên.

Đây là hướng nên dùng.

## 9.1 Không poll từng tag một nếu có thể

Thay vào đó:

- nhóm nhiều tag nằm gần nhau vào một block đọc,
- đọc block dữ liệu một lần,
- sau đó parse ra từng tag.

Ví dụ:

- đọc DB100 từ byte 0 -> 64 trong một lần,
- sau đó bóc:
  - byte 0 bit 0 = `Pump_RunFb`
  - byte 0 bit 1 = `Pump_Fault`
  - byte 2 = `TemperatureRaw`
  - byte 4 = `PressureBar`

### Lợi ích

- ít request tới PLC,
- giảm tải mạng,
- tăng tốc,
- ổn định hơn khi số lượng tag lớn.

## 9.2 Polling loop chống chồng lệnh

Mỗi PLC nên có vòng lặp như sau:

1. nếu đang polling mà chu kỳ mới tới thì **bỏ qua**, không chồng thêm.
2. đọc block dữ liệu.
3. parse tag.
4. so sánh với cache cũ.
5. nếu có thay đổi thì emit event.
6. cập nhật `lastSeen`, `quality`, `timestamp`.
7. schedule chu kỳ tiếp theo.

### Không nên

- dùng `setInterval` vô điều kiện nếu có khả năng một chu kỳ đọc lâu hơn chu kỳ poll.

### Nên

- dùng `setTimeout` đệ quy hoặc `async loop` để kiểm soát.

Ví dụ pseudo-code:

```ts
async function pollLoop(plc: PlcRuntime) {
  if (!plc.enabled) return;

  while (plc.enabled) {
    const startedAt = Date.now();

    try {
      if (!plc.connected) {
        await plc.connect();
      }

      const rawBuffer = await plc.readGroupedBlocks();
      const newValues = plc.parse(rawBuffer);
      const changes = plc.detectChanges(newValues);

      if (changes.length > 0) {
        plc.emitChanges(changes);
        await plc.persistImportantChanges(changes);
      }
    } catch (err) {
      plc.markDisconnected(err);
      await plc.sleep(plc.reconnectDelayMs);
    }

    const elapsed = Date.now() - startedAt;
    const waitMs = Math.max(0, plc.pollIntervalMs - elapsed);
    await plc.sleep(waitMs);
  }
}
```

---

## 10. Chiến lược “chỉ gửi khi có thay đổi”

Đây là ý tưởng rất đúng.

### 10.1 Cache trạng thái cuối cùng

Gateway giữ một `lastValueMap`:

```ts
Map<tagName, {
  value: unknown;
  timestamp: number;
  quality: 'GOOD' | 'BAD' | 'UNCERTAIN';
}>
```

### 10.2 So sánh thay đổi

- với `BOOL`, `INT`, `DINT`: so sánh trực tiếp
- với `REAL`: dùng `deadband`

Ví dụ:

```ts
function hasChanged(oldVal: number, newVal: number, deadband = 0): boolean {
  return Math.abs(newVal - oldVal) > deadband;
}
```

### 10.3 Gom nhiều thay đổi trong 1 frame WebSocket

Không nhất thiết gửi từng tag một.

Nên gửi một gói:

```json
{
  "type": "tag_changes",
  "plcId": "plc_boiler_01",
  "ts": 1710000000000,
  "changes": [
    { "tag": "boiler.temperature", "value": 85.1, "quality": "GOOD" },
    { "tag": "boiler.pressure", "value": 3.2, "quality": "GOOD" }
  ]
}
```

### 10.4 Heartbeat

Dù không đổi dữ liệu, vẫn nên có heartbeat 5–15 giây/lần để client biết gateway còn sống.

---

## 11. WebSocket nên đặt ở đâu?

### Khuyến nghị

WebSocket server nên nằm trong **PLC Gateway** luôn.

Lý do:

- dữ liệu live phát sinh ở gateway,
- push trực tiếp tới client nhanh nhất,
- không cần vòng qua Vercel Function,
- tránh giới hạn kết nối lâu dài của serverless.

### Client kết nối kiểu gì?

Frontend Vercel sẽ kết nối thẳng tới:

```text
wss://gateway.example.com/socket
```

### Bảo mật

- dùng JWT/Supabase access token để xác thực khi mở socket,
- gateway verify token trước khi join room,
- phân quyền theo site / line / PLC / tag group.

---

## 12. Vai trò của Supabase trong hệ thống này

Supabase không phải nơi tốt nhất để làm vòng polling live từ PLC, mà là nơi **lưu và quản trị**.

## 12.1 Nên lưu gì vào Supabase?

### Bảng cấu hình

- `sites`
- `plcs`
- `plc_tags`
- `users`
- `user_permissions`

### Bảng vận hành

- `alarm_events`
- `audit_logs`
- `tag_history`
- `system_events`
- `write_commands`

## 12.2 Không nên lưu gì liên tục theo mọi chu kỳ?

- mọi giá trị live 200ms/500ms của toàn bộ tag

Nếu cần lưu trend tốc độ cao, nên:

- giảm tần suất ghi,
- chỉ lưu tag được đánh dấu archive,
- hoặc dùng time-series store riêng sau này.

---

## 13. Luồng đọc dữ liệu từ PLC tới client

### Luồng live

1. Gateway đọc PLC theo chu kỳ.
2. Gateway parse thành tag theo `tagName`.
3. So sánh với cache cũ.
4. Nếu đổi -> emit WebSocket cho các client đang subscribe.
5. Nếu tag được đánh dấu archive -> ghi snapshot hoặc event xuống Supabase theo chính sách.

### Luồng ghi xuống PLC

1. User thay đổi setpoint trên UI.
2. Frontend gọi API bảo mật.
3. Backend/gateway kiểm tra quyền ghi.
4. Ghi lệnh vào `write_commands` hoặc gọi trực tiếp gateway.
5. Gateway ghi xuống PLC.
6. Ghi `audit_log`.
7. Chờ vòng polling kế tiếp xác nhận giá trị thật từ PLC rồi phản hồi trạng thái.

> Không nên coi “ghi thành công ở API” là “PLC đã đổi giá trị thật”. Luôn xác nhận lại bằng đọc phản hồi.

---

## 14. Cấu trúc database Supabase đề xuất

## 14.1 Bảng `plcs`

```sql
create table public.plcs (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  name text not null,
  host text not null,
  rack int not null default 0,
  slot int not null default 1,
  poll_interval_ms int not null default 500,
  enabled boolean not null default true,
  site_id uuid null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
```

## 14.2 Bảng `plc_tags`

```sql
create table public.plc_tags (
  id uuid primary key default gen_random_uuid(),
  plc_id uuid not null references public.plcs(id) on delete cascade,
  tag_name text not null,
  address text not null,
  data_type text not null,
  writable boolean not null default false,
  scale double precision null,
  offset double precision null,
  unit text null,
  group_name text null,
  deadband double precision null,
  archive boolean not null default false,
  archive_interval_ms int null,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (plc_id, tag_name)
);
```

## 14.3 Bảng `tag_history`

```sql
create table public.tag_history (
  id bigserial primary key,
  plc_id uuid not null references public.plcs(id) on delete cascade,
  tag_id uuid not null references public.plc_tags(id) on delete cascade,
  tag_name text not null,
  value_text text null,
  value_num double precision null,
  quality text not null default 'GOOD',
  ts timestamptz not null default now()
);

create index idx_tag_history_tag_ts
  on public.tag_history(tag_id, ts desc);
```

## 14.4 Bảng `alarm_events`

```sql
create table public.alarm_events (
  id bigserial primary key,
  plc_id uuid not null references public.plcs(id) on delete cascade,
  alarm_code text not null,
  alarm_tag text not null,
  message text not null,
  priority int not null default 1,
  active boolean not null default true,
  active_at timestamptz not null default now(),
  cleared_at timestamptz null,
  ack_by uuid null,
  ack_at timestamptz null
);
```

## 14.5 Bảng `audit_logs`

```sql
create table public.audit_logs (
  id bigserial primary key,
  user_id uuid null,
  action text not null,
  plc_id uuid null,
  tag_name text null,
  old_value text null,
  new_value text null,
  status text not null,
  note text null,
  created_at timestamptz not null default now()
);
```

---

## 15. Tổ chức source code đề xuất

### Monorepo khuyến nghị

```text
scada-platform/
├─ apps/
│  ├─ web/                  # Next.js app deploy Vercel
│  └─ gateway/              # Node.js service kết nối PLC + WebSocket
├─ packages/
│  ├─ shared-types/         # types chung
│  ├─ plc-core/             # parse tag, detect change, polling engine
│  ├─ config/               # đọc config, env schema
│  └─ ui/                   # component dùng lại
├─ supabase/
│  ├─ migrations/
│  ├─ seed.sql
│  └─ functions/
├─ docs/
├─ .github/
│  └─ workflows/
├─ package.json
├─ turbo.json
└─ README.md
```

### Vì sao monorepo?

- chia sẻ type giữa web và gateway,
- quản lý version đồng bộ,
- CI/CD dễ,
- scale team tốt hơn.

---

## 16. Luồng module cho Gateway

```text
apps/gateway/src/
├─ main.ts
├─ config/
├─ core/
│  ├─ polling-engine.ts
│  ├─ change-detector.ts
│  ├─ tag-parser.ts
│  └─ quality.ts
├─ drivers/
│  └─ s7/
│     ├─ s7-client.ts
│     ├─ s7-address-parser.ts
│     └─ s7-block-reader.ts
├─ services/
│  ├─ plc-manager.ts
│  ├─ websocket-service.ts
│  ├─ history-service.ts
│  ├─ alarm-service.ts
│  └─ command-service.ts
├─ repositories/
│  └─ supabase-repo.ts
└─ utils/
```

---

## 17. Luồng module cho Frontend

```text
apps/web/
├─ app/
│  ├─ login/
│  ├─ dashboard/
│  ├─ alarms/
│  ├─ trends/
│  ├─ settings/
│  └─ plc/[id]/
├─ components/
│  ├─ cards/
│  ├─ charts/
│  ├─ widgets/
│  └─ layout/
├─ lib/
│  ├─ supabase/
│  ├─ socket/
│  └─ auth/
└─ hooks/
   ├─ useLiveTags.ts
   ├─ useAlarmStream.ts
   └─ useWriteTag.ts
```

---

## 18. Giao thức subscribe dữ liệu live

Không nên để client nhận toàn bộ tag của toàn bộ PLC nếu không cần.

### Cách tốt hơn

Client subscribe theo phạm vi:

```json
{
  "type": "subscribe",
  "plcIds": ["plc_boiler_01"],
  "tags": [
    "boiler.temperature",
    "boiler.pressure",
    "boiler.status"
  ]
}
```

Gateway chỉ đẩy những gì liên quan.

### Lợi ích

- giảm băng thông,
- giảm tải trình duyệt,
- dashboard mở nhiều tab vẫn ổn hơn.

---

## 19. Mẫu payload WebSocket

### Server -> Client

```json
{
  "type": "tag_changes",
  "plcId": "plc_boiler_01",
  "timestamp": "2026-04-06T10:20:30.000Z",
  "changes": [
    {
      "tag": "boiler.temperature",
      "value": 82.4,
      "quality": "GOOD",
      "unit": "°C"
    },
    {
      "tag": "boiler.running",
      "value": true,
      "quality": "GOOD"
    }
  ]
}
```

### Client -> Server (write command)

```json
{
  "type": "write_tag",
  "plcId": "plc_boiler_01",
  "tag": "boiler.setpoint.temperature",
  "value": 90
}
```

---

## 20. Ghi dữ liệu xuống PLC

Đây là phần bắt buộc phải cẩn thận.

## 20.1 Nguyên tắc an toàn

- không cho client ghi trực tiếp vào địa chỉ PLC,
- chỉ được ghi theo `tagName` đã whitelist,
- phải kiểm tra `writable = true`,
- phải có role phù hợp,
- phải log lại audit,
- nếu là lệnh nguy hiểm cần step xác nhận.

## 20.2 Quy trình ghi khuyến nghị

1. User gửi yêu cầu ghi.
2. Backend/gateway validate:
   - user có quyền không,
   - tag có writable không,
   - kiểu dữ liệu hợp lệ không,
   - value trong min/max không.
3. Gateway thực hiện write.
4. Ghi audit log.
5. Chờ vòng polling xác nhận giá trị mới.
6. Trả trạng thái `confirmed` hoặc `timeout_waiting_feedback`.

---

## 21. Alarm engine đề xuất

Bạn nên tách alarm thành 2 lớp:

### 21.1 Alarm từ PLC

PLC xuất các bit hoặc mã alarm:

- `alarm.high_pressure`
- `alarm.low_level`
- `alarm.motor_trip`

Gateway chỉ đọc và diễn giải.

### 21.2 Alarm logic tại server

Ví dụ:

- nếu `temperature > 95` trong 5 giây -> tạo warning
- nếu mất kết nối PLC > 10 giây -> tạo communication alarm

### Khi alarm đổi trạng thái

- `inactive -> active`: ghi `alarm_events`
- `active -> cleared`: cập nhật `cleared_at`
- `ack`: cập nhật `ack_by`, `ack_at`

---

## 22. Chính sách lưu history

### 22.1 Không lưu mọi thay đổi của mọi tag

Nên phân loại tag:

- **display only**: chỉ hiển thị live
- **evented**: chỉ lưu khi đổi
- **sampled**: lưu mỗi N giây
- **critical**: lưu kỹ hơn

### 22.2 Ví dụ chính sách

- nhiệt độ, áp suất: lưu mỗi 5 giây
- counter tổng: lưu mỗi 30 giây
- trạng thái chạy/dừng: lưu khi đổi
- alarm: lưu theo event

---

## 23. Quản lý chất lượng dữ liệu (data quality)

Mỗi tag nên có `quality`:

- `GOOD`: đọc OK
- `BAD`: lỗi đọc / mất kết nối
- `UNCERTAIN`: dữ liệu cũ quá hạn

Frontend nên hiển thị:

- màu xám hoặc icon cảnh báo khi quality xấu,
- thời gian cập nhật gần nhất.

---

## 24. Xử lý mất kết nối PLC

Gateway phải có các cơ chế sau:

- reconnect tự động,
- exponential backoff hoặc fixed retry,
- đánh dấu toàn bộ tag của PLC thành `BAD`,
- phát sự kiện connection state cho client,
- ghi `system_events`.

Ví dụ event:

```json
{
  "type": "plc_status",
  "plcId": "plc_boiler_01",
  "status": "DISCONNECTED",
  "timestamp": "2026-04-06T10:30:00.000Z",
  "message": "TCP connection timeout"
}
```

## 29. Lộ trình triển khai theo giai đoạn

## Giai đoạn 1 - MVP

Mục tiêu:

- kết nối 1 PLC S7-1200,
- đọc 20–50 tag,
- hiển thị dashboard real-time,
- push WebSocket,
- lưu alarm/event cơ bản,
- deploy web lên Vercel.

### Việc cần làm

1. Tạo project monorepo.
2. Xây gateway Node.js + node-snap7.
3. Tạo cấu hình 1 PLC.
4. Tạo parser tag.
5. Tạo polling engine.
6. Tạo change detector.
7. Tạo WebSocket server.
8. Tạo web dashboard với auth.
9. Kết nối Supabase để lưu config + alarm + history cơ bản.
10. Deploy web lên Vercel, gateway lên VPS/Docker.

## Giai đoạn 2 - Multi PLC

- thêm bảng `plcs`, `plc_tags`
- load config động từ Supabase
- mỗi PLC có worker riêng
- subscribe theo PLC/tag group

## Giai đoạn 3 - SCADA features

- trend chart
- alarm acknowledge
- write setpoint
- audit logs
- connection health monitor
- role-based access

## Giai đoạn 4 - Production hardening

- retry/reconnect policy
- healthcheck endpoint
- structured logging
- metrics
- backup config
- Docker + PM2/systemd
- TLS + reverse proxy

---

## 30. Biến môi trường đề xuất

### `apps/web/.env`

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
NEXT_PUBLIC_GATEWAY_WS_URL=wss://gateway.example.com/socket
```

### `apps/gateway/.env`

```env
PORT=8080
NODE_ENV=production
SUPABASE_URL=your_supabase_url
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
JWT_SECRET=your_jwt_secret_or_supabase_jwt_secret
GATEWAY_CORS_ORIGIN=https://your-vercel-app.vercel.app
```

> Không để service role key lộ ra frontend.

---

## 31. Khung interface TypeScript đề xuất

### Tag runtime value

```ts
export type TagValue = {
  tag: string;
  plcId: string;
  value: boolean | number | string | null;
  quality: 'GOOD' | 'BAD' | 'UNCERTAIN';
  timestamp: string;
};
```

### PLC status

```ts
export type PlcStatus = {
  plcId: string;
  connected: boolean;
  lastSeenAt?: string;
  error?: string;
};
```

### Write command

```ts
export type WriteCommand = {
  plcId: string;
  tag: string;
  value: boolean | number | string;
  requestedBy: string;
};
```

---

## 32. Pseudo-code cho Gateway

```ts
class PlcWorker {
  constructor(
    private plcConfig: PlcConfig,
    private tags: PlcTagConfig[],
    private socketHub: SocketHub,
    private repo: Repository,
  ) {}

  private cache = new Map<string, unknown>();
  private connected = false;

  async start() {
    while (true) {
      const t0 = Date.now();
      try {
        await this.ensureConnected();

        const groupedReads = this.buildReadPlan(this.tags);
        const parsedValues = await this.readAllGroups(groupedReads);
        const changes = this.detectChanges(parsedValues);

        if (changes.length) {
          this.socketHub.broadcastTagChanges(this.plcConfig.id, changes);
          await this.repo.saveEventsIfNeeded(changes);
        }

        this.connected = true;
      } catch (error) {
        this.connected = false;
        this.socketHub.broadcastPlcDisconnected(this.plcConfig.id, String(error));
      }

      const dt = Date.now() - t0;
      const delay = Math.max(0, this.plcConfig.pollIntervalMs - dt);
      await sleep(delay);
    }
  }
}
```

---

## 33. Pseudo-code hook cho frontend

```ts
import { useEffect, useState } from 'react';

export function useLiveTags(tags: string[]) {
  const [values, setValues] = useState<Record<string, any>>({});

  useEffect(() => {
    const socket = new WebSocket(process.env.NEXT_PUBLIC_GATEWAY_WS_URL!);

    socket.onopen = () => {
      socket.send(JSON.stringify({
        type: 'subscribe',
        tags,
      }));
    };

    socket.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.type === 'tag_changes') {
        setValues((prev) => {
          const next = { ...prev };
          for (const item of msg.changes) {
            next[item.tag] = item;
          }
          return next;
        });
      }
    };

    return () => socket.close();
  }, [JSON.stringify(tags)]);

  return values;
}
```

---

## 34. GitHub workflow đề xuất

### Web CI/CD

- install dependencies
- lint
- typecheck
- test
- build Next.js
- deploy Vercel

### Gateway CI/CD

- lint
- typecheck
- test
- build Docker image
- push registry
- deploy VPS

Ví dụ file workflow:

```text
.github/workflows/web.yml
.github/workflows/gateway.yml
```

---

## 35. Dashboard nên có những màn hình gì

### Tối thiểu

1. **Overview Dashboard**

   - PLC online/offline
   - tag chính
   - alarm summary
2. **PLC Detail**

   - trạng thái kết nối
   - danh sách tag live
   - write control (nếu có quyền)
3. **Alarm Screen**

   - active alarm
   - cleared alarm
   - acknowledge
4. **Trend Screen**

   - xem lịch sử tag
5. **Settings**

   - quản lý PLC
   - quản lý tag
   - phân quyền

---

## 36. Các rủi ro thường gặp

## 36.1 Poll quá nhanh

Nếu poll quá dày:

- PLC tăng tải,
- mạng tăng tải,
- Node loop dễ nghẽn,
- DB bị spam nếu lưu sai cách.

### Khuyến nghị khởi đầu

- tag trạng thái nhanh: 200–500ms
- tag analog thường: 500ms–1s
- history lưu: 1s–10s hoặc hơn

## 36.2 Ghi DB quá nhiều

- chỉ lưu những gì thật sự cần.

## 36.3 Socket broadcast toàn hệ thống

- phải có subscribe scope.

## 36.4 Hard-code tag ở frontend

- nên cấu hình từ DB hoặc config service.

## 36.5 Không có audit log

- rất nguy hiểm khi đã có write setpoint/control.

---

## 37. Hướng triển khai thực tế mình khuyên bạn chọn

Nếu mục tiêu là **làm được thật, ổn định, dễ mở rộng**, hãy chọn kiến trúc sau:

### Final recommendation

- **Frontend:** Next.js + React + Tailwind + deploy Vercel
- **PLC Gateway:** Node.js + TypeScript + node-snap7 + WebSocket
- **Database/Auth:** Supabase
- **Source control:** GitHub
- **Deploy Gateway:** VPS/Docker/Industrial PC (không deploy phần này lên Vercel)
- **Data strategy:**
  - live data giữ trong memory + WebSocket push on change
  - events/history quan trọng lưu Supabase
- **Scaling:**
  - thêm PLC bằng bản ghi cấu hình `plcs`
  - thêm tag bằng `plc_tags`
  - mỗi PLC là một worker riêng

---

## 38. Checklist triển khai

### Hạ tầng

- [ ] Có máy/VM/VPS nhìn thấy PLC qua TCP/IP
- [ ] PLC đã cấu hình mạng ổn định
- [ ] Có domain cho gateway (VD: `gateway.example.com`)
- [ ] Có project Supabase
- [ ] Có repo GitHub
- [ ] Có project Vercel

### PLC

- [ ] Tạo DB giao tiếp riêng cho SCADA
- [ ] Chuẩn hoá địa chỉ tag
- [ ] Cho phép cơ chế truy cập phù hợp trong TIA Portal
- [ ] Kiểm tra đọc/ghi thử bằng tool test

### Gateway

- [ ] Kết nối được 1 PLC
- [ ] Đọc được block dữ liệu
- [ ] Parse được thành tag name
- [ ] Detect change hoạt động
- [ ] Socket push hoạt động
- [ ] Reconnect hoạt động

### Web

- [ ] Login với Supabase Auth
- [ ] Dashboard live hoạt động
- [ ] Alarm screen hoạt động
- [ ] Trend screen đọc từ history
- [ ] Role-based control hoạt động

### Database

- [ ] Tạo migrations
- [ ] Bật RLS đúng cách
- [ ] Tạo policy theo role
- [ ] Có audit log

---

## 39. Gợi ý bước tiếp theo

Sau README này, nên làm tiếp theo thứ tự:

1. **Khởi tạo monorepo** (web + gateway + shared package)
2. **Viết module kết nối 1 PLC S7-1200**
3. **Viết tag parser + block reader**
4. **Viết WebSocket push on change**
5. **Kết nối Supabase schema**
6. **Làm dashboard React/Next.js**
7. **Deploy web lên Vercel, gateway lên VPS/Docker**
8. **Bổ sung write command + audit + alarms**

---

## 40. Chốt lại trong một câu

**Kiến trúc đúng cho bài toán của bạn là: Vercel chạy web app, Supabase lưu cấu hình/lịch sử/sự kiện, còn một Node.js PLC Gateway riêng chịu trách nhiệm kết nối S7-1200, polling async, detect-change, và push WebSocket real-time tới client.**
