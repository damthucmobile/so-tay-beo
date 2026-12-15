# SOURCE AUDIT: SỔ TAY BÉO PERSONAL AI AGENT
**Phiên bản:** Phase 0 Source Audit  
**Ngày thực hiện:** 09/11/2026  
**Trạng thái:** Hoàn thành đối soát mã nguồn thực tế (Code-level Audit)

---

## 1. TỔNG QUAN KIỂM KÊ CÁC FILE THUỘC HỆ THỐNG AI HIỆN TẠI

Hệ thống AI hiện tại của dự án Sổ Tay Béo gồm 11 file/thư mục chính, phân bố ở 3 khu vực:
1. `core/ai/` (Nghiệp vụ AI lõi)
2. `app/api/ai/` (API Route Server)
3. `components/ai/` (Giao diện người dùng)

| STT | File / Đường dẫn | Dung lượng | Dòng code | Trách nhiệm thực tế | Đánh giá hiện trạng |
|---|---|---|---|---|---|
| 1 | `core/ai/types.ts` | 3.6 KB | 135 | Định nghĩa models, options, message, attachment, session. | Chặt chẽ, nhưng thiếu types cho Tool Calling, Fact, Memory và Trace. |
| 2 | `core/ai/geminiClient.ts` | 5.5 KB | 189 | Client wrapper gọi `/api/ai/gemini`, quản lý custom key & model qua localStorage. | Hoạt động tốt trên trình duyệt, chưa truyền Firebase ID Token. |
| 3 | `core/ai/geminiServer.ts` | 12.6 KB | 425 | Server caller dùng `@google/genai`, tự động Fallback model khi lỗi 429/503. | Rất ổn định, có sẵn model fallback (`gemini-3.5-flash` $\to$ `lite` $\to$ `2.5-flash`). |
| 4 | `core/ai/promptTemplates.ts` | 3.7 KB | 82 | Mẫu prompt chuyên biệt (TKB, OCR, Giáo án GDPT 2018, Dặn dò, Thu nhập). | Độc lập, phục vụ tốt các tác vụ đơn lẻ trong Modal. |
| 5 | `core/ai/aiChatStorageService.ts` | 13.5 KB | 406 | Lưu trữ hội thoại 2 tầng (LocalStorage + Firestore `ai_chat_sessions`) + Upload Cloudflare R2. | Rất hoàn thiện, tự động nén ảnh, loại bỏ undefined, đồng bộ đa thiết bị. |
| 6 | `core/ai/globalContextAggregator.ts` | 62.6 KB | 996 | Monolith: Semantic Router AI Tầng 1, gom dữ liệu TKB, Thu/Chi, Sức khỏe, prompt builder. | Quá tải trách nhiệm (Routing + Aggregation + Formatting + Action Protocol instructions). |
| 7 | `core/ai/agentActionDispatcher.ts` | 64.1 KB | 1793 | Monolith: Trích xuất action qua Regex và switch-case thực thi 38 actions đa phân hệ. | Quá tải trách nhiệm, gọi trực tiếp Client Zustand Stores và Client Firestore Services. |
| 8 | `core/ai/hooks/useGeminiAI.ts` | 6.6 KB | 215 | React Hook quản lý chat state, optimistic message, rollback khi lỗi. | Hoạt động mượt mà, tối ưu lịch sử không gửi lại base64 cũ. |
| 9 | `core/ai/index.ts` | 253 B | 8 | Re-export toàn bộ module trong `core/ai/`. | Điểm tập trung export của thư mục. |
| 10 | `app/api/ai/gemini/route.ts` | 3.5 KB | 114 | Next.js API Route nhận action `generate-text`, `generate-json`, `chat`, `analyze-image`. | Chưa xác thực Firebase ID Token ở server, nhận custom key từ header. |
| 11 | `components/ai/AIAssistantPage.tsx` | 68.6 KB | 1401 | Màn hình chính trợ lý AI (Sidebar, Chat, History, Attachments, Action execution). | Nhập trực tiếp 8 Zustand stores/hooks nghiệp vụ của client. |
| 12 | `components/ai/GeminiAssistantModal.tsx` | 35.6 KB | 776 | Modal pop-up AI hỗ trợ nhanh cho Thời khóa biểu và Soạn giáo án. | Chạy độc lập, kế thừa promptTemplates và useGeminiAI. |
| 13 | `components/ai/AIFloatingButton.tsx` | 1.1 KB | 34 | Nút bấm nổi mở nhanh AI Assistant từ các tab khác. | Giao diện gọn nhẹ, ổn định. |
| 14 | `components/ai/MarkdownRenderer.tsx` | 10.2 KB | 321 | Trình render Markdown tùy biến phong cách monochrome/shadcn. | Render tốt bảng biểu, code blocks, quote. |

