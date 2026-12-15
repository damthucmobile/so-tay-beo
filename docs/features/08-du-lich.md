# 08 — Du lịch (Travel)

**Thư mục:** `features/travel/` · **Tab:** `travel`, `travel_journal`, `travel_budget`, `travel_checklist` · **Phụ thuộc:** Cloudflare R2, Dashboard, Trợ lý AI

## 1. Mục đích

Lập kế hoạch chuyến đi (lịch trình theo ngày, ngân sách), viết nhật ký kèm ảnh, chia tiền nhóm, chuẩn bị hành lý và giấy tờ, chia sẻ chuyến đi cho người thân qua link.

## 2. Phân hệ con

| Phân hệ | Điểm vào | Store | Collection |
|---|---|---|---|
| Chuyến đi | `TravelFeature` | `useTravelStore` | `travel_trips` |
| Nhật ký & album | `journal/JournalFeature` | `useJournalStore` | `travel_journals` |
| Ngân sách nhóm | `budget/BudgetFeature` | `useBudgetStore` | `travel_expenses` |
| Hành lý & giấy tờ | `checklist/ChecklistFeature` (tab `checklist` · `vault`) | `useChecklistStore` | `travel_checklists`, `travel_documents` |
| Xem công khai | `SharedTripView` | — | `travel_trips` (đọc) |

## 3. Mô hình dữ liệu

### 3.1. `travel_trips` — `Trip`

```ts
Trip {
  id, userId, title, destination, startDate, endDate,      // YYYY-MM-DD
  status: 'planning' | 'ongoing' | 'completed',
  coverImage?, budget, spent, notes?, tags?, members?: string[],
  itinerary: DayItinerary[],          // { dayNumber, date, activities: TripActivity[] }
  checklist?: TripChecklistItem[],    // checklist nhanh nằm trong trip
  media?: TripMedia[],                // ảnh album (URL R2)
  shareConfig?: { isPublicLinkEnabled, shareToken, hideBudget?, hideAlbum?, hideChecklist?, allowComments? },
  sharedMembers?: { id, email, name?, role: 'viewer'|'editor', addedAt }[],
  createdAt, updatedAt
}
TripActivity { id, title, time, category: 'transport'|'hotel'|'food'|'sightseeing'|'relax'|'other', location?, cost?, notes?, completed }
```

### 3.2. Các collection khác

| Collection | Kiểu | Trường chính |
|---|---|---|
| `travel_journals` | `JournalEntry` | `tripId`, tiêu đề, nội dung, ngày, `mood` (`excited` · `peaceful` · `happy` · `relax` · `adventure` · `awed`), `weather` (`sunny` · `cloudy` · `rainy` · `cold` · `breezy`), `images: JournalImage[]` |
| `travel_expenses` | `TravelExpense` | `tripId`, số tiền, danh mục, `paidBy`, `splitWith[]`, ngày |
| `travel_checklists` | `ChecklistItem` | `tripId` (hoặc `general`), `text`, `category`, `completed` |
| `travel_documents` | — | `tripId`, loại `TravelDocType` (`flight` · `hotel` · `passport` · `ticket` · `other`), tệp/ghi chú |

## 4. Luồng nghiệp vụ

### 4.1. Chuyến đi và lịch trình (`useTravelStore`)

- `addTrip`, `updateTrip`, `deleteTrip`; `fetchTrips(uid)` tải danh sách.
- Lịch trình: `addActivity(tripId, dayNumber, …)`, `toggleActivityComplete`, `deleteActivity`.
- Checklist nhanh trong trip: `addChecklistItem`, `toggleChecklistItem`, `deleteChecklistItem`.
- Album: `addMedia`, `deleteMedia` (ảnh nén rồi tải lên R2, có tiến độ `onProgress`).
- Mọi thay đổi ghi lại cả document trip qua `saveTripToFirebase`.
- `TripDetailView` là màn hình chi tiết (lịch trình, chi phí, album, chia sẻ); `TripStats` thống kê tổng.

### 4.2. Chia sẻ

