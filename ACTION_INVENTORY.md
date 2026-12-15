# ACTION INVENTORY: SỔ TAY BÉO PERSONAL AI AGENT
**Phiên bản:** Phase 0 Action Inventory  
**Ngày thực hiện:** 09/11/2026  
**Nguồn phân tích:** `core/ai/agentActionDispatcher.ts` (1793 dòng code)

---

## 1. DANH SÁCH KIỂM KÊ 38 HÀNH ĐỘNG (ACTION INVENTORY TABLE)

Dưới đây là bảng kiểm kê chi tiết toàn bộ 38 hành động đang được định nghĩa và thực thi trong hệ thống:

| STT | Tên Action | Module | Phân loại | Tham số đầu vào (Input Params) | Tác dụng phụ (Side Effects) & Triển khai thực tế | Mức rủi ro | Cần xác nhận? |
|---|---|---|---|---|---|---|---|
| 1 | `CREATE_TRIP` | Travel | Write | `title`, `destination`, `startDate`, `endDate`, `budget`, `notes`, `tags` | Gọi `useTravelStore.getState().addTrip(...)` -> Ghi vào collection `travel_trips`. | Trung bình | Không |
| 2 | `UPDATE_TRIP` | Travel | Write | `tripId` hoặc `tripTitle`, `title`, `destination`, `startDate`, `endDate`, `budget`, `spent`, `status`, `notes`, `update` | Gọi `useTravelStore.getState().updateTrip(...)` -> Cập nhật `travel_trips`. | Trung bình | Không |
| 3 | `DELETE_TRIP` | Travel | Destructive | `tripId` hoặc `tripTitle` | Gọi `useTravelStore.getState().deleteTrip(...)` -> Xóa document trong `travel_trips`. | Cao | **Bắt buộc** |
| 4 | `ADD_TRIP_ACTIVITY` | Travel | Write | `tripId` hoặc `tripTitle`, `dayNumber`, `title`, `time`, `category`, `location`, `cost`, `notes` | Gọi `useTravelStore.getState().addActivity(...)` -> Cập nhật mảng activity trong trip. | Thấp | Không |
| 5 | `ADD_TRIP_CHECKLIST` | Travel | Write | `tripId` hoặc `tripTitle`, `text`, `category` | Gọi `useTravelStore.getState().addChecklistItem(...)` -> Cập nhật checklist trong trip. | Thấp | Không |
| 6 | `CREATE_CLASS` | Class | Write | `className`, `centerName`, `baseFeePerSession`, `ratePerStudent`, `description` | Gọi `saveClass(...)` trong `classService` -> Ghi collection `classes`. | Trung bình | Không |
| 7 | `UPDATE_CLASS` | Class | Write | `classId` hoặc `className`, các trường cần update | Gọi `saveClass({ ...params, id }, uid)` -> Ghi collection `classes`. | Trung bình | Không |
| 8 | `DELETE_CLASS` | Class | Destructive | `classId` hoặc `className` | Gọi `deleteClass(...)` -> Xóa lớp, xóa toàn bộ học sinh, lịch mẫu và buổi học liên đới. | Rất cao | **Bắt buộc** |
| 9 | `ADD_STUDENT` | Class | Write | `classId` hoặc `className`, `fullName`, `phoneNumber`, `parentName`, `notes` | Gọi `saveStudent(...)` -> Ghi collection `class_students`. | Thấp | Không |
| 10 | `DELETE_STUDENT` | Class | Destructive | `studentId` hoặc `fullName` | Gọi `deleteStudent(...)` -> Xóa document trong `class_students`. | Cao | **Bắt buộc** |
| 11 | `CREATE_APPOINTMENT` | Schedule | Write | `title`, `customerName`, `customerId`, `date`, `price`, `durationMinutes`, `location`, `notes`, `priority` | Gọi `saveAppointment(...)` trong `scheduleService` -> Ghi collection `appointments`. | Trung bình | Không |
| 12 | `UPDATE_APPOINTMENT` | Schedule | Write | `appointmentId` hoặc `title`, các trường cần update | Gọi `saveAppointment({ ...params, id }, uid)` -> Cập nhật `appointments`. | Trung bình | Không |
| 13 | `DELETE_APPOINTMENT` | Schedule | Destructive | `appointmentId` hoặc `title` | Gọi `deleteAppointment(...)` -> Xóa document trong `appointments`. | Cao | **Bắt buộc** |
| 14 | `CREATE_CUSTOMER` | Schedule | Write | `name`, `phone`, `email`, `group`, `notes`, `address` | Gọi `saveCustomer(...)` -> Ghi collection `customers`. | Thấp | Không |
| 15 | `SET_MY_TEACHER` | Teaching | Write | `teacherName` hoặc `name` | Gọi `useTeachingScheduleStore.getState().setMyTeacher(...)` -> Cập nhật LocalStorage/Store. | Thấp | Không |
| 16 | `UPDATE_PERIOD_NOTE` | Teaching | Write | `note` hoặc `message` | Hiện chỉ trả về thông báo xác nhận đã ghi nhận lưu ý. | Thấp | Không |
| 17 | `UPDATE_TIMETABLE_ENTRY` | Teaching | Write | `entryId`, `dayOfWeek`, `period`, `session`, `className`, `subject`, `teacher`, `room`, `note` | Gọi `store.updateTimetableEntry(...)` -> Cập nhật entries trong `school_timetables`. | Trung bình | Không |
| 18 | `SWAP_TIMETABLE_ENTRIES` | Teaching | Write | `first: { dayOfWeek, period, className }`, `second: { dayOfWeek, period, className }` | Đổi chéo 2 tiết dạy trong `school_timetables` qua `store.swapTimetableEntries(...)`. | Trung bình | **Bắt buộc** |
| 19 | `MOVE_TIMETABLE_ENTRY` | Teaching | Write | `fromDay`, `fromPeriod`, `className`, `toDay`, `toPeriod`, `toSession` | Chuyển vị trí tiết dạy trong `school_timetables` qua `store.moveTimetableEntry(...)`. | Trung bình | **Bắt buộc** |
| 20 | `DELETE_TIMETABLE_ENTRY` | Teaching | Destructive | `entryId`, `dayOfWeek`, `period`, `session`, `className` | Xóa tiết dạy khỏi `school_timetables` qua `store.deleteTimetableEntry(...)`. | Cao | **Bắt buộc** |
| 21 | `ADD_TIMETABLE_ENTRY` | Teaching | Write | `dayOfWeek`, `session`, `period`, `className`, `subject`, `teacher`, `room`, `note`, `startTime`, `endTime` | Thêm tiết mới vào `school_timetables` qua `store.addTimetableEntry(...)`. | Trung bình | Không |
| 22 | `CREATE_EXPENSE` | Spending | Write | `amount`, `category`, `description`, `date`, `time`, `paymentMethod`, `notes` | Gọi `useSpendingStore.getState().createExpense(...)` -> Ghi `expenses`. | Trung bình | Không |
| 23 | `CREATE_INCOME` | Spending | Write | `amount`, `category`, `description`, `date`, `time`, `paymentMethod`, `notes` | Gọi `createExpense({ ...type: 'income' })` -> Ghi `expenses`. | Trung bình | Không |
| 24 | `UPDATE_EXPENSE` | Spending | Write | `id` hoặc `description`, `update: { amount, ... }` | Gọi `useSpendingStore.getState().updateExpense(...)` -> Cập nhật `expenses`. | Trung bình | Không |
| 25 | `DELETE_EXPENSE` | Spending | Destructive | `id` hoặc `description` | Gọi `useSpendingStore.getState().deleteExpense(...)` -> Xóa document `expenses`. | Cao | **Bắt buộc** |
| 26 | `SET_MONTHLY_BUDGET` | Spending | Write | `month` (yyyy-MM), `totalBudget` | Gọi `useSpendingStore.getState().setMonthlyBudget(...)` -> Ghi `expense_budgets`. | Trung bình | Không |
| 27 | `CREATE_EXPENSE_CATEGORY` | Spending | Write | `label`, `type` ('expense'\|'income'), `iconName`, `color`, `description` | Gọi `useSpendingStore.getState().addCustomCategory(...)` -> Ghi `expense_categories`. | Thấp | Không |
| 28 | `RECORD_HEALTH_METRIC` | Health | Write | `metricName`, `metricCode`, `value`, `unit`, `measuredAt`, `category`, `notes` | Gọi `HealthService.addSingleMetric(...)` -> Ghi collection `health_metrics`. | Thấp | Không |
| 29 | `UPDATE_HEALTH_METRIC` | Health | Write | `metricCode` hoặc `metricName`, `update: { value, notes }` | Cập nhật document trong collection `health_metrics`. | Thấp | Không |
| 30 | `DELETE_HEALTH_METRIC` | Health | Destructive | `metricCode` hoặc `metricName` hoặc `id` | Xóa document trong collection `health_metrics`. | Cao | **Bắt buộc** |
| 31 | `IMPORT_HEALTH_RECORD` | Health | Write | `hospitalName`, `recordDate`, `diagnosis`, `doctorName`, `metrics: []` | Gọi `HealthService.saveCompleteHealthRecord(...)` -> Ghi `health_records` & `health_metrics`. | Trung bình | Không |
| 32 | `DELETE_HEALTH_RECORD` | Health | Destructive | `recordId` hoặc `hospitalName` | Xóa document trong `health_records` và các metrics liên quan. | Cao | **Bắt buộc** |
| 33 | `CREATE_CHECKUP_SESSION`| Health | Write | `title`, `checkupDate`, `hospitalName`, `doctorName`, `clinicalConclusion`, `specialtiesSummary` | Gọi `HealthService.saveCheckupSession(...)` -> Ghi `health_checkups`. | Trung bình | Không |
| 34 | `UPDATE_CHECKUP_SESSION`| Health | Write | `sessionId`, `clinicalConclusion`, `doctorName`, `specialtiesSummary`, ... | Cập nhật document trong `health_checkups`. | Trung bình | Không |
| 35 | `DELETE_CHECKUP_SESSION`| Health | Destructive | `sessionId` | Gọi `HealthService.deleteCheckupSession(...)` -> Xóa document `health_checkups`. | Cao | **Bắt buộc** |
| 36 | `ADD_FAMILY_EVENT` | Family | Write | `title`, `date`, `category`, `notes` | Ghi trực tiếp Firestore collection `family_events` (`setDoc`). | Thấp | Không |
| 37 | `ADD_EDUCATION_GOAL` | Education | Write | `title` hoặc `goal`, `targetDate`, `notes` | Ghi trực tiếp Firestore collection `education_goals` (`setDoc`). | Thấp | Không |
| 38 | `GENERIC_MODULE_ACTION` | Generic | Read/Write | `moduleName`, `params: {}` | Placeholder ghi nhận yêu cầu mở rộng tương lai (chưa ghi DB). | Thấp | Không |

