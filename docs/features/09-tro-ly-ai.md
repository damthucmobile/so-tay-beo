# 09 — Trợ lý AI & AI Agent 2.0

**Thư mục:** `components/ai/`, `core/ai/`, `core/ai/server/`, `app/api/ai/` · **Tab:** `ai_assistant` (+ nút nổi ở mọi tab) · **Phụ thuộc:** mọi phân hệ, Gemini, Cloudflare R2

## 1. Mục đích

Trợ lý hội thoại hiểu dữ liệu cá nhân của người dùng ở mọi phân hệ: trả lời câu hỏi ("Hôm nay tôi dạy mấy tiết?", "Tháng này chi bao nhiêu?", "Trưa nay ăn gì?"), đọc tệp đính kèm, và thực hiện thao tác ghi dữ liệu bằng lời ("Ghi chi 50k ăn sáng").

## 2. Thành phần giao diện

| Thành phần | Chức năng |
|---|---|
| `AIAssistantPage` | Màn hình chat: danh sách phiên, khung chat, đính kèm, chọn phạm vi ngữ cảnh và model |
| `AIFloatingButton` | Nút nổi mở trợ lý từ mọi tab |
| `GeminiAssistantModal` | Modal AI nhanh cho TKB: soạn giáo án GDPT 2018, tin nhắn phụ huynh, OCR TKB (dùng `/api/ai/gemini`) |
| `MarkdownRenderer` | Hiển thị markdown (bảng, code, trích dẫn) |

**Phạm vi ngữ cảnh** (`CONTEXT_SCOPE_OPTIONS`, chỉ dùng ở luồng dự phòng): Tự động · Sức khỏe · Giảng dạy & Lớp học · Tài chính · Trò chuyện tự do.

**Model** (`AVAILABLE_GEMINI_MODELS`): `gemini-3.5-flash` (mặc định), `gemini-3.5-flash-lite`, `gemini-2.5-flash`. Server tự chuyển sang model kế tiếp trong `FALLBACK_GEMINI_MODELS` khi gặp lỗi 429/503. Người dùng có thể nhập khóa Gemini riêng (lưu localStorage, gửi qua header `x-gemini-api-key`).

## 3. Luồng gửi tin nhắn (`AIAssistantPage.handleSend`)

```
Người dùng gửi
 │  thêm tin nhắn lạc quan vào phiên, đặt tiêu đề phiên từ 38 ký tự đầu
 ▼
TẦNG 1 — Agent 2.0:  useAIAgent.sendAgentMessage → POST /api/ai/agent
 │   thành công → hiển thị finalText
 │   lỗi (chưa đăng nhập, mạng, 5xx) ↓
 ▼
TẦNG 2 — Dự phòng phía client:
     routeContextWithAI (scope "auto", Gemini Flash, timeout 2,5s) hoặc scope cố định
     → buildSystemContextPrompt(dữ liệu 8 store client)
     → useGeminiAI.sendMessage → POST /api/ai/gemini
     → extractAgentActions → executeAgentAction (chạy action bằng store/service client)
 ▼
Lưu phiên: LocalStorage ngay lập tức + Firestore ai_chat_sessions
```

## 4. Agent 2.0 phía server

### 4.1. Endpoint — `POST /api/ai/agent`

- Header: `Authorization: Bearer <Firebase ID token>`; tùy chọn `x-timezone` (mặc định `Asia/Ho_Chi_Minh`), `x-locale` (`vi-VN`).
- Body: `query` (hoặc `prompt`), `history` (hoặc `messages`), `attachments`, `sessionId`, `teacherName`, `model`.
- Trả về: `{ success, data, actionsExecuted[], clientActions[], trace{ requestId, intent, modules, latencyMs, resolvedQuery, factCount }, error }`.
- 401 nếu token thiếu/sai; 400 nếu không có nội dung và tệp; `maxDuration = 60s`.

### 4.2. Các bước của `AgentOrchestrator.processRequest`

