# 02 — Lớp học thêm (Class Management)

**Thư mục:** `features/class/` · **Tab:** `classes` · **Phụ thuộc:** Thu nhập, Dashboard, Trợ lý AI

## 1. Mục đích

Quản lý các lớp dạy thêm/online của giáo viên: danh sách học sinh, lịch học cố định trong tuần, các buổi học thực tế trong tháng và thù lao từng buổi. Đây là nguồn dữ liệu chính của phần "thù lao lớp học" trong phân hệ Thu nhập.

## 2. Màn hình và thành phần

| Thành phần | Chức năng |
|---|---|
| `ClassFeature.tsx` | Điểm vào; chuyển giữa danh sách và chi tiết lớp |
| `ClassListPage` | Danh sách lớp, KPI tháng của từng lớp, tạo/sửa/xóa lớp, nhập lớp từ Excel |
| `ClassDetailPage` | Chi tiết một lớp: học sinh, lịch mẫu, buổi học trong tháng, thống kê thù lao, xuất báo cáo |
| `ImportStudentModal` | Nhập danh sách lớp/học sinh từ Excel, tải tệp mẫu |
| `SchedulePatternModal` | Thiết lập lịch học cố định theo thứ trong tuần |
| `SessionEditModal` | Sửa một buổi học (trạng thái, giờ, nội dung bài dạy) |
| `hooks/useClassManager` | Hook gom state và thao tác của phân hệ (subscribe Firestore, CRUD) |

## 3. Mô hình dữ liệu

| Collection | Kiểu | Trường chính |
|---|---|---|
| `classes` | `ClassEntity` | `id`, `userId`, `className`, `centerName`, `baseFeePerSession`, `ratePerStudent`, `description` |
| `class_students` | `ClassStudentEntity` | `classId`, `fullName`, `phoneNumber`, `parentName`, `status` (`ACTIVE` \| `DROPPED`), `joinedDate`, `droppedDate`, `notes` |
| `schedule_patterns` | `SchedulePatternEntity` | `classId`, `dayOfWeek` (0 = CN … 6 = T7), `startTime`, `endTime` |
| `class_sessions` | `ClassSessionEntity` | `classId`, `sessionDate` (YYYY-MM-DD), `startTime`, `endTime`, `status` (`SCHEDULED` \| `COMPLETED` \| `CANCELLED` \| `HOLIDAY`), `calculatedHeadcount`, `calculatedSalary`, `lessonTopic` |

Kiểu dẫn xuất (không lưu DB): `ClassMonthlyMetrics` (KPI tháng), `TimeSliceBreakdown` (chia theo khoảng thời gian).

## 4. Quy tắc nghiệp vụ

### 4.1. Sĩ số tại một ngày — `getActiveStudentsOnDate`

Một học sinh được tính vào sĩ số ngày `D` khi:
- `joinedDate` trống hoặc `joinedDate ≤ D`, và
- nếu `status = DROPPED` thì phải có `droppedDate` và `droppedDate > D`.

Học sinh đã nghỉ mà không có `droppedDate` bị loại khỏi mọi ngày.

### 4.2. Thù lao một buổi — `calculateSessionSalary`

```
thù lao = baseFeePerSession + sĩ_số(ngày buổi học) × ratePerStudent
```

Sĩ số lấy theo §4.1 (học sinh đang theo học), **không** theo điểm danh thực tế.

### 4.3. Sinh buổi học theo tháng — `generateMonthlySessions`

1. Bắt buộc lớp đã có lịch mẫu, nếu không báo lỗi "Chưa thiết lập lịch định kỳ tuần".
2. Duyệt từng ngày trong tháng; ngày nào trùng `dayOfWeek` của lịch mẫu thì tạo buổi `SCHEDULED`.
3. Bỏ qua ngày đã có buổi học (chống trùng theo `sessionDate`).
4. Tính sẵn `calculatedHeadcount` và `calculatedSalary` tại thời điểm sinh.
5. Ghi bằng một `writeBatch`; trả về số buổi đã tạo.

### 4.4. Cập nhật buổi học

- `updateSessionStatus`, `bulkUpdateSessionStatus`: đổi trạng thái một/nhiều buổi.
- `bulkDeleteSessions`, `saveSingleSession`: xóa nhiều buổi, thêm buổi lẻ.
- `recalculateAllSessions`: tính lại sĩ số và thù lao cho mọi buổi khi đổi đơn giá lớp hoặc danh sách học sinh.

### 4.5. Học sinh

- `markStudentDropped` đặt `status = DROPPED` + `droppedDate`; `reactivateStudent` khôi phục.
- `deleteStudent` xóa hẳn (khác với cho nghỉ: lịch sử thù lao sẽ thay đổi khi tính lại).

### 4.6. Xóa lớp — `deleteClass`

Xóa dây chuyền: lớp + toàn bộ học sinh, lịch mẫu, buổi học của lớp.

### 4.7. KPI tháng — `calculateClassMonthlyMetrics`

Tính trên các buổi trong tháng `YYYY-MM`:
- `completedSessionsCount`: số buổi `COMPLETED`.
- `accumulatedSalaryToDate`: tổng thù lao các buổi `COMPLETED`.
- `projectedMonthlySalary`: tổng thù lao các buổi `COMPLETED` + `SCHEDULED`.

Thù lao ở đây được **tính lại** theo §4.2 tại thời điểm hiển thị, không đọc `calculatedSalary` đã lưu.

## 5. Nhập / xuất

| Hàm | Mô tả |
|---|---|
| `downloadClassStudentTemplate` | Tải tệp Excel mẫu |
| `parseClassExcelFile` | Đọc danh sách lớp (tên lớp, trung tâm, đơn giá buổi, đơn giá/học sinh) |
| `parseStudentExcelFile` | Đọc danh sách học sinh |
| `exportClassSalaryExcel` | Xuất bảng thù lao ra Excel |
| `generateSalaryReportText` | Tạo đoạn văn bản báo cáo thù lao để gửi nhanh |
| `seedSampleClassData` | Tạo dữ liệu mẫu cho tài khoản mới |

## 6. Phân quyền

Rule Firestore: `isDocOwner()` / `isNewDocOwner()` trên cả 4 collection. Mọi truy vấn client đều có `where('userId', '==', uid)`.

## 7. Tích hợp AI

| Action | Loại | Xác nhận | Server Agent 2.0 |
|---|---|---|---|
| `CREATE_CLASS`, `UPDATE_CLASS` | Ghi | Không | ❌ chưa có tool |
| `DELETE_CLASS` | Xóa dây chuyền | Bắt buộc | ❌ chưa có tool |
| `ADD_STUDENT` | Ghi | Không | ❌ chưa có tool |
| `DELETE_STUDENT` | Xóa | Bắt buộc | ❌ chưa có tool |

Ngữ cảnh đọc: `classProvider` + `classRepository` cung cấp lớp, sĩ số, buổi học cho AI.

## 8. Vấn đề tồn đọng

1. Action AI của phân hệ chưa chạy trên server Agent 2.0 (báo thành công giả, xem tài liệu AI).
2. `calculatedSalary` / `calculatedHeadcount` lưu lúc sinh buổi, trong khi KPI và Thu nhập tính lại khi hiển thị. Nếu đổi đơn giá mà không gọi `recalculateAllSessions`, hai trường lưu trong DB (và dữ liệu AI đọc qua repository, nếu dùng trường này) sẽ lệch với giao diện.
3. Chống trùng theo ngày (`existingDates`): lớp có 2 khung giờ trong cùng một thứ chỉ được tạo **1 buổi** mỗi ngày đó.
