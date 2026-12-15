# MIGRATION MAPPING: SỔ TAY BÉO PERSONAL AI AGENT
**Phiên bản:** Phase 0 Migration Mapping  
**Ngày thực hiện:** 09/11/2026  
**Mục tiêu:** Định hình lộ trình chuyển đổi từ Kiến trúc Hiện tại sang Kiến trúc V4

---

## 1. BẢNG MAPPING CHI TIẾT TỪ HỆ THỐNG HIỆN TẠI SANG HỆ THỐNG V4

Dưới đây là bảng phân loại nghiêm ngặt 4 nhóm đối soát theo yêu cầu kiến trúc:

| File / Module hiện tại | Trạng thái phân loại | Thành phần mục tiêu trong V4 | Chiến lược chuyển đổi (Migration Strategy) |
|---|---|---|---|
| `core/ai/types.ts` | **Đã tồn tại nhưng cần nâng cấp** | `core/ai/types.ts` | Giữ nguyên 100% các interface cũ (`GeminiModelId`, `ChatMessage`, `AIChatSession`, `AIResponse`). Bổ sung types cho `ServerRequestContext`, `AgentRequestScope`, `ContextFact`, `RetrievalPlanResult`, `VerifiedToolDefinition`, `ToolExecutionRecord`, `VerificationReport`. |
| `core/ai/geminiClient.ts` | **Đã tồn tại (Giữ nguyên)** | `core/ai/geminiClient.ts` | Giữ nguyên các hàm `getCustomUserApiKey`, `setCustomUserApiKey`, `getCustomUserModel`, `gemini.*`. Bổ sung truyền header `Authorization: Bearer <idToken>` khi người dùng đã đăng nhập. |
| `core/ai/geminiServer.ts` | **Đã tồn tại (Giữ nguyên)** | `core/ai/geminiServer.ts` | Giữ nguyên `executeWithModelFallback`, `generateTextServer`, `generateJsonServer`, `chatServer`, `analyzeImageServer`. Tái sử dụng làm LLM Engine cho Tool Calling Loop. |
| `core/ai/promptTemplates.ts` | **Đã tồn tại (Giữ nguyên)** | `core/ai/promptTemplates.ts` | Giữ nguyên 100% các hàm sinh prompt (`teachingScheduleAssistant`, `ocrScheduleExtract`, `lessonPlanGenerator`, `parentNotification`, `incomeSummary`). |
| `core/ai/aiChatStorageService.ts`| **Đã tồn tại (Giữ nguyên)** | `core/ai/aiChatStorageService.ts` | Giữ nguyên 100% quản lý `ai_chat_sessions`, local cache, upload Cloudflare R2 và đồng bộ đa thiết bị. |
| `components/ai/AIAssistantPage.tsx` | **Đã tồn tại (Giữ nguyên UI)** | `components/ai/AIAssistantPage.tsx` | Giữ nguyên 100% layout, giao diện, animation, markdown renderer. Chỉ nâng cấp nhẹ phương thức gửi tin nhắn để gọi endpoint `/api/ai/agent` với ID Token. |
| `components/ai/GeminiAssistantModal.tsx` | **Đã tồn tại (Giữ nguyên)** | `components/ai/GeminiAssistantModal.tsx` | Giữ nguyên 100%, tiếp tục gọi `/api/ai/gemini` cũ mà không bị ảnh hưởng. |
| `components/ai/AIFloatingButton.tsx` | **Đã tồn tại (Giữ nguyên)** | `components/ai/AIFloatingButton.tsx` | Giữ nguyên 100%. |
| `components/ai/MarkdownRenderer.tsx` | **Đã tồn tại (Giữ nguyên)** | `components/ai/MarkdownRenderer.tsx` | Giữ nguyên 100%. |
| `app/api/ai/gemini/route.ts` | **Đã tồn tại (Giữ nguyên)** | `app/api/ai/gemini/route.ts` | Giữ nguyên làm legacy endpoint cho các tính năng cũ (Modal TKB, OCR, test nhanh). |
| `core/ai/globalContextAggregator.ts` | **Đã tồn tại nhưng cần nâng cấp** | `core/ai/globalContextAggregator.ts` (Biến thành Facade) | Giữ nguyên toàn bộ export cũ (`buildSystemContextPrompt`, `routeContextWithAI`, `CONTEXT_SCOPE_OPTIONS`, `GlobalAppContextData`). Bên trong ủy quyền cho `RetrievalPlanner` và `Module Providers`. |
| `core/ai/agentActionDispatcher.ts` | **Đã tồn tại nhưng cần nâng cấp** | `core/ai/agentActionDispatcher.ts` (Biến thành Facade) | Giữ nguyên `executeAgentAction`, `extractAgentActions`, `AgentActionType`. Bên trong ủy quyền cho `LegacyActionAdapter` và `ToolRegistry`. |
| `core/ai/hooks/useGeminiAI.ts` | **Đã tồn tại nhưng cần nâng cấp** | `core/ai/hooks/useGeminiAI.ts` | Giữ nguyên API của hook (`isLoading`, `sendMessage`, `chatMessages`). Bổ sung tùy chọn gọi `/api/ai/agent` mới kèm ID Token. |
| `app/api/ai/agent/route.ts` | **Chưa tồn tại, cần xây mới** | `app/api/ai/agent/route.ts` | Endpoint chính của Agent 2.0 (Xác thực Firebase Admin ID Token, khởi tạo request scope, chạy Orchestrator). |
| `core/ai/server/repositories/*` | **Chưa tồn tại, cần xây mới** | `core/ai/server/repositories/` | `BaseAdminRepository`, `TeachingRepository`, `SpendingRepository`, `HealthRepository`, `TravelRepository`, `ClassRepository`, `ScheduleRepository`. |
| `core/ai/server/retrieval/*` | **Chưa tồn tại, cần xây mới** | `core/ai/server/retrieval/` | `RetrievalPlanner`, `ContextBudgetManager`, `ReferenceResolver`. |
| `core/ai/server/protocol/*` | **Chưa tồn tại, cần xây mới** | `core/ai/server/protocol/` | `ToolRegistry`, `ToolPolicyEngine`, `ToolExecutionEngine`, `ConfirmationService`, `LegacyActionAdapter`. |
| `core/ai/server/memory/*` | **Chưa tồn tại, cần xây mới** | `core/ai/server/memory/` | `MemoryManager`, `MemoryRepository` (cho `ai_memories`). |
| `core/ai/server/verifier/*` | **Chưa tồn tại, cần xây mới** | `core/ai/server/verifier/` | `AnswerVerifier`, `DeterministicMathEngine`. |
| `core/ai/server/orchestrator/*` | **Chưa tồn tại, cần xây mới** | `core/ai/server/orchestrator/` | `AgentOrchestrator`, `AgentResponseBuilder`. |
| `Vector Embeddings Store` | **Chưa cần thiết** | N/A | Dữ liệu cá nhân giáo viên tối ưu nhất với Firestore Index + Gemini Flash, chưa cần tốn chi phí và độ trễ của Vector DB. |
| `Multi-agent Distributed Framework` | **Chưa cần thiết** | N/A | Tránh over-engineering; Agent đơn luồng với Tool Loop có kiểm soát đã giải quyết 100% nghiệp vụ hiện tại. |
| `External Web Search Tool` | **Chưa đủ thông tin kết luận** | N/A | Sổ Tay Béo là Personal Assistant nội bộ; tính năng tìm kiếm web ngoài chưa có trong yêu cầu nghiệp vụ hiện tại. |