1. `updateShareConfig` bật `isPublicLinkEnabled`; lần đầu sinh `shareToken` 8 ký tự ngẫu nhiên.
2. Link có dạng `<origin>?share=<tripId>&token=<shareToken>`; `app/page.tsx` đọc tham số và hiển thị `SharedTripView` không cần đăng nhập.
3. `getPublicSharedTrip(tripId, token)`: trả null nếu link bị tắt hoặc token sai. Các cờ `hideBudget`, `hideAlbum`, `hideChecklist` ẩn phần tương ứng.
4. `inviteMember(tripId, email, role)` / `removeMember` quản lý `sharedMembers` (viewer/editor).

### 4.3. Chia tiền nhóm — `calculateSettlements(tripId)`

1. Mỗi khoản chi: người trả (`paidBy`, mặc định "Tôi") được cộng toàn bộ số tiền; mỗi người trong `splitWith` (mặc định chỉ người trả) bị trừ phần chia đều.
2. Làm tròn số dư; bỏ qua chênh lệch trong khoảng ±100đ.
3. Tách danh sách người nợ và người được nhận, ghép tham lam (greedy) để ra danh sách chuyển khoản `SplitSettlement { from, to, amount }`.

### 4.4. Hành lý — `applyPresetTemplate`

Mẫu có sẵn: `beach`, `mountain`, `international`, `business` (mỗi mẫu 5 món theo danh mục quần áo, giấy tờ, điện tử, thuốc…). Áp dụng sẽ thêm các món vào `travel_checklists` của chuyến đi.

### 4.5. Nhật ký (`useJournalStore`)

`addJournal`, `updateJournal`, `deleteJournal`; lọc theo chuyến đi, tâm trạng, từ khóa. Tab `album` gộp ảnh từ nhật ký và trip (`UnifiedMediaItem`), xem bằng `MediaLightboxModal`.

## 5. Phân quyền

Rule đã siết và deploy ngày 15/12/2026:

| Collection | Đọc | Tạo / Sửa / Xóa |
|---|---|---|
| `travel_trips` | Chủ sở hữu (`userId` = uid), **hoặc bất kỳ ai** khi `shareConfig.isPublicLinkEnabled = true` | Chủ sở hữu; sửa không được đổi `userId` |
| `travel_journals`, `travel_expenses`, `travel_checklists`, `travel_documents` | Chủ sở hữu | Chủ sở hữu; sửa không được đổi `userId` |

Tài liệu không có `userId` (dữ liệu cũ) không còn sửa/xóa được; ứng dụng vốn không tải chúng vì luôn truy vấn theo `userId`.

Còn tồn tại: khi bật link công khai, ai biết `tripId` vẫn đọc được **toàn bộ** document (kể cả phần chọn ẩn) vì `shareToken` chỉ kiểm tra phía client. Muốn bảo vệ bằng token thật sự: chuyển trang xem công khai sang API server (Admin SDK) kiểm tra token và lọc trường ẩn, rồi bỏ nhánh đọc công khai trong rule. Thành viên được mời (`sharedMembers`) hiện chưa có quyền đọc/sửa theo rule.

## 6. Tích hợp AI

| Action | Xác nhận | Server Agent 2.0 |
|---|---|---|
| `CREATE_TRIP` | Không | ✅ `create_trip` |
| `UPDATE_TRIP` | Không | ❌ |
| `DELETE_TRIP` | Bắt buộc | ❌ |
| `ADD_TRIP_ACTIVITY` | Không | ❌ |
| `ADD_TRIP_CHECKLIST` | Không | ❌ |

Ngữ cảnh đọc: `travelProvider` + `travelRepository`. Sau khi AI tạo trip, `useAIAgent` cần gọi `fetchTrips` để giao diện cập nhật (xem tài liệu 09).

## 7. Vấn đề tồn đọng

1. ✅ Đã sửa 15/12/2026: rule đọc quá rộng. Còn lại: token chia sẻ chỉ kiểm tra phía client (§5).
2. `shareToken` tạo bằng `Math.random()` (8 ký tự): không đủ ngẫu nhiên cho mục đích bảo mật; nên dùng `crypto.randomUUID()`.
3. `sharedMembers.role = 'editor'` chưa được rule hỗ trợ (chỉ chủ sở hữu sửa được).
4. Trip lưu lịch trình, checklist, album trong một document: dễ chạm giới hạn 1 MB và ghi đè khi sửa đồng thời.
