# 04 — Lịch tự do & khách hàng (Freelance Schedule)

**Thư mục:** `features/schedule/` · **Tab:** `schedule` · **Phụ thuộc:** Thu nhập, Dashboard, Trợ lý AI

## 1. Mục đích

Quản lý lịch hẹn dạy kèm 1-1 / công việc tự do và danh bạ khách hàng (học viên, phụ huynh, doanh nghiệp).

## 2. Màn hình và thành phần

| Thành phần | Chức năng |
|---|---|
| `FreelanceScheduleFeature` | Điểm vào, 3 tab (`ScheduleTabType`): `calendar` · `appointments` · `customers` |
| `CalendarPage` | Lịch theo chế độ `month` · `week` · `day` · `agenda` |
| `AppointmentPage` | Danh sách lịch hẹn, lọc, đánh dấu hoàn thành |
| `AppointmentModal` | Tạo/sửa lịch hẹn |
| `CustomerListPage`, `CustomerModal` | Danh bạ khách hàng |
| `hooks/useScheduleManager` | Subscribe realtime + CRUD |

## 3. Mô hình dữ liệu

| Collection | Trường chính |
|---|---|
| `appointments` | `userId`, `title`, `customerId`, `customerName`, `date`, giờ, `durationMinutes`, `price`, `location`, `priority`, `notes`, trạng thái hoàn thành |
| `customers` | `userId`, `name`, `phone`, `email`, `group` (`Mới` · `Thường xuyên` · `Tiềm năng` · `Cá nhân` · `Doanh nghiệp` · `VIP`), `address`, `notes` |

## 4. Service — `scheduleService.ts`

| Hàm | Mô tả |
|---|---|
| `subscribeToAppointments`, `subscribeToCustomers` | Lắng nghe realtime theo `userId` |
| `saveAppointment` | Tạo/cập nhật lịch hẹn |
| `toggleAppointmentComplete` | Đánh dấu hoàn thành / bỏ hoàn thành |
| `deleteAppointment` | Xóa lịch hẹn và các giao dịch thu nhập có `appointmentId` tương ứng |
| `saveCustomer`, `deleteCustomer` | Quản lý khách hàng |
| `seedDemoSchedule` | Dữ liệu mẫu |

## 5. Liên kết với Thu nhập

Thu nhập "Lịch tự do 1-1" được tính từ collection `transactions` (xem tài liệu 05), không đọc trực tiếp `appointments`. Hai bên đồng bộ như sau:

| Sự kiện | Kết quả |
|---|---|
| `saveAppointment` với lịch hẹn đã hoàn thành (`isCompleted` hoặc `status = 'Đã hoàn thành'`) | Tạo/cập nhật giao dịch trong `transactions` với `status = 'Đã trả'` và `appointmentId` trỏ về lịch hẹn |
| `toggleAppointmentComplete` → hoàn thành | `status = 'Đã hoàn thành'`, `paymentStatus = 'Đã thanh toán'`, rồi gọi `saveAppointment` (sinh giao dịch như trên) |
| `toggleAppointmentComplete` → bỏ hoàn thành | `status = 'Đang chờ'`, `paymentStatus = 'Chưa thanh toán'`, xóa mọi giao dịch có `appointmentId` này |

Trạng thái lịch hẹn: `status` (`Đang chờ` / `Đã hoàn thành`), `paymentStatus` (`Chưa thanh toán` / `Đã thanh toán`), `isCompleted`.

## 6. Phân quyền

`isDocOwner()` / `isNewDocOwner()` cho cả hai collection.

## 7. Tích hợp AI

| Action | Xác nhận | Server Agent 2.0 |
|---|---|---|
| `CREATE_APPOINTMENT` | Không | ✅ tool `create_appointment` |
| `UPDATE_APPOINTMENT` | Không | ❌ |
| `DELETE_APPOINTMENT` | Bắt buộc | ❌ |
| `CREATE_CUSTOMER` | Không | ❌ |

Ngữ cảnh đọc: `scheduleProvider` + `scheduleRepository`.

## 8. Vấn đề tồn đọng

1. 3/4 action chưa có tool server.
2. Xóa giao dịch khi bỏ hoàn thành dùng `snap.forEach(async …)` nên không chờ xóa xong và lỗi bị bỏ qua.
3. `deleteCustomer` không kiểm tra lịch hẹn đang tham chiếu `customerId` (lịch hẹn giữ `customerName` nên vẫn hiển thị được).
