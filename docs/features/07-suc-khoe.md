# 07 — Sức khỏe, Dinh dưỡng & Tập luyện (Health)

**Thư mục:** `features/health/` · **Tab:** `health` · **API:** `/api/health/*` · **Phụ thuộc:** Gemini, Cloudflare R2, Thông báo, Trợ lý AI

## 1. Mục đích

Sổ sức khỏe cá nhân: lưu chỉ số sinh học và kết quả khám/xét nghiệm (nhập tay hoặc AI đọc phiếu), lập thực đơn và lịch tập cá nhân hóa bằng AI dựa trên kết quả khám, nhắc uống nước và tập luyện.

## 2. Cấu trúc màn hình

`HealthFeature` có 4 tab con (`HealthSubTab`): `overview` · `biometrics` · `nutrition` · `workouts`. State dùng chung trong `useHealthStore`.

| Nhánh | Thành phần |
|---|---|
| Chỉ số & hồ sơ khám | `BiometricsView`, `ManualMetricModal`, `CreateCheckupModal`, `EditCheckupModal`, `AiMedicalImportModal` |
| Dinh dưỡng | `NutritionView`, `NutritionProfileModal`, `GenerateMealPlanModal`, `EditMealPlanMetaModal`, `EditMealItemModal`, `GroceryListModal` |
| Tập luyện | `WorkoutView`, `GenerateWorkoutPlanModal`, `EditWorkoutPlanMetaModal`, `EditExerciseModal`, `LiveWorkoutSessionModal` |
| Nhắc nhở | `HealthReminderModal`, `GlobalHealthReminderScheduler` |

## 3. Mô hình dữ liệu

### 3.1. Chỉ số và hồ sơ khám

| Collection | Kiểu | Trường chính |
|---|---|---|
| `health_metrics` | `HealthMetricValue` | `userId`, `metricCode` (chuẩn hóa: `GLUCOSE`, `HGB`, `ALT_GPT`, `TSH`, `US_ABDOMEN`…), `metricName`, `value`, `numericValue`, `unit`, `referenceRange`, `minNormal`, `maxNormal`, `measuredAt`, `category`, `status`, `checkupSessionId`, `recordId` |
| `health_records` | `HealthRecordDocument` | `userId`, `title`, `recordDate`, `hospitalName`, `doctorName`, `department`, `documentType`, `summaryDiagnosis`, tệp gốc (URL R2), danh sách chỉ số |
| `health_checkups` | `HealthCheckupSession` | `userId`, `title`, `checkupDate`, `hospitalName`, `doctorName`, `clinicalConclusion`, `specialtiesSummary` |

`HealthCategory`: `vitals` (sinh tồn) · `blood_count` (huyết học) · `biochemistry` (sinh hóa) · `urinalysis` (nước tiểu) · `imaging_functional` (siêu âm, X-quang, điện tim, nội soi) · `custom`.

`MetricStatus`: `normal` · `low` · `high` · `abnormal` · `warning`.

### 3.2. Dinh dưỡng

| Collection | Nội dung |
|---|---|
| `nutrition_profiles` | ID = uid. Chiều cao, cân nặng, BMR, TDEE, dị ứng, `NutritionGoal`, `DietaryPreference` |
| `meal_plans` | `MealPlan` → 7 × `DailyMealPlan` (sáng, trưa, tối, phụ) → `MealItem` (calo, carbs, protein, fat, `healthBenefit`, `recipeTips`) |
| `daily_nutrition_logs` | `DailyWaterLog`: lượng nước theo ngày |

### 3.3. Tập luyện

| Collection | Nội dung |
|---|---|
| `workout_profiles` | `WorkoutGoal`, `FitnessLevel` (`beginner` · `intermediate` · `advanced`), `EquipmentType` |
| `workout_plans` | `WorkoutPlan` → `DailyWorkoutPlan` → `ExerciseItem` (`warmup` · `main` · `cooldown`) |
| `daily_workout_logs` | Nhật ký hoàn thành buổi tập theo ngày |

## 4. Luồng nghiệp vụ

### 4.1. AI đọc phiếu khám — `AiMedicalImportModal` → `POST /api/health/parse-document`

1. Người dùng tải ảnh/PDF phiếu xét nghiệm (nén ảnh, tải lên R2).
2. Server gửi tệp cho Gemini với prompt chuyên gia xét nghiệm; yêu cầu JSON gồm thông tin phiếu (`title`, `recordDate`, `hospitalName`, `doctorName`, `patientName`, `documentType`, `summaryDiagnosis`) và `metrics[]` có mã chuẩn hóa, giá trị, khoảng tham chiếu, `minNormal`/`maxNormal`. Có model dự phòng (`FALLBACK_GEMINI_MODELS`), thời gian tối đa 60 giây.
3. Client cho người dùng xem lại, rồi `HealthService.saveHealthRecord` ghi `health_records` + từng `health_metrics`.

### 4.2. Xếp trạng thái chỉ số

- **Chỉ số số học:** so `numericValue` với `minNormal`/`maxNormal` (và `MetricDefinition` trong `constants/`) → `low` / `normal` / `high`.
- **Chẩn đoán hình ảnh** (`imagingFindingToMetric`): đọc kết luận và phân loại. Có từ khóa bất thường ("bất thường", "khối", "viêm", "sỏi", "nang", "nhân", TIRADS/BIRADS 3–5…) mà không có từ khóa bình thường → `warning`; ngược lại `normal`. Mã dịch vụ suy từ tên (siêu âm, X-quang, MRI…).