---

## 2. PHÂN TÍCH QUAN TRỌNG VỀ HÀNH VI VÀ TÁC DỤNG PHỤ

1. **Sự phụ thuộc vào Client Zustand Store**:
   - Có đến 18/38 actions gọi trực tiếp `useTravelStore.getState()`, `useTeachingScheduleStore.getState()`, `useSpendingStore.getState()`.
   - Các hàm này chạy hoàn toàn trên trình duyệt người dùng (Client Component).
   - Nếu chuyển đổi trực tiếp sang Server Tool Execution, server không thể gọi Zustand Store của Client. Server phải gọi trực tiếp **Firebase Admin SDK** để cập nhật database, sau đó Client cần Realtime Listener (`onSnapshot`) để tự động đồng bộ lại UI.
2. **Tìm kiếm đối tượng bằng tên mờ (Fuzzy matching by name)**:
   - Các hành động như `UPDATE_TRIP`, `DELETE_CLASS`, `DELETE_STUDENT`, `UPDATE_APPOINTMENT`, `DELETE_EXPENSE` hiện đang quét toàn bộ danh sách bằng hàm `findDocs` hoặc `Array.find` dựa trên chuỗi văn bản (`className.toLowerCase().includes(...)`).
   - Điều này tiềm ẩn nguy cơ xóa nhầm đối tượng nếu người dùng có 2 lớp học hoặc 2 khoản chi có tên tương tự nhau.
   - *Khắc phục trong V4:* Với các hành động Destructive (`DELETE_*`, `SWAP_*`), bắt buộc chuyển thành **Two-Step Confirmation** (Bước 1: Server tìm kiếm và liệt kê chính xác ID/tên đối tượng $\to$ Bước 2: Người dùng xác nhận trên giao diện $\to$ Bước 3: Mới thực thi xóa).
