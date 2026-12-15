# 01 — Trang chủ (Dashboard)

**Thư mục:** `features/dashboard/` · **Tab:** `dashboard` (mặc định sau đăng nhập) · **Phụ thuộc:** Lớp học, TKB, Lịch tự do, Thu nhập, Chi tiêu, Du lịch

## 1. Mục đích

Trang tổng quan một màn hình: hôm nay có gì, tháng này kiếm và tiêu bao nhiêu, chuyến đi sắp tới, lối tắt sang các phân hệ. Dashboard **chỉ đọc**, không có dữ liệu riêng.

## 2. Nguồn dữ liệu

`DashboardFeature` lấy dữ liệu trực tiếp từ hook/store của các phân hệ:

| Nguồn | Dữ liệu |
|---|---|
| `useClassManager` | Lớp, học sinh, buổi học |
| `useTeachingScheduleStore` | TKB, `myTeacher`, `selectedTeacher` |
| `useScheduleManager` | Lịch hẹn |
| `useIncomeManager` | Kết quả hợp nhất thu nhập |
| `useSpendingStore` | Thu/chi tháng |
| `useTravelStore` | Chuyến đi |

## 3. Thành phần

| Thành phần | Nội dung |
|---|---|
| `HeroGreeting` | Lời chào theo buổi trong ngày, tên người dùng |
| `ExecutiveKpiCards` | `ExecutiveStats`: số sự kiện hôm nay, số lớp, số học sinh, thù lao ước tính, chi và thu tháng |
| `TodayUnifiedTimeline` | Dòng thời gian hôm nay gộp 3 loại sự kiện |
| `DashboardChartsSection` | `CashflowBarChart` (dòng tiền), `SpendingDonutChart` (cơ cấu chi), `TeachingLoadBarChart` (số tiết theo ngày) |
| `LifeBalanceWidget` | Cân bằng công việc – tài chính – sức khỏe |
| `UpcomingTripBanner`, `DashboardTripsShowcase` | Chuyến đi sắp tới / gần đây |
| `QuickLaunchpad` | Nút mở nhanh các phân hệ |

## 4. Dòng thời gian hôm nay — `UnifiedTimelineEvent`

```ts
{ id, title, subtitle?, timeStart: 'HH:mm', timeEnd?, rawDate,
  type: 'school' | 'class' | 'appointment',
  status: 'upcoming' | 'ongoing' | 'completed', location? }
```

| `type` | Nguồn |
|---|---|
| `school` | Tiết dạy hôm nay của "giáo viên của tôi" trong TKB (giờ theo bảng tiết) |
| `class` | Buổi học thêm có `sessionDate` = hôm nay |
| `appointment` | Lịch hẹn tự do hôm nay |

`status` so giờ bắt đầu/kết thúc với giờ hiện tại. Sắp xếp theo `timeStart`.

## 5. Phân quyền

Không truy cập Firestore trực tiếp; kế thừa quyền của các phân hệ nguồn.

## 6. Vấn đề tồn đọng

1. Mở Dashboard kích hoạt subscription của 6 phân hệ cùng lúc: tốn lượt đọc Firestore và làm chậm lần tải đầu. Có thể dùng truy vấn tóm tắt riêng hoặc cache TanStack Query.
2. "Thù lao ước tính" và số liệu tháng phụ thuộc tháng đang chọn ở từng store (ví dụ `selectedMonth` của Chi tiêu), có thể không phải tháng hiện tại nếu người dùng vừa xem tháng khác.
