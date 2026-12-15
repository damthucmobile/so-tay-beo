# 03 — Thời khóa biểu nhà trường (Teaching Schedule)

**Thư mục:** `features/teaching-schedule/` · **Tab:** `teaching_schedule` · **Phụ thuộc:** Thông báo (push, Zalo, cron), Dashboard, Trợ lý AI

## 1. Mục đích

Nhập thời khóa biểu (TKB) toàn trường từ Excel hoặc ảnh, cho phép giáo viên xem lịch dạy của mình hoặc của một lớp, theo dõi tiết đang dạy theo thời gian thực và nhận nhắc nhở trước tiết.

## 2. Màn hình và thành phần

| Thành phần | Chức năng |
|---|---|
| `TeachingScheduleFeature` | Điểm vào, chọn TKB và chế độ xem |
| `TimetableHeaderBanner` | Tiêu đề TKB, chọn giáo viên/lớp, nút nhập, in, nhắc nhở |
| `LiveScheduleTrackerBanner` | Tiết đang dạy / tiết kế tiếp hôm nay |
| `TeacherScheduleView`, `TeacherWeeklyGridView` | Lịch theo giáo viên (danh sách / lưới tuần) |
| `ClassScheduleView`, `ClassWeeklyGridView` | Lịch theo lớp |
| `MatrixTimetableDesktop` | Ma trận toàn trường (desktop) |
| `TimetableDetailsTab` | Bảng chi tiết, thống kê theo giáo viên (`TeacherDayStats`) |
| `EditPeriodModal` | Thêm/sửa/xóa một tiết |
| `ImportModal` | Nhập TKB từ Excel hoặc ảnh (OCR AI) |
| `PrintTimetableModal` | Xuất ảnh/in TKB (`html-to-image`) |
| `TeachingReminderModal` | Cấu hình nhắc nhở |
| `GlobalTeachingReminderScheduler` | Hẹn giờ nhắc phía client (gắn ở `Providers`) |

Chế độ xem (`TeachingScheduleViewMode`): `teacher` · `class` · `matrix` · `details`.

## 3. Mô hình dữ liệu

Collection `school_timetables`, mỗi TKB là **một document**:

```ts
SchoolTimetable {
  id, userId, schoolName, title,
  teachers: string[], classes: string[], subjects: string[],
  entries: TimetableEntry[],
  periodTimes?: PeriodTimeConfig   // giờ bắt đầu/kết thúc từng tiết
}
TimetableEntry {
  id, dayOfWeek: 'Hai'|'Ba'|'Tư'|'Năm'|'Sáu'|'Bảy',
  session: 'Sáng'|'Chiều', period: number,
  className, subject, teacher, room?, note?, startTime?, endTime?
}
```

Giờ tiết mặc định — `DEFAULT_PERIOD_TIMES` trong `features/teaching-schedule/types.ts`, **nguồn duy nhất** cho giao diện, AI, nhắc nhở phía client và cron. Tiết có `startTime`/`endTime` riêng thì dùng giờ riêng (`getEntryTime`).

| Tiết | Sáng | Chiều |
|---|---|---|
| 1 | 07:15–08:00 | 13:30–14:15 |
| 2 | 08:05–08:50 | 14:20–15:05 |
| 3 | 09:10–09:55 | 15:15–16:00 |
| 4 | 10:00–10:45 | 16:05–16:50 |
| 5 | 10:50–11:35 | 16:55–17:40 |

Cấu hình nhắc nhở lưu ở `reminder_settings` (ID dạng `${uid}_…`).

## 4. Luồng nghiệp vụ

### 4.1. Nhập TKB

- **Excel** — `parseSchoolTimetable(buffer, fileName)`: ưu tiên sheet `TOAN TRUONG`, nếu không có lấy sheet đầu; đọc tiêu đề/metadata ở các dòng đầu, rồi đọc ma trận thứ × buổi × tiết × lớp thành `entries[]`, đồng thời tổng hợp danh sách giáo viên/lớp/môn.
- **Ảnh** — gửi ảnh qua `/api/ai/gemini` với prompt `promptTemplates.ocrScheduleExtract` để Gemini trả JSON entries.
- Lưu bằng `setTimetable` → `saveSchoolTimetable`.

