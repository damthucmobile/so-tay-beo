# 06 — Chi tiêu đời sống (Spending)

**Thư mục:** `features/spending/` · **Tab:** `spending` · **Phụ thuộc:** Dashboard, Trợ lý AI

## 1. Mục đích

Ghi chép thu – chi sinh hoạt cá nhân/gia đình, đặt hạn mức ngân sách tháng, phân tích theo danh mục.

## 2. Màn hình và thành phần

| Thành phần | Chức năng |
|---|---|
| `SpendingFeature` | Điểm vào, chọn tháng, lọc `FinanceViewMode` (`all` · `expense` · `income`), tìm kiếm, lọc danh mục |
| `SpendingOverviewCards` | Tổng chi, tổng thu, số dư, tỷ lệ tiết kiệm, % ngân sách đã dùng, chi trung bình/ngày |
| `CategoryBreakdown` | Cơ cấu chi và thu theo danh mục |
| `ExpenseList` | Danh sách giao dịch trong tháng |
| `ExpenseModal` | Tạo/sửa giao dịch (nhập tiền bằng `CurrencyInput`) |
| `BudgetModal` | Đặt ngân sách tháng |
| `CreateCategoryModal` | Tạo danh mục tùy chỉnh (nhãn, icon, màu) |
| `CategoryIcon` | Hiển thị icon danh mục |

## 3. Mô hình dữ liệu

| Collection | Kiểu | Trường chính |
|---|---|---|
| `expenses` | `ExpenseItem` | `userId`, `type` (`expense` mặc định \| `income`), `amount`, `category`, `date`, `time`, `description`, `paymentMethod` (`cash` · `transfer` · `card` · `e_wallet`), `notes`, `createdAt`, `updatedAt` |
| `expense_budgets` | `MonthlyBudget` | ID `${userId}_${YYYY-MM}`, `userId`, `month`, `totalBudget` |
| `expense_categories` | `CategoryMeta` | `userId`, `label`, `type`, `iconName`, `color`, `bgColor`, `description` |

Danh mục mặc định (chi và thu) khai báo cứng trong `types.ts`; `getAllCategories(type)` ghép danh mục mặc định + danh mục tùy chỉnh.

`userId` có thể là **uid hoặc email** (dữ liệu cũ từ bản Desktop).

## 4. Luồng tải dữ liệu (offline-first)

`useSpendingStore.initStore(uid)`:
1. Hiển thị ngay từ cache LocalStorage (`getLocalCachedExpenses`, `getLocalCachedBudget(month)`, `getLocalCachedCustomCategories`).
2. Mở 3 subscription realtime: `subscribeToExpenses` (`where userId == uid`), `subscribeToMonthlyBudget(month)`, `subscribeToCustomCategories`.
3. Mỗi lần có dữ liệu mới thì ghi lại cache.
4. Đổi tháng (`setSelectedMonth`) → đăng ký lại ngân sách của tháng đó.

## 5. Chỉ số — `getComputedStats` (theo tháng đang chọn)

| Chỉ số | Công thức |
|---|---|
| `totalExpense` (= `totalSpent`) | Tổng `amount` của giao dịch `type ≠ income` |
| `totalIncome` | Tổng `amount` của giao dịch `type = income` |
| `netBalance` | `totalIncome − totalExpense` |
| `savingsRate` | `max(0, round(netBalance / totalIncome × 100))`; 0 nếu không có thu |
| `remainingBudget` | `totalBudget − totalExpense` (0 nếu chưa đặt ngân sách) |
| `percentUsed` | `totalExpense / totalBudget` |
| `dailyAverage` | Chi trung bình mỗi ngày |
| `topCategory`, `categoryBreakdown`, `incomeBreakdown` | Gom theo danh mục, kèm % |

## 6. Store — `useSpendingStore`

| Nhóm | Hàm |
|---|---|
| Dữ liệu | `createExpense`, `updateExpense`, `deleteExpense`, `saveBudget`, `addCustomCategory`, `removeCustomCategory` |
| Bộ lọc | `setSelectedMonth`, `setSelectedCategory`, `setSearchQuery`, `setViewMode` |
| Modal | `openCreateModal(type)`, `openEditModal`, `closeModal`, `openBudgetModal`, `openCategoryModal`, … |
| Tính toán | `getAllCategories`, `getFilteredExpenses`, `getComputedStats` |

## 7. Phân quyền

Rule đã siết ngày 15/12/2026:
- `expenses`, `expense_categories`: chủ sở hữu khi `userId` là uid hoặc email đã xác minh; `update` không được đổi chủ.
- `expense_budgets`: chủ sở hữu theo `userId` hoặc tiền tố ID `${uid|email}_`.

## 8. Tích hợp AI

| Action | Xác nhận | Server Agent 2.0 |
|---|---|---|
| `CREATE_EXPENSE` | Không | ✅ `create_expense` |
| `CREATE_INCOME` | Không | ✅ `create_income` |
| `DELETE_EXPENSE` | Bắt buộc | ✅ `delete_expense` |
| `UPDATE_EXPENSE` | Không | ❌ |
| `SET_MONTHLY_BUDGET` | Không | ❌ |
| `CREATE_EXPENSE_CATEGORY` | Không | ❌ |

Ngữ cảnh đọc: `spendingProvider` + `expenseRepository`; tổng thu/chi/số dư được tính sẵn bằng `deterministicMath` để AI không tự cộng.

## 9. Vấn đề tồn đọng

1. `userId` lẫn uid và email làm truy vấn phức tạp (client và repository server phải xét cả hai). Nên chạy một lần chuyển dữ liệu email → uid.
2. Cache LocalStorage không gắn theo uid: đăng nhập tài khoản khác trên cùng máy có thể thấy thoáng qua dữ liệu cũ.
3. "Thu" ở đây khác "Thu nhập" (05) — xem tài liệu 05 §8.
