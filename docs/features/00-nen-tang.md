# 00 — Nền tảng dùng chung

Các phần mọi phân hệ dùng chung: khung ứng dụng, đăng nhập, truy cập dữ liệu, theo dõi hoạt động, lưu tệp, thông báo, cài đặt, và hai phân hệ đang để trống (Gia đình, Giáo dục).

---

## 1. Khung ứng dụng

### 1.1. Công nghệ

Next.js 16.3 (App Router) · React 19.2 · TypeScript · Tailwind CSS 4 · Zustand 5 · TanStack Query 5 · Firebase (Auth, Firestore, Cloud Messaging) · Cloudflare R2 · Google Gemini (`@google/genai`) · Firebase Hosting (Web Frameworks).

### 1.2. Điều hướng (SPA theo tab)

`app/page.tsx` là trang duy nhất:

1. Chưa đăng nhập → `LoginForm`.
2. URL có `?share=<tripId>&token=…` → `SharedTripView` (không cần đăng nhập).
3. Đã đăng nhập → `MainLayout` (Sidebar + TopHeader) + nội dung theo `currentTab`.

Tab hiện tại đồng bộ vào tham số `?tab=`; `?teacher=` chọn sẵn giáo viên cho TKB.

**Menu (`components/layout/Sidebar.tsx`)**

| Nhóm | Mục |
|---|---|
| Tổng quan | Trang chủ |
| Công việc | Lớp học · Lịch dạy học · Lịch tự do · Thù lao |
| Đời sống | Thu – Chi · Sức khỏe & Thể chất · Chuyến đi · Gia đình · Giáo dục |
| Hệ thống | Trợ lý AI · Hướng dẫn sử dụng · Cài đặt hồ sơ |

Các tab con du lịch (`travel_journal`, `travel_budget`, `travel_checklist`) mở từ trong phân hệ Du lịch.

### 1.3. Provider

```
QueryClientProvider  (staleTime 5', gcTime 30', không refetch khi focus, retry 1)
└─ AuthProvider
   └─ ActivityTrackerProvider
      ├─ GlobalTeachingReminderScheduler
      ├─ GlobalHealthReminderScheduler
      └─ nội dung
```

### 1.4. Quy ước mã nguồn

```
features/<phân-hệ>/
  <Tên>Feature.tsx   điểm vào
  components/        giao diện
  services/          gọi Firestore / API
  stores/ | hooks/   state (Zustand) hoặc hook quản lý
  types.ts           kiểu dữ liệu
  utils/             tính toán thuần, nhập/xuất Excel
```

Luồng: Component → store/hook → service → Firestore (client SDK). Chỉ gọi `/api/*` khi cần secret (AI, R2, Zalo).

---

## 2. Đăng nhập — `core/firebase/auth`

- `AuthContext` / `useAuth()`: `user`, `isAuthenticated`, `isLoading`, `logout`.
- `authService`: đăng nhập, đăng ký, đăng xuất; `authErrors` dịch mã lỗi Firebase sang tiếng Việt.
- Gọi API có xác thực: `await auth.currentUser.getIdToken()` trước mỗi request (SDK tự làm mới token hạn 1 giờ).

---

## 3. Truy cập dữ liệu

### 3.1. Client — `core/firebase/db`

- `constants.ts`: nguồn duy nhất cho tên collection (`COLLECTIONS`).
- `firestoreService` + hook `useFirestoreCollection`, `useFirestoreDoc`, `useFirestoreMutation`.
- `utils.ts`: bỏ trường `undefined` trước khi ghi.
- Database ID: `NEXT_PUBLIC_FIREBASE_DATABASE_ID` (mặc định `(default)`).

**Quy trình khi thêm collection mới** (bắt buộc, AGENTS.md §1): khai báo trong `constants.ts` → viết rule trong `firestore.rules` → `npm run deploy:rules` → kiểm tra console trình duyệt không còn lỗi quyền.

### 3.2. Server — `core/firebase/admin`

`adminApp`, `adminDb`, `adminMessaging` khởi tạo từ `FIREBASE_SERVICE_ACCOUNT_KEY` hoặc `FIREBASE_PROJECT_ID` + `FIREBASE_CLIENT_EMAIL` + `FIREBASE_PRIVATE_KEY`. **Admin SDK bỏ qua Security Rules** — mọi truy vấn phải tự lọc theo uid đã xác thực.

---

## 4. Theo dõi hoạt động — `core/firebase/tracking`

| Thành phần | Chức năng |
|---|---|
| `ActivityTrackerProvider` / `useActivityTracker` | Ghi lượt xem; `trackManualView` khi đổi tab |
| `recentViewService` | `users/{uid}/recentViews` → dropdown "Xem gần đây" (`RecentViewsDropdown`) |
| `activityLogService` | `users/{uid}/activityLogs` |
| `routeRules.ts` | `IGNORED_PATHS` (login, settings, api…) và `TRACKING_RULES` (regex route → loại nội dung, tiêu đề) |

---

## 5. Lưu tệp — Cloudflare R2

| Thành phần | Chức năng |
|---|---|
| `core/cloudflare/r2Client`, `R2Service` | S3 client tới R2 |
| `POST /api/media/upload-url` | Cấp presigned URL để trình duyệt tải thẳng lên R2 |
| `POST /api/media/upload` | Tải qua server (tối đa 60s) |
| `GET /api/media/view` | Trả tệp / chuyển hướng URL công khai |
| `core/utils/imageCompressor` | Nén ảnh phía client trước khi tải |