### 4.2. Chỉnh sửa tiết (store `useTeachingScheduleStore`)

| Hàm | Mô tả |
|---|---|
| `addTimetableEntry` | Thêm tiết, trả về ID mới |
| `updateTimetableEntry` | Sửa một tiết theo `entryId` |
| `swapTimetableEntries` | Đổi chỗ 2 tiết |
| `moveTimetableEntry` | Chuyển tiết sang thứ/buổi/tiết khác |
| `deleteTimetableEntry` | Xóa tiết |
| `saveUpdatedTimetable` | Ghi toàn bộ document sau khi sửa |
| `clearTimetable` | Xóa TKB |

Mọi thao tác sửa ghi lại **cả document** (`entries[]` nằm trong một doc).

### 4.3. "Giáo viên của tôi"

`setMyTeacher(name)` lưu tên giáo viên của người dùng (cục bộ). Giá trị này quyết định: lịch mặc định khi mở tab, banner tiết hiện tại, nhắc nhở và ngữ cảnh gửi AI (`teacherName`).

### 4.4. Theo dõi tiết theo thời gian thực — `calculateLiveScheduleStatus`

- Chủ nhật → `dayState = 'weekend'`.
- Hôm nay không có tiết → `free_day`.
- Ngược lại: đổi giờ tiết sang phút, sắp xếp, xác định `activePeriod` (đang dạy) và `nextPeriod` (tiết sắp tới có `startMin > hiện tại`).

### 4.5. Nhắc nhở

Mặc định (`DEFAULT_TEACHING_REMINDER_SETTINGS`): tắt; khi bật gồm bản tin sáng 06:45, bản tin tối 20:00 (lịch ngày mai), nhắc trước tiết 15 phút. Kênh Zalo tùy chọn (`zalo.phoneNumber`, `zaloUserId`, `testMode`).

Ba cơ chế gửi:
1. **Client** — `GlobalTeachingReminderScheduler` hẹn giờ khi ứng dụng đang mở.
2. **Cron** — `/api/cron/reminders` quét TKB của người dùng đã bật nhắc và gửi FCM.
3. **Zalo** — `/api/zalo/send` (xem tài liệu Nền tảng).

## 5. Phân quyền

`school_timetables`: `isDocOwner()` / `isNewDocOwner()`. `reminder_settings`: chủ sở hữu theo `userId` hoặc tiền tố ID `${uid}_`.

## 6. Tích hợp AI

| Action | Xác nhận | Server Agent 2.0 |
|---|---|---|
| `SET_MY_TEACHER` | Không | ❌ |
| `ADD_TIMETABLE_ENTRY`, `UPDATE_TIMETABLE_ENTRY` | Không | ❌ |
| `SWAP_TIMETABLE_ENTRIES`, `MOVE_TIMETABLE_ENTRY` | Bắt buộc | ❌ |
| `DELETE_TIMETABLE_ENTRY` | Bắt buộc | ❌ |
| `UPDATE_PERIOD_NOTE` | Không | ❌ (bản cũ cũng chỉ trả thông báo, không lưu) |

Ngữ cảnh đọc: `teachingProvider` + `timetableRepository`. Modal `GeminiAssistantModal` hỗ trợ soạn giáo án GDPT 2018 và tin nhắn dặn dò phụ huynh (`promptTemplates`).

## 7. Vấn đề tồn đọng

1. Toàn bộ action TKB chưa chạy trên server Agent 2.0.
2. "Giáo viên của tôi" lưu cục bộ, không đồng bộ giữa thiết bị; cron server phải dựa vào `selectedTeacher` trong `reminder_settings`.
3. Lưu cả document mỗi lần sửa một tiết: hai thiết bị sửa cùng lúc có thể ghi đè nhau.
4. ✅ Đã sửa 15/12/2026: cron từng dùng bảng giờ riêng (chiều bắt đầu 13:00) lệch với giao diện (13:30); nay dùng chung `getEntryTime`.