### 4.3. Thực đơn AI — `POST /api/health/generate-meal-plan`

Đầu vào: các chỉ số gần nhất, tên đợt khám, kết luận lâm sàng, mục tiêu (`goal`, mặc định `maintain`), hồ sơ dinh dưỡng. Gemini trả thực đơn 7 ngày (Thứ Hai → Chủ Nhật), mỗi món có lý do tốt cho sức khỏe gắn với chỉ số bất thường. Lưu qua `NutritionService.saveMealPlan`; sửa bằng `updateMealPlan`. `GroceryListModal` gom nguyên liệu thành danh sách đi chợ.

### 4.4. Lịch tập AI — `POST /api/health/generate-workout-plan`

Tương tự, dựa trên hồ sơ thể lực, mục tiêu, dụng cụ và tình trạng sức khỏe. `LiveWorkoutSessionModal` chạy buổi tập: đếm giờ, chuyển bài, ghi `daily_workout_logs` khi hoàn thành.

### 4.5. Nhắc nhở — `DEFAULT_HEALTH_REMINDER_SETTINGS`

| Loại | Mặc định |
|---|---|
| Uống nước | Bật; mỗi 60 phút từ 08:00 đến 21:00; cốc 250 ml |
| Tập luyện | Bật; bản tin sáng 07:00; nhắc trước giờ tập 17:30 là 15 phút |
| Âm thanh | Bật |

Thực thi phía client bằng `GlobalHealthReminderScheduler`.

## 5. Service

| Service | Hàm chính |
|---|---|
| `HealthService` | `subscribe…` (records, metrics, checkups), `saveHealthRecord`, `addSingleMetric`, `updateHealthMetric`, `updateHealthRecord`, `deleteHealthRecord`, `deleteHealthMetric`, `saveCheckupSession`, `updateCheckupSession`, `deleteCheckupSession` |
| `NutritionService` | profile, meal plans (CRUD), `addWaterIntake` |
| `WorkoutService` | profile, workout plans (CRUD), `saveDailyWorkoutLog` |
| `HealthReminderService` | Đọc/ghi cấu hình, tính lịch nhắc |

## 6. API

| Route | Mục đích |
|---|---|
| `POST /api/health/parse-document` | AI đọc phiếu khám |
| `POST /api/health/generate-meal-plan` | AI lập thực đơn |
| `POST /api/health/generate-workout-plan` | AI lập lịch tập |
| `/api/health/sample-documents` | Phiếu mẫu để thử |
| `/api/health/seed-sample-records` | Tạo dữ liệu mẫu |

## 7. Phân quyền

Rule đã siết và deploy ngày 15/12/2026 cho cả 9 collection. Chủ sở hữu được xác định bằng:
- trường `userId` = uid, **hoặc**
- ID tài liệu (`healthIdOwned`): ID = uid (`nutrition_profiles`, `workout_profiles`), ID bắt đầu bằng `${uid}_` (`daily_nutrition_logs`) hoặc `wlog_${uid}_` (`daily_workout_logs`).

| Quyền | Điều kiện |
|---|---|
| Đọc | Chủ sở hữu (hoặc tài liệu chưa tồn tại) |
| Tạo | `userId` mới = uid, hoặc ID thuộc về mình và không ghi `userId` của người khác |
| Sửa | Chủ sở hữu ở cả bản cũ và bản mới (không đổi được chủ) |
| Xóa | Chủ sở hữu |

Các route `/api/health/*` bắt buộc ID token (`requireUser`) từ 15/12/2026.

## 8. Tích hợp AI (Trợ lý)

| Action | Xác nhận | Server Agent 2.0 |
|---|---|---|
| `RECORD_HEALTH_METRIC` | Không | ✅ `record_health_metric` |
| `UPDATE_HEALTH_METRIC` | Không | ❌ |
| `DELETE_HEALTH_METRIC` | Bắt buộc | ❌ |
| `IMPORT_HEALTH_RECORD` | Không | ❌ |
| `DELETE_HEALTH_RECORD` | Bắt buộc | ❌ |
| `CREATE_CHECKUP_SESSION`, `UPDATE_CHECKUP_SESSION` | Không | ❌ |
| `DELETE_CHECKUP_SESSION` | Bắt buộc | ❌ |

Ngữ cảnh đọc: `healthProvider` + `healthRepository` (chỉ số gần nhất, đợt khám, thực đơn hôm nay — dùng để trả lời "Hôm nay ăn gì?").

## 9. Vấn đề tồn đọng

1. ✅ Đã sửa 15/12/2026: rule đọc công khai / ghi không kiểm tra chủ sở hữu (§7).
2. ✅ Đã sửa 15/12/2026: `/api/health/*` bắt buộc đăng nhập.
3. Xếp trạng thái chẩn đoán hình ảnh dựa trên từ khóa: dễ sai (ví dụ "nhân" khớp cả "nguyên nhân", "u " khớp nhiều cụm từ khác). Nên để AI trả `status` trực tiếp và chỉ dùng từ khóa làm dự phòng.
4. Nội dung do AI sinh (thực đơn, lịch tập, diễn giải chỉ số) cần ghi rõ trên giao diện là tham khảo, không thay thế tư vấn bác sĩ.
