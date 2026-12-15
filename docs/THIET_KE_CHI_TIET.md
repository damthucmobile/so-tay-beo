# TÀI LIỆU THIẾT KẾ CHI TIẾT — SỔ TAY BÉO

**Phiên bản:** 1.0 (rà soát toàn bộ mã nguồn)
**Ngày:** 15/12/2026
**Nhánh rà soát:** `nang_cap_ai` (gồm cả thay đổi chưa commit)
**Firebase project:** `workscheduler190720`

> **Tài liệu chi tiết theo từng tính năng:** [docs/features/](features/README.md). File này là bản tổng quan; khi hai nơi khác nhau, tài liệu trong `features/` là bản chính.
>
> Tài liệu này thay thế các bản audit rời rạc ở thư mục gốc (`SOURCE_AUDIT.md`, `FIRESTORE_SCHEMA_AUDIT.md`, `ACTION_INVENTORY.md`, `MIGRATION_MAPPING.md`). Các bản đó vẫn giữ làm tham chiếu lịch sử của Phase 0.

---

## Mục lục

1. [Tổng quan sản phẩm](#1-tổng-quan-sản-phẩm)
2. [Kiến trúc hệ thống](#2-kiến-trúc-hệ-thống)
3. [Nền tảng dùng chung (core)](#3-nền-tảng-dùng-chung-core)
4. [Các phân hệ chức năng](#4-các-phân-hệ-chức-năng)
5. [Trợ lý AI và AI Agent 2.0](#5-trợ-lý-ai-và-ai-agent-20)
6. [API Routes](#6-api-routes)
7. [Mô hình dữ liệu Firestore](#7-mô-hình-dữ-liệu-firestore)
8. [Bảo mật](#8-bảo-mật)
9. [Cấu hình và triển khai](#9-cấu-hình-và-triển-khai)
10. [Vấn đề tồn đọng và khuyến nghị](#10-vấn-đề-tồn-đọng-và-khuyến-nghị)

---

## 1. Tổng quan sản phẩm

Sổ Tay Béo là ứng dụng web (PWA) quản lý cá nhân cho giáo viên. Ứng dụng gom các mảng công việc và đời sống vào một giao diện, với một trợ lý AI đọc được dữ liệu của mọi phân hệ.

| Nhóm | Phân hệ | Tab (`NavTabId`) |
|---|---|---|
| Tổng quan | Dashboard | `dashboard` |
| Giảng dạy | Lớp học thêm, Thời khóa biểu trường, Lịch tự do & khách hàng, Thu nhập | `classes`, `teaching_schedule`, `schedule`, `income` |
| Tài chính | Chi tiêu đời sống | `spending` |
| Sức khỏe | Chỉ số, hồ sơ khám, dinh dưỡng, tập luyện | `health` |
| Du lịch | Chuyến đi, nhật ký, ngân sách, checklist | `travel`, `travel_journal`, `travel_budget`, `travel_checklist` |
| Khác | Trợ lý AI, Hướng dẫn, Cài đặt, Gia đình, Học tập | `ai_assistant`, `guide`, `settings`, `family`, `education` |

`family` và `education` hiện chỉ hiển thị `BlankModuleView`; dữ liệu của chúng chỉ được ghi qua action AI.

---

## 2. Kiến trúc hệ thống

### 2.1. Công nghệ

| Lớp | Công nghệ |
|---|---|
| Framework | Next.js 16.3 (App Router), React 19.2, TypeScript |
| UI | Tailwind CSS 4, component kiểu shadcn (`components/ui`), `lucide-react` |
| State client | Zustand 5 (store theo phân hệ), TanStack Query 5 (mới, dùng cho AI Agent) |
| Dữ liệu | Firebase Firestore (client SDK + Admin SDK) |
| Xác thực | Firebase Authentication |
| Lưu tệp | Cloudflare R2 (S3 API, presigned URL) |
| AI | Google Gemini qua `@google/genai` (chạy server-side) |
| Thông báo | Web Push (FCM, VAPID), Zalo OA |
| Hosting | Firebase Hosting + Web Frameworks (SSR, API Routes) |

### 2.2. Cấu trúc thư mục

```
app/                 Next.js App Router: layout, page (SPA theo tab), manifest, api/*
components/          Layout (Sidebar, TopHeader, MainLayout), UI chung, AI UI, Providers
core/
  ai/                Client AI, server AI (geminiServer), Agent 2.0 (server/*)
  firebase/          auth, db (client), admin (server), tracking (hoạt động, xem gần đây)
  cloudflare/        R2 client/service
  notifications/     Web push, Zalo
  utils/             formatter, nén ảnh
features/<module>/   Mỗi phân hệ: Feature.tsx, components/, services/, stores/, types.ts
stores/              Store toàn cục: theme, header
```

### 2.3. Mô hình điều hướng

`app/page.tsx` là một SPA client duy nhất:

1. Chưa đăng nhập → `LoginForm`.
2. Có tham số chia sẻ chuyến đi → `SharedTripView` (đọc công khai qua `getPublicSharedTrip`).
3. Đã đăng nhập → `MainLayout` + nội dung theo `currentTab` (danh sách hợp lệ ở `VALID_TABS`). Mỗi lần đổi tab gọi `trackManualView` để ghi "xem gần đây".
4. `AIFloatingButton` hiển thị ở mọi tab để mở nhanh trợ lý AI.

### 2.4. Cây Provider

```
QueryClientProvider (staleTime 5', gcTime 30', không refetch khi focus, retry 1)
└─ AuthProvider
   └─ ActivityTrackerProvider
      ├─ GlobalTeachingReminderScheduler   (nhắc tiết dạy)
      ├─ GlobalHealthReminderScheduler     (nhắc ăn/uống/tập)
      └─ children
```

### 2.5. Quy ước luồng dữ liệu

```
Component → Zustand store / hook → features/<m>/services → Firestore client SDK
                                                         ↘ /api/* (khi cần secret: AI, R2, Zalo)
```

Mọi document nghiệp vụ mang trường `userId` (uid Firebase). Riêng chi tiêu cho phép `userId` là email (dữ liệu từ bản Desktop cũ).

---

## 3. Nền tảng dùng chung (core)

### 3.1. Xác thực — `core/firebase/auth`

- `AuthContext` / `useAuth()`: trạng thái `user`, `isAuthenticated`, `isLoading`, `logout`.
- `authService`: đăng nhập, đăng ký, đăng xuất; `authErrors` dịch mã lỗi sang tiếng Việt.
- Client gửi request lên server có xác thực bằng `auth.currentUser.getIdToken()` (tự làm mới token sắp hết hạn).

### 3.2. Truy cập dữ liệu — `core/firebase/db`

- `constants.ts`: **nguồn duy nhất** cho tên collection (`COLLECTIONS`). Collection mới bắt buộc khai báo ở đây (xem AGENTS.md).
- `firestoreService`, `useFirestoreCollection`, `useFirestoreDoc`, `useFirestoreMutation`: CRUD và hook realtime dùng chung.
- `utils.ts`: làm sạch `undefined` trước khi ghi.
- Database ID lấy từ `NEXT_PUBLIC_FIREBASE_DATABASE_ID`, mặc định `(default)`.

### 3.3. Admin SDK — `core/firebase/admin`

Khởi tạo `adminApp`, `adminDb`, `adminMessaging` từ `FIREBASE_SERVICE_ACCOUNT_KEY` hoặc bộ `FIREBASE_PROJECT_ID/CLIENT_EMAIL/PRIVATE_KEY`. **Admin SDK bỏ qua Security Rules**, nên mọi truy vấn server phải tự lọc theo uid đã xác thực.

### 3.4. Theo dõi hoạt động — `core/firebase/tracking`

- `recentViewService`: subcollection `users/{uid}/recentViews` → dropdown "Xem gần đây" ở header.
- `activityLogService`: subcollection `users/{uid}/activityLogs`.
- `routeRules.ts`: quy tắc ánh xạ tab/route → nhãn hiển thị.

### 3.5. Lưu trữ tệp — `core/cloudflare` + `/api/media/*`

- Upload qua presigned URL (`/api/media/upload-url`) hoặc proxy (`/api/media/upload`), xem qua `/api/media/view`.
- Ảnh được nén phía client (`core/utils/imageCompressor`) trước khi tải lên.
- Chỉ lưu URL công khai + metadata vào Firestore/LocalStorage, không lưu base64 lớn (quy tắc AGENTS.md §2).

### 3.6. Thông báo — `core/notifications`

| Kênh | Thành phần | Ghi chú |
|---|---|---|
| Web Push | `pushNotificationService`, `usePushNotifications` | Token lưu ở `push_subscriptions`; cần `NEXT_PUBLIC_FIREBASE_VAPID_KEY` |
| Zalo OA | `zaloService`, `/api/zalo/send`, `/api/zalo/webhook` | Liên kết SĐT ↔ Zalo user qua `zalo_user_mappings` (webhook nhận tin nhắn chứa SĐT) |
| Cron | `/api/cron/reminders` | Quét TKB, tính giờ tiết theo `DEFAULT_PERIOD_TIMES`, gửi push qua FCM; bảo vệ bằng `CRON_SECRET` |
| In-app | `GlobalTeachingReminderScheduler`, `GlobalHealthReminderScheduler` | Hẹn giờ phía client khi tab đang mở; cấu hình ở `reminder_settings` |

---

## 4. Các phân hệ chức năng

### 4.1. Dashboard — `features/dashboard`

Trang tổng hợp, chỉ đọc dữ liệu từ các store khác.

| Thành phần | Chức năng |
|---|---|
| `HeroGreeting` | Lời chào theo thời điểm trong ngày |
| `ExecutiveKpiCards` | KPI: thu nhập, chi tiêu, số tiết dạy, chuyến đi (`ExecutiveStats`) |
| `TodayUnifiedTimeline` | Dòng thời gian hôm nay gộp tiết dạy, lịch hẹn, buổi học (`UnifiedTimelineEvent`) |
| `DashboardChartsSection` | `CashflowBarChart`, `SpendingDonutChart`, `TeachingLoadBarChart` |
| `LifeBalanceWidget` | Cân bằng công việc / sức khỏe / tài chính |
| `UpcomingTripBanner`, `DashboardTripsShowcase` | Chuyến đi sắp tới |
| `QuickLaunchpad` | Lối tắt mở các phân hệ |

### 4.2. Lớp học thêm — `features/class`

**Mục đích:** quản lý lớp dạy thêm, học sinh, lịch cố định, điểm danh và học phí theo buổi.

| Thực thể | Collection | Trường chính |
|---|---|---|
| `ClassEntity` | `classes` | `className`, `centerName`, `baseFeePerSession`, `ratePerStudent` |
| `ClassStudentEntity` | `class_students` | `classId`, `fullName`, `phoneNumber`, `parentName`, trạng thái `ACTIVE`/`DROPPED` |
| `SchedulePatternEntity` | `schedule_patterns` | `classId`, `dayOfWeek`, `session`, `period` |
| `ClassSessionEntity` | `class_sessions` | `classId`, `date`, `status` (`COMPLETED`/`CANCELLED`/`SCHEDULED`/`HOLIDAY`), `studentAttendance` |

**Màn hình:** `ClassListPage` → `ClassDetailPage` (học sinh, buổi học, thống kê); modal `ImportStudentModal` (nhập danh sách), `SchedulePatternModal` (lịch mẫu), `SessionEditModal` (điểm danh).

**Nghiệp vụ:**
- Buổi học sinh ra từ lịch mẫu theo tháng.
- Thù lao buổi = `baseFeePerSession` + `ratePerStudent` × sĩ số đang theo học tại ngày đó (theo `joinedDate`/`droppedDate`, không theo điểm danh).
- `ClassMonthlyMetrics`, `TimeSliceBreakdown` cung cấp số liệu cho phân hệ Thu nhập và Dashboard.
- Xóa lớp xóa dây chuyền học sinh, lịch mẫu và buổi học.

### 4.3. Thời khóa biểu trường — `features/teaching-schedule`

**Mục đích:** nhập TKB toàn trường và xem lịch dạy theo giáo viên hoặc theo lớp.

- **Dữ liệu:** một document `school_timetables` gồm `teachers[]`, `classes[]`, `subjects[]` và `entries[]` (`TimetableEntry`: `dayOfWeek` Hai–Bảy, `session` Sáng/Chiều, `period`, `className`, `subject`, `teacher`, `room`, `note`).
- **Giờ tiết:** `PeriodTimeConfig` (mặc định 5 tiết/buổi, sáng từ 07:15, chiều từ 13:30; nguồn duy nhất `DEFAULT_PERIOD_TIMES`).
- **Chế độ xem** (`TeachingScheduleViewMode`): `teacher`, `class`, `matrix` (desktop), `details`.
- **Nhập liệu:** `ImportModal` đọc tệp Excel (thư viện `xlsx`) hoặc ảnh TKB qua AI (OCR bằng `promptTemplates`).
- **Sửa:** `EditPeriodModal`; các thao tác thêm/sửa/xóa/đổi chỗ/di chuyển tiết trong `useTeachingScheduleStore`.
- **Giáo viên của tôi:** `setMyTeacher` (lưu cục bộ) quyết định lịch cá nhân, nhắc nhở và ngữ cảnh AI.
- **Theo dõi trực tiếp:** `LiveScheduleTrackerBanner` hiển thị tiết đang/sắp dạy.
- **In:** `PrintTimetableModal` xuất ảnh (`html-to-image`).
- **Nhắc nhở:** `TeachingReminderModal` cấu hình `TeachingReminderSettings` (phút báo trước, kênh push/Zalo).

### 4.4. Lịch tự do & khách hàng — `features/schedule`

- **Dữ liệu:** `appointments` (`title`, `customerId/customerName`, `date`, `price`, `durationMinutes`, `location`, `priority`), `customers` (`name`, `phone`, `email`, `group`: Mới/Thường xuyên/Tiềm năng/Cá nhân/Doanh nghiệp/VIP).
- **Màn hình** (`ScheduleTabType`): `CalendarPage` (xem tháng/tuần/ngày/agenda), `AppointmentPage`, `CustomerListPage` + các modal tương ứng.

### 4.5. Thu nhập — `features/income`

- **Dữ liệu:** `transactions` (`INCOME_TRANSACTIONS`, dùng chung với bản Desktop), trạng thái `Đã trả` / `Chờ` / `Đã hoàn thành`.
- **Hợp nhất thu nhập:** `IncomeConsolidationResult` cộng 3 nguồn: giao dịch nhập tay, thù lao lớp học thêm (`ClassIncomeSummary`) và lịch hẹn tự do.
- **Bộ lọc thời gian** (`TimeFilterMode`): tháng, năm, khoảng tùy chọn.
- **Màn hình:** `IncomePage`, `AddIncomeModal`.

### 4.6. Chi tiêu đời sống — `features/spending`

- **Dữ liệu:**
  - `expenses` (`ExpenseItem`): `amount`, `type` (`expense`/`income`), `category`, `description`, `date`, `time`, `paymentMethod` (`cash`/`transfer`/`card`/`e_wallet`).
  - `expense_budgets`: ID `${userId}_${YYYY-MM}`, `totalBudget`.
  - `expense_categories`: danh mục tùy chỉnh (`label`, `type`, `iconName`, `color`), bổ sung danh mục mặc định trong `types.ts`.
- **Màn hình:** `SpendingOverviewCards` (tổng thu, tổng chi, số dư, % ngân sách), `CategoryBreakdown`, `ExpenseList`, modal `ExpenseModal`, `BudgetModal`, `CreateCategoryModal`.
- **State:** `useSpendingStore` (`initSpendingStore`, `createExpense`, `updateExpense`, `deleteExpense`, `setMonthlyBudget`, `addCustomCategory`), lọc theo `FinanceViewMode`.
- **Nhập số tiền:** `components/ui/CurrencyInput`.

### 4.7. Sức khỏe — `features/health`

Gồm 3 nhánh trong `HealthFeature`:

**a) Chỉ số & hồ sơ khám (`BiometricsView`)**
- `health_metrics` (`HealthMetricValue`: `metricCode`, `value`, `unit`, `measuredAt`, `category`, `status` normal/low/high/abnormal/warning).
- `health_records` (hồ sơ bệnh viện kèm danh sách chỉ số), `health_checkups` (đợt khám tổng quát, kết luận theo chuyên khoa).
- `MetricDefinition` trong `constants/` định nghĩa ngưỡng chuẩn để tự xếp `status`.
- Nhập: `ManualMetricModal`, `CreateCheckupModal`/`EditCheckupModal`, `AiMedicalImportModal` (tải ảnh/PDF kết quả xét nghiệm → `/api/health/parse-document` → Gemini trích chỉ số).

**b) Dinh dưỡng (`NutritionView`)**
- `nutrition_profiles` (chiều cao, cân nặng, BMR, TDEE, dị ứng, `NutritionGoal`, `DietaryPreference`).
- `meal_plans` (`MealPlan` → `DailyMealPlan` → `MealItem`), sinh bằng AI qua `/api/health/generate-meal-plan`.
- `daily_nutrition_logs` (nước uống `DailyWaterLog`, ăn uống trong ngày).
- `GroceryListModal` tổng hợp danh sách đi chợ từ thực đơn.

**c) Tập luyện (`WorkoutView`)**
- `workout_profiles` (`WorkoutGoal`, `FitnessLevel`, `EquipmentType`), `workout_plans` (`DailyWorkoutPlan` → `ExerciseItem` warmup/main/cooldown, sinh qua `/api/health/generate-workout-plan`), `daily_workout_logs`.
- `LiveWorkoutSessionModal`: bấm giờ, chuyển bài, ghi hoàn thành buổi tập.

**Nhắc nhở:** `HealthReminderModal` + `healthReminderService` + `GlobalHealthReminderScheduler` (uống nước, bữa ăn, lịch tập).

### 4.8. Du lịch — `features/travel`

| Phân hệ con | Store | Collection | Nội dung |
|---|---|---|---|
| Chuyến đi | `useTravelStore` | `travel_trips` | `Trip`: điểm đến, ngày, `budget`/`spent`, `status` (planning/ongoing/completed), `itinerary` theo ngày (`DayItinerary` → `TripActivity`), `checklist`, `media`, `shareConfig`, `members` |
| Nhật ký | `useJournalStore` | `travel_journals` | `JournalEntry`: tâm trạng, thời tiết, ảnh (R2) |
| Ngân sách | `useBudgetStore` | `travel_expenses` | `TravelExpense`, chia tiền nhóm `SplitSettlement` |
| Checklist | `useChecklistStore` | `travel_checklists` | `ChecklistItem` theo `ChecklistCategory` |
| Giấy tờ | — | `travel_documents` | vé máy bay, khách sạn, hộ chiếu (`TravelDocType`) |

**Chia sẻ:** `ShareTripModal` bật `shareConfig.isPublicLinkEnabled`; người có link xem qua `SharedTripView` mà không cần đăng nhập (rule `travel_trips` cho phép đọc khi cờ này bật). `PhotoGalleryView` + `MediaLightboxModal` hiển thị album.

### 4.9. Hướng dẫn, Cài đặt, Giao diện

- `features/guide/UserGuidePage`: hướng dẫn sử dụng tĩnh.
- Cài đặt (trong `app/page.tsx`): giao diện sáng/tối/hệ thống (`useThemeStore`), đăng xuất, khóa Gemini riêng và model AI (lưu localStorage).
- `useHeaderStore`: tiêu đề/hành động động của `TopHeader`.

---

## 5. Trợ lý AI và AI Agent 2.0

### 5.1. Thành phần

| Thành phần | Vai trò |
|---|---|
| `components/ai/AIAssistantPage` | Màn hình chat: danh sách phiên, tin nhắn, đính kèm, chọn phạm vi ngữ cảnh |
| `components/ai/GeminiAssistantModal` | Modal AI nhanh cho TKB/giáo án; vẫn dùng `/api/ai/gemini` |
| `components/ai/AIFloatingButton` | Nút nổi mở AI |
| `components/ai/MarkdownRenderer` | Render markdown (bảng, code, quote) |
| `core/ai/geminiClient` | Client gọi `/api/ai/gemini` và `/api/ai/agent` (`gemini.agent()`) |
| `core/ai/geminiServer` | Gọi Gemini phía server, tự chuyển model dự phòng khi gặp 429/503 |
| `core/ai/promptTemplates` | Prompt chuyên biệt: OCR TKB, giáo án GDPT 2018, dặn dò, thu nhập |
| `core/ai/aiChatStorageService` | Lưu hội thoại 2 tầng: LocalStorage (`so_tay_beo_gemini_chat_sessions_v1`) + Firestore `ai_chat_sessions` (realtime, đồng bộ đa thiết bị); đính kèm lên R2 |
| `core/ai/globalContextAggregator` | (Kiến trúc cũ) định tuyến ngữ cảnh + gom dữ liệu phía client |
| `core/ai/agentActionDispatcher` | Trích khối `agent_action` và thực thi 38 action |
| `core/ai/hooks/useGeminiAI` | Hook chat cũ |
| `core/ai/hooks/useAIAgent` | Hook mới (TanStack `useMutation`) gọi Agent 2.0 |

### 5.2. Luồng xử lý Agent 2.0 (`POST /api/ai/agent`)

```
Client (useAIAgent)
  │ getIdToken() → Authorization: Bearer <idToken>
  ▼
route.ts ── verifyAuthToken (Admin SDK) ── 401 nếu sai
  │ createServerRequestContext: uid, sessionId, requestId, timezone, locale
  ▼
AgentOrchestrator.processRequest
  1. referenceResolver   Phân giải tham chiếu nhiều lượt ("hôm đó", "lớp kia")
  2. retrievalPlanner    Xác định intent + module cần dữ liệu
  3. executePlan         Gọi song song các provider → repository (Admin SDK, lọc uid)
     + memoryManager     Bộ nhớ dài hạn đã xác nhận (ai_memories), nếu cần
  4. contextBudgetManager  Nén facts thành prompt có nguồn gốc (fact provenance)
  5. Dựng system instruction (thời điểm, người dùng, facts, quy tắc)
  6. Lấy tối đa 6 tin nhắn gần nhất + câu hỏi đã phân giải
  7. chatServer (Gemini, temperature 0.2)
  8. extractAgentActions → legacyActionAdapter → toolPolicyEngine → toolExecutionEngine
       completed | awaiting_confirmation | failed  → nối thông báo vào câu trả lời
  9. answerVerifier      Đối chiếu số liệu trong câu trả lời với facts (hiện chỉ cảnh báo log)
  ▼
{ success, data, actionsExecuted, trace{requestId,intent,modules,latencyMs,factCount} }
```

Giới hạn mỗi request (`AgentRequestScope`): hạn 55 giây, tối đa 5 lời gọi tool, 3 vòng lặp. Route đặt `maxDuration = 60`.

### 5.3. Lớp server — `core/ai/server`

| Thư mục | Nội dung |
|---|---|
| `authGuard.ts` | Xác thực ID token; không bao giờ nhận uid từ body |
| `repositories/` | `BaseAdminRepository` ép điều kiện `userId == uid`; `accessPolicy` kiểm tra ID dạng `${uid}_…`; repository cho classes, expenses, health, schedule, timetable, travel |
| `retrieval/providers/` | Chuyển dữ liệu repository thành `ContextFact` cho 6 phân hệ: class, schedule, health, spending, travel, teaching |
| `protocol/` | `toolRegistry` (định nghĩa tool: read/calculate/write/destructive, có cờ cần xác nhận), `toolPolicyEngine`, `toolExecutionEngine`, `legacyActionAdapter` (ánh xạ action cũ → tool) |
| `verifier/` | `deterministicMath` (tính tổng/trung bình chính xác), `answerVerifier` |
| `memory/` | `memoryRepository`, `memoryManager` (trạng thái `pending`/`confirmed`/`rejected`/`expired`) |

### 5.4. Danh mục action

38 action trên 9 nhóm (Travel 5, Class 5, Schedule 4, Teaching 7, Spending 6, Health 8, Family 1, Education 1, Generic 1). Chi tiết tham số và mức rủi ro ở `ACTION_INVENTORY.md`.

**Quy tắc:** mọi action `DELETE_*`, `SWAP_TIMETABLE_ENTRIES`, `MOVE_TIMETABLE_ENTRY` là destructive và **bắt buộc xác nhận hai bước** (tìm đúng đối tượng → người dùng xác nhận → mới thực thi), vì hiện việc tìm đối tượng dựa trên so khớp tên gần đúng.

### 5.5. Trạng thái thực thi action trên server

`toolRegistry` hiện chỉ đăng ký **6 tool**: `create_expense`, `create_income`, `delete_expense`, `record_health_metric`, `create_trip`, `create_appointment`.

*(Đã sửa 15/12/2026 — mô tả dưới đây là lỗi cũ.)* Với 32 action còn lại, `legacyActionAdapter` từng trả về `status: 'completed'` kèm thông báo "Đã xử lý hành động…" **mà không ghi gì vào database**. Server đã cắt khối `agent_action` khỏi câu trả lời, nên `useAIAgent` phía client (vẫn còn đoạn `extractAgentActions` → `executeAgentAction`) cũng không tìm thấy lệnh để chạy bù. Kết quả: người dùng thấy "✅ Hệ thống xác nhận" nhưng dữ liệu không đổi. Xem §10 mục 1.

Ngoài ra `toolExecutionEngine` lưu trạng thái chống chạy lặp và các thao tác `awaiting_confirmation` trong một `Map` bộ nhớ, nên mất khi server khởi động lại hoặc chạy nhiều instance; hiện chưa có endpoint để người dùng xác nhận thao tác đang chờ.

### 5.6. Đồng bộ UI sau action

Khi action chạy phía server, store Zustand phía client không tự cập nhật. `useAIAgent` gọi lại `useTravelStore.fetchTrips` và `useSpendingStore.initStore` khi phát hiện action phía client; với luồng server hiện tại điều kiện này không xảy ra. Cần làm mới dựa trên `actionsExecuted` trả về, và thêm listener realtime hoặc invalidate cho các phân hệ khác.

---

## 6. API Routes

| Route | Method | Chức năng | Xác thực hiện tại |
|---|---|---|---|
| `/api/ai/agent` | POST | AI Agent 2.0 | ✅ Firebase ID token |
| `/api/ai/gemini` | POST | `generate-text`, `generate-json`, `chat`, `analyze-image`; nhận khóa riêng qua `x-gemini-api-key` | ✅ Firebase ID token (`requireUser`) |
| `/api/health/parse-document` | POST | Trích chỉ số từ ảnh/PDF xét nghiệm | ✅ Firebase ID token (`requireUser`) |
| `/api/health/generate-meal-plan` | POST | Sinh thực đơn | ✅ Firebase ID token (`requireUser`) |
| `/api/health/generate-workout-plan` | POST | Sinh lịch tập | ✅ Firebase ID token (`requireUser`) |
| `/api/health/sample-documents` | — | Tài liệu mẫu để thử | ✅ Firebase ID token (`requireUser`) |
| `/api/health/seed-sample-records` | — | Tạo dữ liệu mẫu | ✅ Firebase ID token (`requireUser`) |
| `/api/media/upload-url` | POST | Cấp presigned URL R2 | ✅ Firebase ID token (`requireUser`) |
| `/api/media/upload` | POST | Upload qua server (tối đa 60s) | ✅ Firebase ID token (`requireUser`) |
| `/api/media/view` | GET | Xem tệp R2 | 🌐 Công khai có chủ đích (dùng trong `<img src>` và trang chia sẻ chuyến đi) |
| `/api/zalo/send` | POST | Gửi tin Zalo OA | ✅ ID token hoặc `CRON_SECRET` (`requireUserOrCron`) |
| `/api/zalo/webhook` | POST | Nhận sự kiện Zalo, liên kết SĐT | 🌐 Công khai có chủ đích (Zalo gọi vào); nên thêm kiểm tra chữ ký |
| `/api/cron/reminders` | GET/POST | Gửi nhắc tiết dạy | ⚠️ `CRON_SECRET` (bỏ qua nếu chưa cấu hình) |

---

## 7. Mô hình dữ liệu Firestore

Tất cả là collection cấp cao nhất, chủ sở hữu xác định bằng trường `userId`, trừ các trường hợp ghi chú.

| Collection | Phân hệ | Chủ sở hữu | Ghi chú |
|---|---|---|---|
| `users` (+ `recentViews`, `activityLogs`) | Core | ID = uid | |
| `user_notes`, `notebooks`, `tags`, `settings` | Core | `userId` | Khai báo trong constants, chưa có UI rõ ràng |
| `classes`, `class_students`, `schedule_patterns`, `class_sessions` | Lớp học | `userId` | |
| `transactions` | Thu nhập | `userId` | Dùng chung bản Desktop |
| `appointments`, `customers` | Lịch tự do | `userId` | |
| `school_timetables` | TKB | `userId` | Một doc chứa toàn bộ entries |
| `reminder_settings`, `push_subscriptions` | Thông báo | `userId` hoặc ID `${uid}_…` | |
| `zalo_user_mappings` | Thông báo | ID = SĐT | Chỉ server (Admin SDK) |
| `travel_trips`, `travel_journals`, `travel_expenses`, `travel_checklists`, `travel_documents` | Du lịch | `userId` | Trip đọc công khai khi bật link chia sẻ |
| `expenses`, `expense_categories` | Chi tiêu | `userId` = uid **hoặc email** | |
| `expense_budgets` | Chi tiêu | ID `${uid|email}_${YYYY-MM}` | |
| `health_metrics`, `health_records`, `health_checkups` | Sức khỏe | `userId` | ⚠️ xem §8 |
| `nutrition_profiles`, `meal_plans`, `daily_nutrition_logs` | Dinh dưỡng | `userId` | ⚠️ xem §8 |
| `workout_profiles`, `workout_plans`, `daily_workout_logs` | Tập luyện | `userId` | ⚠️ xem §8 |
| `family_events`, `education_goals` | Gia đình / Học tập | `userId` | Chưa có trong `constants.ts`; rule chỉ cần đăng nhập |
| `ai_chat_sessions` | AI | `userId` | ID = `sessionId` |
| `ai_memories` | AI | `userId` | Mới (Agent 2.0) |

Chỉ mục composite khai báo trong `firestore.indexes.json` (đã bổ sung chỉ mục cho repository của Agent 2.0; **chưa deploy**).

---

## 8. Bảo mật

### 8.1. Nguyên tắc

1. Server không bao giờ tin uid gửi từ client; chỉ dùng uid từ ID token đã xác thực.
2. Mọi truy vấn Admin SDK phải đi qua `BaseAdminRepository` (ép `userId == uid`).
3. Rules: tạo mới phải gắn `userId` của mình; cập nhật không được đổi chủ sở hữu; mặc định từ chối mọi đường dẫn không khai báo.
4. Không đưa secret ra client (trừ biến `NEXT_PUBLIC_*`). Khóa Admin SDK (`*firebase-adminsdk*.json`) đã nằm trong `.gitignore`.

### 8.2. Trạng thái Security Rules (đã deploy 15/12/2026)

| Nhóm | Trạng thái |
|---|---|
| Lớp học, lịch tự do, thu nhập, TKB | `isDocOwner()` / `isNewDocOwner()` |
| 5 collection du lịch | ✅ Siết 15/12/2026: chỉ chủ sở hữu; trip đọc công khai khi bật link chia sẻ |
| `reminder_settings`, `push_subscriptions`, `expenses`, `expense_budgets`, `expense_categories`, `ai_chat_sessions`, `ai_memories` | Đã siết: dùng hàm `ownsUid`, `ownsUidOrEmail`, `idPrefixUid`, `idPrefixUidOrEmail`; `update` kiểm tra chủ sở hữu ở cả bản cũ và bản mới |
| 9 collection sức khỏe / dinh dưỡng / tập luyện | ✅ Siết 15/12/2026: chủ sở hữu theo `userId` hoặc ID tài liệu (xem `features/07-suc-khoe.md` §7) |
| `family_events`, `education_goals` | 🟠 Chỉ cần đăng nhập, không kiểm tra chủ sở hữu |

---

## 9. Cấu hình và triển khai

### 9.1. Biến môi trường

| Nhóm | Biến |
|---|---|
| Firebase client | `NEXT_PUBLIC_FIREBASE_API_KEY`, `_AUTH_DOMAIN`, `_PROJECT_ID`, `_DATABASE_ID`, `_STORAGE_BUCKET`, `_MESSAGING_SENDER_ID`, `_APP_ID`, `_VAPID_KEY` (còn biến `REACT_APP_*` dự phòng từ bản cũ) |
| Firebase Admin | `FIREBASE_SERVICE_ACCOUNT_KEY` hoặc `FIREBASE_PROJECT_ID` + `FIREBASE_CLIENT_EMAIL` + `FIREBASE_PRIVATE_KEY` |
| Gemini | `GEMINI_API_KEY` (server), `NEXT_PUBLIC_GEMINI_MODEL`; ⚠️ `NEXT_PUBLIC_GEMINI_API_KEY` lộ ra trình duyệt nếu được đặt |
| Cloudflare R2 | `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_R2_ACCESS_KEY_ID`, `CLOUDFLARE_R2_SECRET_ACCESS_KEY`, `CLOUDFLARE_R2_BUCKET_NAME`, `CLOUDFLARE_R2_PUBLIC_DOMAIN` |
| Zalo | `ZALO_APP_ID`, `ZALO_APP_SECRET`, `ZALO_OA_ACCESS_TOKEN`, `ZALO_OA_REFRESH_TOKEN` |
| Khác | `CRON_SECRET`, `NEXT_PUBLIC_APP_URL` |

### 9.2. Lệnh

| Lệnh | Mục đích |
|---|---|
| `npm run dev` | Chạy local |
| `npx tsc --noEmit` | Kiểm tra kiểu (bắt buộc 0 lỗi) |
| `npm run deploy:rules` | Deploy Security Rules |
| `npm run deploy:indexes` | Deploy chỉ mục |
| `npm run deploy:hosting` | Build + deploy web |
| `npm run firebase:emulators` | Emulator local |

Chi tiết xem `DEPLOY.md`. Tiêu chuẩn hoàn thành xem `AGENTS.md` §3 (tsc, kiểm tra console trình duyệt, reload kiểm tra dữ liệu còn).

---

## 10. Vấn đề tồn đọng và khuyến nghị

Sắp theo mức ưu tiên.

| # | Mức | Vấn đề | Khuyến nghị |
|---|---|---|---|
| 0 | ✅ Đã sửa | Báo thành công giả của Agent 2.0 (15/12/2026): action chưa có tool được chuyển về client qua `clientActions` | `features/09-tro-ly-ai.md` §7 |
| 0b | ✅ Đã sửa | Rule du lịch (15/12/2026). Còn token chia sẻ chỉ kiểm tra phía client | `features/08-du-lich.md` §5 |
| 1 | ✅ Đã sửa | Rule sức khỏe (15/12/2026) | `features/07-suc-khoe.md` §7 |
| 2 | ✅ Đã sửa | API route không xác thực (15/12/2026): 10 route riêng tư dùng `requireUser`/`requireUserOrCron`; `media/view` và `zalo/webhook` giữ công khai có chủ đích | `core/firebase/admin/apiAuth.ts` |
| 3 | 🟠 Cao | `seed-sample-records` / `sample-documents` mở trên môi trường production | Chỉ bật khi `NODE_ENV !== 'production'` hoặc yêu cầu xác thực |
| 4 | 🟠 Cao | `family_events`, `education_goals` chỉ cần đăng nhập; chưa có trong `constants.ts` | Thêm hằng số, đổi rule sang kiểm tra chủ sở hữu |
| 5 | 🟠 Cao | Cron bỏ qua xác thực khi chưa đặt `CRON_SECRET` | Từ chối mọi request nếu thiếu secret |
| 6 | 🟡 Trung bình | `firestore.indexes.json` mới chưa deploy | `npm run deploy:indexes` trước khi bật Agent 2.0 |
| 7 | 🟡 Trung bình | `answerVerifier` chỉ ghi log, không chặn câu trả lời sai số liệu | Khi xác minh thất bại: thêm cảnh báo cho người dùng hoặc sinh lại |
| 8 | 🟡 Trung bình | Action AI tìm đối tượng theo tên gần đúng | Bắt buộc xác nhận hai bước cho mọi action destructive (đã có cờ `requiresConfirmation`, cần UI xác nhận) |
| 9 | 🟡 Trung bình | UI không tự cập nhật sau action phía server ngoài Travel/Spending | Thêm listener realtime hoặc invalidate query cho Class, Schedule, Teaching, Health |
| 10 | 🟡 Trung bình | `ai_tool_executions` chưa có; trạng thái chống chạy lặp/chờ xác nhận nằm trong bộ nhớ (§5.5) | Tạo collection theo quy trình AGENTS.md §1, thêm endpoint xác nhận thao tác |
| 11 | 🟢 Thấp | `globalContextAggregator.ts` (~1000 dòng) và `agentActionDispatcher.ts` (~1800 dòng) quá lớn, song song với lớp server mới | Sau khi Agent 2.0 ổn định, chuyển hết sang `core/ai/server` và xóa đường cũ (giữ `/api/ai/gemini` cho `GeminiAssistantModal`) |
| 12 | 🟢 Thấp | System prompt chứa UID người dùng | Bỏ UID khỏi prompt, không cần cho mô hình |
| 13 | 🟢 Thấp | `README.md` là mẫu create-next-app; comment tiêu đề AI lặp trong `constants.ts`; biến `REACT_APP_*` thừa | Dọn dẹp |