---

## 2. PHÂN TÍCH CHI TIẾT CÁC THÀNH PHẦN PHỤ THUỘC

### 2.1. Các chức năng đang phụ thuộc vào `globalContextAggregator.ts`
Trong toàn bộ dự án, `globalContextAggregator.ts` xuất khẩu các hàm và kiểu dữ liệu sau:
- `AIContextScope`: Kiểu phân loại bối cảnh (`auto`, `health`, `teaching`, `spending`, `global`, `general`, `classes`, `schedule`, `income`, `travel`).
- `ContextScopeOption`, `CONTEXT_SCOPE_OPTIONS`: Danh sách lựa chọn bối cảnh trên giao diện.
- `isFastCasualQuery`: Nhận diện câu chào/cảm ơn siêu ngắn (0ms, 0 token).
- `AIContextDecision`: Kết quả định tuyến của Tầng 1.
- `routeContextWithAI`: Hàm gọi Gemini Flash Tầng 1 phân tích ý định.
- `GlobalAppContextData`: Interface gom dữ liệu 8 module nghiệp vụ.
- `buildMiniSnapshot`: Bản tóm tắt chỉ số cốt lõi (~120 tokens).
- `buildSystemContextPrompt`: Hàm dựng toàn bộ System Instruction và Context cho AI.

**Điểm phụ thuộc trực tiếp trong code:**
- `components/ai/AIAssistantPage.tsx`:
  - Dòng 59-63: Import `AIContextScope`, `CONTEXT_SCOPE_OPTIONS`, `GlobalAppContextData`, `buildSystemContextPrompt`, `routeContextWithAI`.
  - Dòng 321-365: Định nghĩa `contextData: GlobalAppContextData` gom thủ công 8 stores client.
  - Dòng 368-370: Gọi `buildSystemContextPrompt(selectedScope, contextData)`.
  - Dòng 517-524: Gọi `routeContextWithAI(text, hasAttachments)` và cập nhật `dynamicInstruction`.

