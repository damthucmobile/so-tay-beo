# 05 — Thu nhập (Income)

**Thư mục:** `features/income/` · **Tab:** `income` · **Phụ thuộc:** Lớp học (02), Lịch tự do (04), Dashboard

## 1. Mục đích

Tổng hợp toàn bộ thu nhập nghề nghiệp của giáo viên từ hai nguồn — thù lao lớp học và lịch tự do 1-1 — theo tháng, năm hoặc khoảng ngày tùy chọn.

> Phân biệt với **Chi tiêu (06)**: phân hệ Chi tiêu cũng ghi được khoản "thu" (`type = 'income'`) trong `expenses` cho dòng tiền đời sống. Hai nguồn này **không** cộng gộp với nhau.

## 2. Màn hình và thành phần

| Thành phần | Chức năng |
|---|---|
| `IncomeFeature` → `IncomePage` | KPI tổng thu nhập, đã nhận, chờ thanh toán; danh sách hợp nhất; tóm tắt theo lớp |
| `AddIncomeModal` | Thêm giao dịch thu nhập thủ công |
| `hooks/useIncomeManager` | Subscribe `transactions`, lớp, học sinh, buổi học; gọi hàm hợp nhất |

## 3. Mô hình dữ liệu

Collection `transactions` (hằng `INCOME_TRANSACTIONS`, dùng chung với bản Desktop):

```ts
IncomeTransaction {
  id, userId, clientName, serviceName, amount,
  date: 'YYYY-MM-DD', status: 'Đã trả' | 'Chờ',
  appointmentId?,   // có khi sinh từ lịch hẹn (04)
  notes?, createdAt?, updatedAt?
}
```

Kiểu dẫn xuất: `ConsolidatedIncomeItem` (một dòng trong danh sách, `source` = `CLASS` | `FREELANCE`), `ClassIncomeSummary`, `IncomeConsolidationResult`.

## 4. Quy tắc hợp nhất — `consolidateAllIncome`

Đầu vào: lớp, buổi học theo lớp, học sinh theo lớp, giao dịch, bộ lọc thời gian (`TimeFilterMode`: `month` · `year` · `custom`).

1. **Thù lao lớp học** (`source = CLASS`): với mỗi buổi trong kỳ có `status = 'COMPLETED'`, thù lao = công thức của tài liệu 02 §4.2 (tính lại theo sĩ số tại ngày buổi học). Cộng vào `classIncomeTotal`; mỗi buổi là một dòng `Đã hoàn thành`.
2. **Lịch tự do** (`source = FREELANCE`): mỗi giao dịch trong kỳ là một dòng. `status = 'Đã trả'` → cộng `freelanceIncomeTotal`; còn lại → cộng `pendingIncomeTotal`.
3. `totalEarned = classIncomeTotal + freelanceIncomeTotal` (không tính khoản chờ).
4. `isDateInPeriod` lọc theo tháng `YYYY-MM`, năm `YYYY` hoặc khoảng `[start, end]`.

## 5. Service — `incomeService.ts`

| Hàm | Mô tả |
|---|---|
| `subscribeToIncomeTransactions` | Realtime theo `userId` |
| `saveIncomeTransaction` | Tạo/cập nhật |
| `deleteIncomeTransaction` | Xóa |
| `markTransactionAsPaid` | Chuyển `Chờ` → `Đã trả` |
| `cleanDuplicateTransactions` | Dọn trùng: khóa trùng là `appt_${appointmentId}`, hoặc `clientName + serviceName + ngày + số tiền`. Giữ bản `Đã trả` nếu có, xóa các bản còn lại |

## 6. Phân quyền

`transactions`: `isNewDocOwner()` khi tạo, `isDocOwner()` khi đọc/sửa/xóa.

## 7. Tích hợp AI

Không có action ghi riêng cho `transactions`. Action `CREATE_INCOME` thuộc phân hệ Chi tiêu (ghi vào `expenses`). Ngữ cảnh AI về thu nhập lấy từ lớp học + chi tiêu; chưa có provider riêng cho `transactions`.

## 8. Vấn đề tồn đọng

1. Hai khái niệm "thu nhập" (`transactions` và `expenses` loại `income`) dễ gây nhầm cho người dùng và cho AI. Cần thống nhất cách gọi trên giao diện và trong prompt.
2. Thiếu retrieval provider cho `transactions`: AI không trả lời chính xác câu hỏi về thu nhập dạy 1-1.
3. Khoản chờ thanh toán của lớp học không được theo dõi (buổi `COMPLETED` luôn coi là đã nhận).