| # | Bước | Thành phần |
|---|---|---|
| 1 | Phân giải tham chiếu nhiều lượt ("hôm đó", "lớp kia", "tháng sau") | `referenceResolver` |
| 2 | Lập kế hoạch: **luôn nạp cả 7 phân hệ** (trừ câu chào ngắn); nhận diện từ khóa (không phân biệt dấu) chỉ để xếp phân hệ liên quan lên đầu | `retrievalPlanner.plan` |
| 3 | Đọc dữ liệu song song qua provider → repository (Admin SDK, lọc uid) + bộ nhớ dài hạn | `retrievalPlanner.executePlan`, `memoryManager` |
| 4 | Định dạng facts dạng JSON gọn, ngân sách ~30k token; vượt thì bỏ nguyên fact ít liên quan nhất và báo rõ cho AI | `contextBudgetManager` |
| 5 | Dựng system prompt: thời điểm + lịch 2 tuần, dữ liệu, bộ nhớ, nguyên tắc "hành động trước – hỏi sau", danh mục action kèm tham số | `prompt/systemPrompt.ts`, `prompt/actionCatalog.ts` |
| 6 | Gửi 16 tin nhắn gần nhất (bỏ tệp đính kèm cũ) + câu hỏi | orchestrator |
| 7 | Gọi Gemini (`temperature 0.2`) | `geminiServer.chatServer` |
| 8 | Trích khối `agent_action`: có tool → chạy trên server; chưa có → `clientActions` | `legacyActionAdapter` → `toolExecutionEngine` |
| 9 | Đối chiếu số liệu với facts (chỉ ghi log) | `answerVerifier` |

Giới hạn (`AgentRequestScope`): hạn 55s, tối đa 5 tool call, 3 vòng lặp.

### 4.3. Nguyên tắc trả lời (system prompt)

**Hành động trước, hỏi sau:**
1. Hiểu ý định từ câu hỏi + lịch sử + dữ liệu; câu ngắn ("ăn sáng 30k", "mai dạy gì") là đủ để làm.
2. Tự suy ra: ngày (mặc định hôm nay, quy đổi "mai/thứ Sáu/tuần sau" theo lịch 2 tuần), tiền ("30k", "1tr2"), danh mục chi/thu, tên lớp/học sinh/giáo viên viết tắt hoặc không dấu, "lịch của tôi".
3. Chỉ hỏi lại khi thiếu thông tin bắt buộc không suy ra được, hoặc có từ 2 ứng viên ngang nhau — hỏi một câu, kèm lựa chọn cụ thể.
4. Câu hỏi tư vấn: phân tích và đưa phương án có số liệu trước, rồi mới hỏi chọn.
5. Ghi dữ liệu: xuất action ngay và nói rõ đã ghi giá trị nào. Một câu nhiều việc → nhiều action.
6. Thao tác ⚠ (xóa, đổi/chuyển tiết): làm ngay nếu đối tượng rõ ràng; nếu mơ hồ thì liệt kê bản ghi khớp và hỏi chọn.

**Độ chính xác:** chỉ dùng số liệu có trong dữ liệu, dùng tổng đã tính sẵn; phân biệt SPENDING (sổ thu chi), INCOME (dạy 1-1), CLASS (thù lao lớp); câu hỏi ăn uống → HEALTH.

### 4.4. Lớp dữ liệu server

| Provider | Dữ liệu đưa cho AI |
|---|---|
| `teachingProvider` | Thông tin trường, danh sách giáo viên/lớp, giờ tiết; lịch tuần của "giáo viên của tôi" (khớp tên không dấu, khớp tên gọi) kèm giờ, phòng, ghi chú; **TKB toàn trường dạng gọn**. Không khớp được giáo viên → báo rõ và hướng dẫn AI hỏi chọn tên + `SET_MY_TEACHER` (không còn lấy nhầm giáo viên đầu danh sách) |
| `classProvider` | Mỗi lớp: đơn giá, sĩ số đang học, thù lao 1 buổi hiện tại, lịch học tuần, tên học sinh đang học, các buổi trong tháng |
| `scheduleProvider` | Lịch hẹn sắp tới |
| `incomeProvider` (mới) | Thu nhập dạy 1-1 trong tháng: đã trả, chờ trả (tháng và tổng), danh sách giao dịch; danh bạ khách hàng |
| `spendingProvider` | Tổng thu/chi/ngân sách tháng; **toàn bộ giao dịch trong tháng kèm id** (trước chỉ 5 giao dịch, không id) |
| `healthProvider` | Chỉ số gần nhất, đợt khám gần nhất, thực đơn hôm nay |
| `travelProvider` | Chuyến đi đang/ sắp diễn ra |

