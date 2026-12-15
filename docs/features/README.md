# Tài liệu thiết kế chi tiết theo tính năng — Sổ Tay Béo

**Cập nhật:** 15/12/2026 · **Nhánh:** `nang_cap_ai` · **Tổng quan kiến trúc:** [../THIET_KE_CHI_TIET.md](../THIET_KE_CHI_TIET.md)

Mỗi tài liệu theo cùng bố cục: Mục đích → Màn hình/thành phần → Mô hình dữ liệu → Luồng và quy tắc nghiệp vụ → Service/API → Phân quyền → Tích hợp AI → Vấn đề tồn đọng.

| # | Tài liệu | Phạm vi | Collection chính |
|---|---|---|---|
| 00 | [Nền tảng dùng chung](00-nen-tang.md) | Khung ứng dụng, đăng nhập, dữ liệu, theo dõi hoạt động, R2, thông báo, cài đặt, Gia đình & Giáo dục | `users`, `reminder_settings`, `push_subscriptions`, `zalo_user_mappings`, `family_events`, `education_goals` |
| 01 | [Trang chủ (Dashboard)](01-dashboard.md) | KPI, dòng thời gian hôm nay, biểu đồ | — (chỉ đọc) |
| 02 | [Lớp học thêm](02-lop-hoc.md) | Lớp, học sinh, lịch mẫu, buổi học, thù lao | `classes`, `class_students`, `schedule_patterns`, `class_sessions` |
| 03 | [Thời khóa biểu trường](03-thoi-khoa-bieu.md) | Nhập TKB, xem theo GV/lớp, tiết hiện tại, nhắc dạy | `school_timetables` |
| 04 | [Lịch tự do & khách hàng](04-lich-tu-do.md) | Lịch hẹn 1-1, danh bạ | `appointments`, `customers` |
| 05 | [Thu nhập](05-thu-nhap.md) | Hợp nhất thù lao lớp + lịch tự do | `transactions` |
| 06 | [Chi tiêu đời sống](06-chi-tieu.md) | Thu – chi, ngân sách, danh mục | `expenses`, `expense_budgets`, `expense_categories` |
| 07 | [Sức khỏe](07-suc-khoe.md) | Chỉ số, phiếu khám (AI), thực đơn, lịch tập, nhắc nhở | 9 collection `health_*`, `nutrition_*`, `meal_plans`, `workout_*`, `daily_*` |
| 08 | [Du lịch](08-du-lich.md) | Chuyến đi, nhật ký, chia tiền, hành lý, chia sẻ | `travel_trips`, `travel_journals`, `travel_expenses`, `travel_checklists`, `travel_documents` |
| 09 | [Trợ lý AI & Agent 2.0](09-tro-ly-ai.md) | Chat, ngữ cảnh, action, lưu hội thoại, bộ nhớ | `ai_chat_sessions`, `ai_memories` |

## Trạng thái action AI trên server Agent 2.0

| Phân hệ | Có tool server | Chạy phía client qua `clientActions` |
|---|---|---|
| Chi tiêu | `CREATE_EXPENSE`, `CREATE_INCOME`, `DELETE_EXPENSE` | 3 |
| Sức khỏe | `RECORD_HEALTH_METRIC` | 7 |
| Du lịch | `CREATE_TRIP` | 4 |
| Lịch tự do | `CREATE_APPOINTMENT` | 3 |
| Lớp học | — | 5 |
| TKB | — | 7 |
| Gia đình, Giáo dục, Generic | — | 3 |
| **Tổng** | **6** | **32** |

## Vấn đề nghiêm trọng cần xử lý trước

| # | Vấn đề | Tài liệu |
|---|---|---|
| 1 | ~~Agent 2.0 báo thành công giả cho 32/38 action~~ — ✅ đã sửa 15/12/2026 (chuyển về client) | 09 §7 |
| 2 | ~~Dữ liệu sức khỏe đọc công khai~~ — ✅ đã sửa 15/12/2026 | 07 §7 |
| 3 | ~~Dữ liệu du lịch đọc được bởi mọi tài khoản~~ — ✅ đã sửa 15/12/2026; còn token chia sẻ chỉ kiểm tra phía client | 08 §5 |
| 4 | ~~11 API route không xác thực~~ — ✅ đã sửa 15/12/2026 (2 route công khai có chủ đích) | 00 §9 |
