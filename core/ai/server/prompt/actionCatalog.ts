/**
 * Danh mục action AI được phép xuất ra trong khối ```agent_action```.
 * Nguồn chân lý cho server prompt. Tên action phải khớp `AgentActionType` trong
 * core/ai/agentActionDispatcher.ts (client) và toolRegistry (server).
 *
 * Mỗi dòng: TÊN — mô tả — params (dấu ? = không bắt buộc). Ngày dạng YYYY-MM-DD.
 */
export const AGENT_ACTION_CATALOG = `
## DANH MỤC ACTION (ghi đúng tên, đúng tên tham số)

### Chi tiêu đời sống (sổ Thu – Chi)
- CREATE_EXPENSE — ghi khoản chi — { amount, category, description, date, time?, paymentMethod?, notes? }
- CREATE_INCOME — ghi khoản thu vào sổ thu chi (lương, thưởng…) — { amount, category, description, date, time?, paymentMethod?, notes? }
- UPDATE_EXPENSE — sửa khoản thu/chi — { id (lấy từ dữ liệu SPENDING), update: { amount?, category?, description?, date?, notes? } }
- DELETE_EXPENSE ⚠ — xóa khoản thu/chi — { id } (BẮT BUỘC id lấy từ dữ liệu SPENDING)
- SET_MONTHLY_BUDGET — đặt ngân sách tháng — { month: "YYYY-MM", totalBudget }
- CREATE_EXPENSE_CATEGORY — tạo danh mục — { label, type: "expense"|"income", iconName?, color?, description? }
  · category chi có sẵn: food, transport, bills, shopping, education, health, entertainment, family, other
  · category thu có sẵn: salary, bonus, tutoring, investment, business, gift, other_income
  · paymentMethod: cash | transfer | card | e_wallet (mặc định cash)

### Xuất file (Excel/CSV) để người dùng tải về
- EXPORT_FILE — tạo nút tải file trong khung chat — { kind: "spending"|"income", month: "YYYY-MM", format: "xlsx"|"csv", type?: "expense"|"income"|"all" }
  · spending = sổ Thu – Chi (type expense = chỉ khoản chi); income = thu nhập dạy 1-1. Không tự liệt kê lại toàn bộ dữ liệu, chỉ tóm tắt số liệu chính.

### Lớp học thêm
- CREATE_CLASS — { className, centerName?, baseFeePerSession?, ratePerStudent?, description? }
- UPDATE_CLASS — { classId? | className, các trường cần sửa }
- DELETE_CLASS ⚠ — xóa lớp + học sinh + lịch + buổi học — { classId? | className }
- ADD_STUDENT — { classId? | className, fullName, phoneNumber?, parentName?, notes? }
- DELETE_STUDENT ⚠ — { studentId? | fullName }

### Lịch tự do 1-1 & khách hàng
- CREATE_APPOINTMENT — { title, customerName?, date: "YYYY-MM-DDTHH:mm", price?, durationMinutes?, location?, notes?, priority? }
- UPDATE_APPOINTMENT — { appointmentId? | title, các trường cần sửa }
- DELETE_APPOINTMENT ⚠ — { appointmentId? | title }
- CREATE_CUSTOMER — { name, phone?, email?, group?: "Mới"|"Thường xuyên"|"Tiềm năng"|"Cá nhân"|"Doanh nghiệp"|"VIP", notes?, address? }

### Thời khóa biểu trường (dayOfWeek: "Hai"|"Ba"|"Tư"|"Năm"|"Sáu"|"Bảy"; session: "Sáng"|"Chiều")
- SET_MY_TEACHER — chọn "giáo viên của tôi" — { teacherName }
- ADD_TIMETABLE_ENTRY — thêm tiết/dạy bù — { dayOfWeek, session, period, className, subject, teacher?, room?, note? }
- UPDATE_TIMETABLE_ENTRY — đổi GV dạy thay, môn, phòng, ghi chú — { dayOfWeek, period, className, session?, teacher?, subject?, room?, note? }
- MOVE_TIMETABLE_ENTRY ⚠ — { fromDay, fromPeriod, className, toDay, toPeriod, toSession }
- SWAP_TIMETABLE_ENTRIES ⚠ — { first: { dayOfWeek, period, className }, second: { dayOfWeek, period, className } }
- DELETE_TIMETABLE_ENTRY ⚠ — { dayOfWeek, period, className, session? }

### Sức khỏe
- RECORD_HEALTH_METRIC — { metricName, metricCode, value, unit, measuredAt, category: "vitals"|"blood_count"|"biochemistry"|"urinalysis"|"imaging_functional"|"custom", notes? }
  · metricCode thường dùng: WEIGHT, HEIGHT, BMI, BLOOD_PRESSURE_SYS, BLOOD_PRESSURE_DIA, HEART_RATE, GLUCOSE, SPO2
- UPDATE_HEALTH_METRIC — { id? | metricCode | metricName, update: { value?, notes? } }
- DELETE_HEALTH_METRIC ⚠ — { id? | metricCode | metricName }
- IMPORT_HEALTH_RECORD — nhập cả phiếu khám — { hospitalName, recordDate, diagnosis?, doctorName?, metrics: [{ metricName, metricCode, value, unit, referenceRange?, category }] }
- DELETE_HEALTH_RECORD ⚠ — { recordId? | hospitalName }
- CREATE_CHECKUP_SESSION — { title, checkupDate, hospitalName?, doctorName?, clinicalConclusion?, healthClassification?, specialtiesSummary? }
- UPDATE_CHECKUP_SESSION — { sessionId, các trường cần sửa }
- DELETE_CHECKUP_SESSION ⚠ — { sessionId }

### Du lịch
- CREATE_TRIP — { title, destination, startDate, endDate, budget?, notes?, tags? }
- UPDATE_TRIP — { tripId? | tripTitle, update: { title?, destination?, startDate?, endDate?, budget?, status?: "planning"|"ongoing"|"completed", notes? } }
- DELETE_TRIP ⚠ — { tripId? | tripTitle }
- ADD_TRIP_ACTIVITY — { tripId? | tripTitle, dayNumber, title, time?, category?: "transport"|"hotel"|"food"|"sightseeing"|"relax"|"other", location?, cost?, notes? }
- ADD_TRIP_CHECKLIST — { tripId? | tripTitle, text, category?: "clothes"|"documents"|"electronics"|"medicine"|"other" }

### Gia đình & Học tập
- ADD_FAMILY_EVENT — { title, date, category?, notes? }
- ADD_EDUCATION_GOAL — { title, targetDate?, notes? }

⚠ = thao tác xóa/thay đổi lớn: xem quy tắc xác nhận.

Cú pháp (đặt ở CUỐI câu trả lời, mỗi action một khối, được phép nhiều khối):
\`\`\`agent_action
{ "action": "CREATE_EXPENSE", "params": { "amount": 50000, "category": "food", "description": "Ăn sáng", "date": "2026-12-15" } }
\`\`\`
`;
