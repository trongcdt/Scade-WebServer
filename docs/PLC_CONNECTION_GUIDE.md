# Hướng dẫn kết nối PLC Siemens S7-1200 với SCADA Web

Tài liệu này hướng dẫn các bước cấu hình phần cứng và phần mềm để kết nối thành công PLC S7-1200 với hệ thống SCADA Node.js.

---

## 1. Cấu hình trên TIA Portal (PLC)

Để các thư viện như `node-snap7` có thể đọc/ghi dữ liệu, bạn cần thực hiện 3 bước quan trọng sau:

### 1.1 Cho phép truyền thông PUT/GET
1. Mở dự án trong **TIA Portal**.
2. Chọn **PLC -> Properties (Thuộc tính)**.
3. Tìm đến mục **Protection & Security -> Connection mechanisms**.
4. Tích chọn ô **Permit access with PUT/GET communication from remote partner**.
5. Compile và Download xuống PLC.

### 1.2 Vô hiệu hóa "Optimized Block Access"
Các thư viện Snap7 truy cập dữ liệu thông qua địa chỉ tuyệt đối (Absolute Addressing). Do đó, các DB (Data Block) dùng cho SCADA phải được tắt tính năng tối ưu hóa:
1. Chuột phải vào **Data Block (ví dụ DB10)** -> **Properties**.
2. Bỏ tích chọn **Optimized block access** trong tab Attributes.
3. Recompile DB (Lúc này cột "Offset" sẽ xuất hiện).

### 1.3 Thiết lập địa chỉ IP
Đảm bảo PLC và máy chạy Gateway (PC/Docker) nằm trong cùng lớp mạng:
- Ví dụ: PLC `192.168.1.10`, Gateway `192.168.1.50`, Subnet `255.255.255.0`.

---

## 2. Chuẩn hóa cấu trúc dữ liệu (DB_SCADA)

Khuyến nghị tạo một DB riêng (ví dụ **DB100**) để tập trung toàn bộ dữ liệu giao tiếp với SCADA. 

**Ví dụ cấu trúc DB100:**

| Offset | Name | Type | Description |
|---|---|---|---|
| 0.0 | Pump_Run_Fb | BOOL | Trạng thái bơm chạy |
| 0.1 | Pump_Fault | BOOL | Lỗi bơm |
| 2.0 | Temp_Current | REAL | Nhiệt độ hiện tại |
| 6.0 | Press_Current | REAL | Áp suất hiện tại |
| 10.0 | Speed_Setp | INT | Cài đặt tốc độ (Write) |

---

## 3. Cấu hình trên SCADA Gateway

Dựa trên cấu trúc DB ở bước 2, bạn khai báo Tag trong database Supabase hoặc file config:

- **Tag Nhiệt độ:** `DB100,REAL,2.0`
- **Tag Lỗi bơm:** `DB100,X0.1` (X đại diện cho Bit/Bool)
- **Tag Tốc độ:** `DB100,INT,10.0`

---

## 4. Kiểm tra kết nối (Troubleshooting)

Nếu không kết nối được, hãy kiểm tra:
1. **Ping:** `ping 192.168.1.10` từ máy chạy Gateway.
2. **Firewall:** Đảm bảo Portal **102** (ISO-on-TCP) trên PLC và Router không bị chặn.
3. **Rack/Slot:** S7-1200 thường dùng `Rack 0`, `Slot 1`.
4. **Tool Test:** Dùng script `apps/gateway/scripts/test-connection.ts` để kiểm tra kết nối thô.