Quy tắc (AGENTS.md §2): chỉ lưu URL + metadata vào Firestore/LocalStorage, không lưu base64 lớn; phải có xử lý khi tải lỗi hoặc offline.

Biến môi trường: `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_R2_ACCESS_KEY_ID`, `CLOUDFLARE_R2_SECRET_ACCESS_KEY`, `CLOUDFLARE_R2_BUCKET_NAME`, `CLOUDFLARE_R2_PUBLIC_DOMAIN`.

---

## 6. Thông báo

| Kênh | Thành phần | Chi tiết |
|---|---|---|
| Web Push | `PushNotificationService`, `usePushNotifications`, `public/sw.js`, `public/firebase-messaging-sw.js` | Xin quyền, đăng ký service worker, lấy FCM token (`NEXT_PUBLIC_FIREBASE_VAPID_KEY`), lưu vào `push_subscriptions` |
| Cron | `GET/POST /api/cron/reminders` | Quét TKB của người bật nhắc, tính giờ tiết, gửi FCM qua `adminMessaging`. Header `Authorization: Bearer ${CRON_SECRET}` |
| Zalo OA | `ZaloService`, `POST /api/zalo/send`, `POST /api/zalo/webhook` | Người dùng nhắn SĐT vào OA → webhook lưu `zalo_user_mappings/{SĐT} = { zaloUserId }`; `send` tra SĐT → gửi tin. Biến: `ZALO_APP_ID`, `ZALO_APP_SECRET`, `ZALO_OA_ACCESS_TOKEN`, `ZALO_OA_REFRESH_TOKEN` |
| Trong ứng dụng | `GlobalTeachingReminderScheduler`, `GlobalHealthReminderScheduler` | Hẹn giờ phía client khi ứng dụng đang mở |

Cấu hình người dùng lưu ở `reminder_settings` (ID `${uid}_…`). Chi tiết nhắc dạy ở tài liệu 03, nhắc sức khỏe ở tài liệu 07.

---

## 7. Cài đặt và giao diện

- Tab `settings` (trong `app/page.tsx`): chủ đề sáng/tối/hệ thống (`useThemeStore`), khóa Gemini riêng và model (localStorage), đăng xuất.
- `useHeaderStore`: tiêu đề và nút hành động động trên `TopHeader`.
- `features/guide/UserGuidePage`: hướng dẫn sử dụng tĩnh.
- PWA: `app/manifest.ts`, icon trong `app/` và `public/`.

---

## 8. Gia đình & Giáo dục (chưa có giao diện)

Tab `family` và `education` hiển thị `BlankModuleView`. Dữ liệu chỉ được tạo qua Trợ lý AI:

| Action | Collection | Trường |
|---|---|---|
| `ADD_FAMILY_EVENT` | `family_events` | `userId`, `title`, `date`, `category`, `notes`, `createdAt` |
| `ADD_EDUCATION_GOAL` | `education_goals` | `userId`, `title`, `targetDate`, `status`, `notes`, `createdAt` |

Hai collection này chưa khai báo trong `constants.ts` (đang viết cứng tên trong `agentActionDispatcher.ts`) và rule chỉ yêu cầu đăng nhập.

---

## 9. Xác thực API route

| Loại | Route | Cơ chế |
|---|---|---|
| Riêng tư | `/api/ai/agent`, `/api/ai/gemini`, `/api/health/*` (5 route), `/api/media/upload`, `/api/media/upload-url` | `requireUser(req)` trong `core/firebase/admin/apiAuth.ts`: bắt buộc `Authorization: Bearer <Firebase ID token>`, trả 401 nếu thiếu/sai |
| Riêng tư + máy chủ | `/api/zalo/send` | `requireUserOrCron(req)`: ID token hoặc `Bearer ${CRON_SECRET}` |
| Máy chủ | `/api/cron/reminders` | `Bearer ${CRON_SECRET}` |
| Công khai có chủ đích | `/api/media/view` | Dùng trong `<img src>` (không gửi được header) và trang chia sẻ chuyến đi cho người chưa đăng nhập |
| Công khai có chủ đích | `/api/zalo/webhook` | Máy chủ Zalo gọi vào |

Phía client: `getAuthHeaders()` (`core/firebase/auth/authHeaders.ts`) lấy ID token của người dùng hiện tại; dùng khi gọi mọi route riêng tư. Các route upload lấy `userId` từ token đã xác thực, bỏ qua `userId` gửi trong form/body.

## 10. Vấn đề tồn đọng

1. ✅ Đã sửa 15/12/2026: các route riêng tư không xác thực (xem §9).
2. 🟠 `/api/zalo/webhook` không kiểm tra chữ ký của Zalo: có thể bị giả mạo để gán SĐT với tài khoản Zalo khác.
3. ✅ (Đã sửa) Cron từ chối (503) khi chưa đặt `CRON_SECRET`; so sánh secret bằng `timingSafeEqual`.
4. 🟠 `family_events`, `education_goals`: thiếu hằng số và rule chủ sở hữu.
5. `README.md` vẫn là mẫu create-next-app; còn biến `REACT_APP_*` thừa từ bản cũ.