---

## 2. BÁO CÁO TỔNG HỢP KẾ HOẠCH CHUYỂN ĐỔI

### 2.1. Những gì có thể giữ nguyên (Zero-breaking change)
1. **Toàn bộ giao diện người dùng**: `AIAssistantPage.tsx`, `GeminiAssistantModal.tsx`, `AIFloatingButton.tsx`, `MarkdownRenderer.tsx`. Không có bất kỳ thay đổi nào làm xáo trộn trải nghiệm người dùng.
2. **Endpoint cũ**: `app/api/ai/gemini/route.ts` được giữ nguyên vẹn để bảo đảm tương thích ngược cho modal hoặc các đoạn code cũ.
3. **Quản lý lưu trữ hội thoại**: `aiChatStorageService.ts` tiếp tục quản lý sessions và đồng bộ realtime đa thiết bị như hiện tại.
4. **Google Gen AI Server Caller**: `geminiServer.ts` với cơ chế Model Fallback tự động khi gặp lỗi 429/503 tiếp tục được tái sử dụng làm LLM Caller của Agent.
5. **Prompt Templates**: `promptTemplates.ts` giữ nguyên cho các chức năng OCR và soạn giáo án.

### 2.2. Những gì cần Adapter (Cầu nối tương thích)
1. **`globalContextAggregator.ts`**:
   - Chuyển đổi thành **Facade Wrapper**.
   - Các file cũ gọi `buildSystemContextPrompt` hoặc `routeContextWithAI` vẫn chạy bình thường. Bên trong, Facade sẽ chuyển tiếp dữ liệu qua `RetrievalPlanner` mới.
2. **`agentActionDispatcher.ts`**:
   - Chuyển đổi thành **Facade Wrapper**.
   - Cung cấp `LegacyActionAdapter` để 38 action commands cũ được dịch tự động thành các `VerifiedToolDefinition` của Tool Registry mới mà không mất bất kỳ action nào.

### 2.3. Những gì cần thay đổi và xây mới
1. **Tạo API Gateway mới**: `/api/ai/agent` với xác thực Firebase Admin ID Token bắt buộc, bảo đảm 100% chỉ có người dùng đăng nhập hợp lệ mới gọi được Agent.
2. **Xây dựng Repository Layer Server-side**: `BaseAdminRepository` đóng gói cứng `.where('userId', '==', ctx.verifiedUid)` và `limit(N)` để bảo vệ dữ liệu khi dùng Admin SDK.
3. **Xây dựng Retrieval Planner & Reference Resolver**: Phân tích ngữ cảnh đa lượt, xác định Primary/Secondary modules, không đưa toàn bộ database vào prompt.
4. **Xây dựng Answer Verifier & Deterministic Math Engine**: Tính toán tiền bạc, thù lao, thống kê ngày giờ bằng TypeScript trước khi cho Gemini diễn giải.
5. **Xây dựng Tool Execution Engine với Two-Step Confirmation**: Các hành động xóa hoặc đổi chéo tiết phải tạo `operationId` và chờ người dùng bấm xác nhận trên giao diện.

### 2.4. Những rủi ro cần giải quyết trước khi triển khai Phase 1
1. **Rủi ro Private Key Firebase Admin**: Kiểm tra biến môi trường `FIREBASE_PRIVATE_KEY` và `FIREBASE_CLIENT_EMAIL` trong `.env` / `.env.local` để đảm bảo `adminApp` khởi tạo thành công ở Server.
2. **Rủi ro Đồng bộ Client State**: Khi Server thực thi write action vào Firestore, client cần có listener (`onSnapshot`) để UI cập nhật tức thì (ví dụ `useTravelStore` và `useSpendingStore` đã có sẵn listener).
3. **Rủi ro Thư viện Timezone**: Đảm bảo sử dụng hàm định dạng ngày tháng có múi giờ cố định `Asia/Ho_Chi_Minh` (UTC+7) để tránh lệch ngày khi chạy trên server Vercel (UTC+0).