`expenseRepository.getMonthlyExpenses` lọc chủ sở hữu bằng `userId in [uid, email]` và lọc tháng trong bộ nhớ (tối đa 5.000 bản ghi) — không phụ thuộc index, không còn giới hạn 100 bản ghi làm sai tổng tiền.

### 4.5. Tool và thao tác

`VerifiedToolDefinition`: `name`, `description`, `category` (`read` · `calculate` · `write` · `destructive`), `requiresConfirmation`, `inputSchema`, `execute(params, ctx)`.

`toolExecutionEngine`:
- `operationId` từ hash tham số → bỏ qua nếu đã `completed` (chống chạy lặp).
- Tool cần xác nhận → trả `awaiting_confirmation`, chưa thực thi.
- Có timeout riêng; kết quả `completed` / `failed`.

**Tool đã đăng ký (6/38)** — 32 action còn lại được chuyển về client qua `clientActions`: `create_expense`, `create_income`, `delete_expense`, `record_health_metric`, `create_trip`, `create_appointment`. Danh mục đầy đủ 38 action nằm trong tài liệu từng phân hệ và `ACTION_INVENTORY.md`.

### 4.6. Bộ nhớ dài hạn — `ai_memories`

`MemoryItem { userId, content, category, status: pending|confirmed|rejected|expired, source: user|conversation|system, confidence, expiresAt? }`. Chỉ bộ nhớ `confirmed` được đưa vào prompt.

## 5. Lưu hội thoại — `aiChatStorageService`

| Tầng | Chi tiết |
|---|---|
| LocalStorage | Khóa `so_tay_beo_gemini_chat_sessions_v1`; hiển thị tức thì khi mở trang/F5 |
| Firestore | `ai_chat_sessions/{sessionId}` = `{ userId, title, messages[], createdAt, updatedAt }`; `subscribeToUserAIChatSessions` đồng bộ realtime đa thiết bị |
| Đồng bộ offline | `autoSyncLocalSessionsToCloud` đẩy phiên tạo khi offline lên cloud sau khi đăng nhập |
| Đính kèm | Tối đa 25 MB; `processChatFileAttachment` nén ảnh, tải lên R2 (`uploadFileToCloudStorage`) |
| Làm sạch | `sanitizeSessionForStorage` bỏ base64 nếu đã có URL R2 hoặc > 100 KB; xóa trường `undefined` trước khi ghi |

## 6. Phân quyền

- `/api/ai/agent`: bắt buộc ID token.
- `/api/ai/gemini`: bắt buộc ID token (`requireUser`, từ 15/12/2026).
- `ai_chat_sessions`, `ai_memories`: chỉ chủ sở hữu (rule đã siết 15/12/2026).

## 7. Vấn đề tồn đọng

1. ✅ Đã sửa 15/12/2026 — **báo thành công giả:** action chưa có tool server không còn trả `completed`. `legacyActionAdapter` trả `null`, orchestrator gom vào `clientActions`, và `useAIAgent` chạy bằng `executeAgentAction` phía client. Việc tiếp theo: chuyển dần 32 action vào `toolRegistry` để chạy hoàn toàn trên server.
2. ✅ Đã sửa 15/12/2026: `/api/ai/gemini` bắt buộc đăng nhập.
3. `awaiting_confirmation` chưa có giao diện/endpoint xác nhận; trạng thái chống chạy lặp nằm trong `Map` bộ nhớ (mất khi khởi động lại, không chia sẻ giữa instance). Cần collection `ai_tool_executions`.
4. `answerVerifier` chỉ ghi log khi số liệu không khớp.
5. Sau action (server hoặc client), `useAIAgent` chỉ làm mới store Travel và Spending; các phân hệ khác dựa vào subscription realtime.
6. System prompt chứa UID người dùng — không cần thiết.
7. Hai đường xử lý song song (`globalContextAggregator` ~1000 dòng + `agentActionDispatcher` ~1800 dòng ở client; `core/ai/server` ở server) cần hợp nhất sau khi Agent 2.0 ổn định. Giữ `/api/ai/gemini` cho `GeminiAssistantModal`.
