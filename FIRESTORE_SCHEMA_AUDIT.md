# FIRESTORE SCHEMA AUDIT: SỔ TAY BÉO PERSONAL AI AGENT
**Phiên bản:** Phase 0 Firestore Schema Audit  
**Ngày thực hiện:** 09/11/2026  
**Nguồn phân tích:** `core/firebase/db/constants.ts`, `firestore.rules`, và các Services trong `features/*`

---

## 1. BẢNG ĐỐI SOÁT TOÀN DIỆN CÁC COLLECTIONS THỰC TẾ

Dưới đây là bảng đối soát chi tiết từng collection trong Firestore, đối chiếu giữa mã nguồn hằng số, luật bảo mật và trường xác định chủ sở hữu:

| Tên Collection trong Firestore | Hằng số tại `constants.ts` | Trạng thái trong `firestore.rules` | Field xác định chủ sở hữu (Ownership Field) | Cấu trúc Document thực tế trong Code |
|---|---|---|---|---|
| `school_timetables` | `COLLECTIONS.SCHOOL_TIMETABLES` | Đã khai báo (`allow read, write: if isDocOwner() / isNewDocOwner()`) | `userId: string` | Top-level doc: `{ id, userId, schoolName, title, teachers: [], classes: [], subjects: [], entries: [{ dayOfWeek, session, period, className, subject, teacher, room, note }] }` |
| `expenses` | `COLLECTIONS.EXPENSES` | Đã khai báo (`allow read, write: if isDocOwner() / isNewDocOwner()`) | `userId: string` | Top-level doc: `{ id, userId, amount: number, category: string, description: string, date: "YYYY-MM-DD", time: "HH:mm", paymentMethod, type: "expense" \| "income", notes }` |
| `expense_budgets` | `COLLECTIONS.EXPENSE_BUDGETS` | Đã khai báo (Hỗ trợ regex `budgetId.matches('^' + uid + '_.*')`) | **Composite ID:** `${userId}_${month}` kèm field `userId: string` | Top-level doc: `{ id: "${userId}_${month}", userId, month: "YYYY-MM", totalBudget: number, updatedAt }` |
| `expense_categories` | `COLLECTIONS.EXPENSE_CATEGORIES` | Đã khai báo (`allow read, write: if isDocOwner()`) | `userId: string` | Top-level doc: `{ id, userId, label, type: "expense" \| "income", iconName, color, description }` |
| `health_metrics` | `COLLECTIONS.HEALTH_METRICS` | Đã khai báo (`allow read: if true; allow write: if isAuthenticated()`) | `userId: string` | Top-level doc: `{ id, userId, metricName, metricCode, value: number, unit, measuredAt: string, category, checkupSessionId, status }` |
| `health_records` | `COLLECTIONS.HEALTH_RECORDS` | Đã khai báo (`allow read: if true; allow write: if isAuthenticated()`) | `userId: string` | Top-level doc: `{ id, userId, hospitalName, recordDate, diagnosis, doctorName, metrics: [] }` |
| `health_checkups` | `COLLECTIONS.HEALTH_CHECKUPS` | Đã khai báo (`allow read: if true; allow write: if isAuthenticated()`) | `userId: string` | Top-level doc: `{ id, userId, title, checkupDate, hospitalName, doctorName, clinicalConclusion, specialtiesSummary: {} }` |
| `meal_plans` | `COLLECTIONS.MEAL_PLANS` | Đã khai báo (`allow read: if true; allow write: if isAuthenticated()`) | `userId: string` | Top-level doc: `{ id, userId, title, targetCalories, days: [{ dayOfWeek, dayName, breakfast, lunch, dinner, snacks }] }` |
| `nutrition_profiles` | `COLLECTIONS.NUTRITION_PROFILES` | Đã khai báo | `userId: string` | Top-level doc: `{ id: userId, userId, height, weight, bmr, tdee, allergies: [] }` |
| `travel_trips` | `COLLECTIONS.TRAVEL_TRIPS` | Đã khai báo (`allow read, write: if isDocOwner()`) | `userId: string` | Top-level doc: `{ id, userId, title, destination, startDate, endDate, budget, spent, status, itinerary: [], checklist: [] }` |
| `classes` | `COLLECTIONS.CLASSES` | Đã khai báo (`allow read, write: if isDocOwner()`) | `userId: string` | Top-level doc: `{ id, userId, className, centerName, baseFeePerSession, ratePerStudent, description }` |
| `class_students` | `COLLECTIONS.CLASS_STUDENTS` | Đã khai báo (`allow read, write: if isDocOwner()`) | `userId: string` | Top-level doc: `{ id, userId, classId, fullName, phoneNumber, parentName, notes }` |
| `schedule_patterns` | `COLLECTIONS.SCHEDULE_PATTERNS` | Đã khai báo (`allow read, write: if isDocOwner()`) | `userId: string` | Top-level doc: `{ id, userId, classId, dayOfWeek, session, period }` |
| `class_sessions` | `COLLECTIONS.CLASS_SESSIONS` | Đã khai báo (`allow read, write: if isDocOwner()`) | `userId: string` | Top-level doc: `{ id, userId, classId, date, status, studentAttendance: {} }` |
| `appointments` | `COLLECTIONS.APPOINTMENTS` | Đã khai báo (`allow read, write: if isDocOwner()`) | `userId: string` | Top-level doc: `{ id, userId, title, customerId, customerName, date, price, durationMinutes, location }` |
| `customers` | `COLLECTIONS.CUSTOMERS` | Đã khai báo (`allow read, write: if isDocOwner()`) | `userId: string` | Top-level doc: `{ id, userId, name, phone, email, group, notes, address }` |
| `ai_chat_sessions` | `COLLECTIONS.AI_CHAT_SESSIONS` | Đã khai báo (`allow read, write: if isDocOwner()`) | `userId: string` | Top-level doc: `{ id: sessionId, userId, title, messages: [{ role, content, timestamp, attachments }], createdAt, updatedAt }` |
| `family_events` | Chưa có trong `constants.ts` (Dùng hardcode string ở `agentActionDispatcher.ts:1606`) | Đã có trong `firestore.rules:383` (`match /family_events/{id}`) | `userId: string` | Top-level doc: `{ id, userId, title, date, category, notes, createdAt }` |
| `education_goals` | Chưa có trong `constants.ts` (Dùng hardcode string ở `agentActionDispatcher.ts:1643`) | Đã có trong `firestore.rules:387` (`match /education_goals/{id}`) | `userId: string` | Top-level doc: `{ id, userId, title, targetDate, status, notes, createdAt }` |
| `ai_memories` | **CHƯA TỒN TẠI** | **CHƯA TỒN TẠI TRONG RULES** | `userId: string` | Cần bổ sung cho Long-term Memory trong Phase 4 |
| `ai_tool_executions`| **CHƯA TỒN TẠI** | **CHƯA TỒN TẠI TRONG RULES** | `userId: string` | Cần bổ sung cho Audit Log & Idempotency trong Phase 3 |