### 2.2. Các chức năng đang phụ thuộc vào `agentActionDispatcher.ts`
`agentActionDispatcher.ts` xuất khẩu:
- `AgentActionType`: Union type của 38 loại action.
- `AgentActionCommand`: `{ action: AgentActionType; params: Record<string, any> }`.
- `AgentActionResult`: `{ success: boolean; action: AgentActionType; message: string; data?: any }`.
- `extractAgentActions`: Bóc tách khối lệnh Markdown ` ```agent_action ` hoặc comment `<!--ACTION_COMMAND:-->`.
- `executeAgentAction`: Dispatcher thực thi hành động.

**Điểm phụ thuộc trực tiếp trong code:**
- `components/ai/AIAssistantPage.tsx`:
  - Dòng 64-65: Import `extractAgentActions`, `executeAgentAction`.
  - Dòng 542: Gọi `extractAgentActions(res)`.
  - Dòng 547: Lặp qua từng lệnh và gọi `await executeAgentAction(cmd, user?.uid)`.
  - Dòng 554-558: Gọi làm mới `fetchTrips` và `initSpendingStore` sau khi action chạy xong.

---

## 3. KIỂM TRA LUỒNG LƯU VÀ PHỤC HỒI HỘI THOẠI (CHAT CONVERSATION PERSISTENCE)

Hệ thống lưu trữ hội thoại được triển khai trong `core/ai/aiChatStorageService.ts`:
1. **Lưu trữ cục bộ (Local Cache)**:
   - Key: `so_tay_beo_gemini_chat_sessions_v1`.
   - Khi người dùng gửi/nhận tin nhắn, hàm `saveAIChatSession` cập nhật ngay vào LocalStorage $\to$ Giao diện phản hồi 0ms.
2. **Lưu trữ đám mây (Cloud Firestore)**:
   - Collection: `ai_chat_sessions`.
   - Document ID: `sessionId` (ví dụ `session_1715420000000`).
   - Query: `query(collection(db, 'ai_chat_sessions'), where('userId', '==', userId))`.
   - Realtime: `subscribeToUserAIChatSessions` dùng `onSnapshot` để đồng bộ đa thiết bị tức thì.
   - Khi đăng nhập: `autoSyncLocalSessionsToCloud` tự động đẩy các phiên offline lên Cloud.
3. **Làm sạch dữ liệu (`sanitizeSessionForStorage`)**:
   - Tự động xóa chuỗi Base64 `data` nặng nếu tệp đã có URL Cloudflare R2 hoặc kích thước $>100\text{KB}$.
   - Chạy hàm `cleanUndefinedFields` để lọc sạch mọi trường `undefined` trước khi ghi vào Firestore.
4. **Phục hồi sau khi F5**:
   - Khi tải lại trang, `AIAssistantPage.tsx` đọc `getLocalCachedSessions()` để render danh sách hội thoại và tin nhắn của session gần nhất ngay lập tức. Sau đó Firebase Auth kích hoạt `subscribeToUserAIChatSessions` để đồng bộ dữ liệu mới nhất từ Firestore. Không bị trắng trang hoặc mất lịch sử.

---

## 4. CÁC RỦI RO KỸ THUẬT NẾU CHUYỂN SANG KIẾN TRÚC V4

1. **Rủi ro Client Store vs Server Repository**:
   - Hiện tại, `executeAgentAction` trong `agentActionDispatcher.ts` thao tác trực tiếp vào Zustand Client Store (`useTravelStore.getState().addTrip`, `useTeachingScheduleStore.getState().setMyTeacher`, `useSpendingStore.getState().createExpense`).
   - Nếu chuyển ngay lập tức toàn bộ sang Server-side Tool Execution, UI trên Client sẽ không tự động cập nhật state nếu thiếu cơ chế đồng bộ hoặc Realtime Listener tương ứng.
   - *Biện pháp:* Giữ nguyên Facade và cơ chế client execution song song trong giai đoạn chuyển đổi, hoặc kích hoạt realtime sync của Zustand store.
2. **Rủi ro Admin SDK bỏ qua Security Rules**:
   - `core/firebase/admin` dùng Service Account có toàn quyền đọc/ghi. Nếu Repository ở Server không kẹp chặt điều kiện `.where('userId', '==', verifiedUid)`, nguy cơ rò rỉ hoặc ghi đè dữ liệu chéo người dùng là rất cao.
   - *Biện pháp:* `BaseAdminRepository` bắt buộc đóng gói cứng điều kiện `verifiedUid`.
3. **Rủi ro Token Expiration**:
   - Firebase ID Token của Client có hạn 1 giờ. Nếu client không tự động lấy token mới (`getIdToken(false)`), các request gọi sang `/api/ai/agent` sẽ bị 401 Unauthorized.
   - *Biện pháp:* Client helper phải luôn gọi `auth.currentUser.getIdToken()` trước mỗi request để Firebase SDK tự refresh token nếu sắp hết hạn.
4. **Rủi ro phá vỡ tính năng cũ của `GeminiAssistantModal.tsx`**:
   - Modal này dùng trực tiếp `useGeminiAI` với API route `/api/ai/gemini` cũ. Nếu xóa hoặc sửa đổi `/api/ai/gemini`, modal này sẽ bị lỗi.
   - *Biện pháp:* Tuyệt đối không xóa `/api/ai/gemini`, tạo endpoint mới `/api/ai/agent` song song.