---

## 2. PHÂN TÍCH QUAN TRỌNG VỀ BẢO MẬT KHI DÙNG FIREBASE ADMIN SDK

1. **Đặc thù của Firebase Admin SDK**:
   - Khi chạy ở Server (Next.js Node.js Runtime), `adminDb = admin.firestore()` khởi tạo bằng quyền Service Account (`core/firebase/admin/index.ts`).
   - **Service Account hoàn toàn bỏ qua (bypass) `firestore.rules`**.
   - Điều này có nghĩa: Bất kỳ lệnh query nào như `adminDb.collection('expenses').get()` sẽ trả về **toàn bộ chi tiêu của tất cả người dùng trong hệ thống**.
2. **Quy tắc thiết kế Repository Layer bắt buộc**:
   - Không một Provider nào được phép truy vấn trực tiếp `adminDb`.
   - Mọi truy vấn bắt buộc phải đi qua `BaseAdminRepository`.
   - `BaseAdminRepository` tự động gán cứng:
     ```typescript
     query = query.where('userId', '==', ctx.verifiedUid);
     ```
   - Trường hợp đặc biệt `expense_budgets`: Tài liệu có ID dạng `${userId}_${month}`. Khi lấy trực tiếp theo Document ID (`docRef`), Repository phải kiểm tra:
     ```typescript
     if (!docId.startsWith(`${ctx.verifiedUid}_`)) {
       throw new PermissionError('Không có quyền truy cập ngân sách của người dùng khác.');
     }
     ```
3. **Quy chuẩn giới hạn (Limits & Pagination)**:
   - Các collection giao dịch phát sinh liên tục như `expenses`, `health_metrics`, `class_sessions` bắt buộc phải có `limit(N)` (mặc định $\le 50$, tối đa $100$) và lọc theo khoảng thời gian (`startDate`, `endDate`). Tuyệt đối không fetch toàn bộ collection.
