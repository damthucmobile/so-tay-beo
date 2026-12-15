# TASK: NÂNG CẤP SỔ TAY BÉO AI AGENT 2.0 DỰA TRÊN KIẾN TRÚC CODE HIỆN TẠI

Bạn là Senior AI Architect và Senior Next.js / TypeScript Engineer.

Tôi đang phát triển ứng dụng Sổ Tay Béo, một Personal AI Assistant sử dụng Next.js, TypeScript và Firebase Firestore.

Nhiệm vụ của bạn là nâng cấp hệ thống AI hiện tại thành Personal Context-Aware AI Agent 2.0.

ĐẶC BIỆT: Bạn phải kế thừa kiến trúc, code và nghiệp vụ hiện có. Không được xây dựng một hệ thống AI độc lập song song với hệ thống cũ.

## 1. CẤU TRÚC CODE HIỆN TẠI

Dự án đang có các khu vực sau:

### app/api/ai/gemini/
API xử lý các request liên quan đến Gemini.

### components/ai/
- AIAssistantPage.tsx
- AIFloatingButton.tsx
- GeminiAssistantModal.tsx
- MarkdownRenderer.tsx

Đây là khu vực giao diện AI.

### core/ai/
- hooks/
- agentActionDispatcher.ts
- aiChatStorageService.ts
- geminiClient.ts
- geminiServer.ts
- globalContextAggregator.ts
- index.ts
- promptTemplates.ts
- types.ts

Đây là khu vực xử lý nghiệp vụ AI hiện tại.

Ngoài ra dự án có:
- core/firebase/
- core/cloudflare/
- Các module nghiệp vụ khác trong ứng dụng.

Lưu ý: Danh sách trên chỉ phản ánh cấu trúc nhìn thấy được. Phải kiểm tra repository thực tế trước khi đưa ra kết luận.

## 2. NGUYÊN TẮC NÂNG CẤP

Bắt buộc tuân thủ:

1. Giữ nguyên hệ thống AI đang hoạt động.
2. Không tự ý xóa hoặc thay thế các file hiện tại.
3. Không tạo hệ thống mới trùng chức năng với hệ thống cũ.
4. Không thay đổi giao diện AI nếu không cần thiết.
5. Không thay đổi cấu trúc Firebase khi chưa phân tích dữ liệu hiện tại.
6. Không tự ý đổi model hoặc SDK.
7. Không hardcode danh sách module vào Agent Core.
8. Không để LLM truy cập Firestore trực tiếp.
9. Không thực hiện hành động chỉ dựa trên nội dung văn bản do LLM sinh ra.
10. Phải bảo đảm tương thích ngược với API và dữ liệu hiện tại.

Ưu tiên nâng cấp từng thành phần thay vì viết lại toàn bộ.

## 3. PHÂN TÍCH CÁC FILE HIỆN TẠI

Trước khi triển khai, hãy đọc toàn bộ nội dung các file:

- core/ai/agentActionDispatcher.ts
- core/ai/aiChatStorageService.ts
- core/ai/geminiClient.ts
- core/ai/geminiServer.ts
- core/ai/globalContextAggregator.ts
- core/ai/promptTemplates.ts
- core/ai/types.ts
- core/ai/index.ts
- Các file trong core/ai/hooks/
- Các API route trong app/api/ai/gemini/
- Các component trong components/ai/

Sau đó xác định:

1. Luồng gửi tin nhắn hiện tại.
2. Luồng xử lý Router.
3. Luồng lấy context.
4. Luồng tổng hợp dữ liệu Firebase.
5. Luồng gọi Gemini.
6. Luồng lưu conversation.
7. Luồng thực thi agent action.
8. Luồng xử lý lỗi và retry.
9. Các thành phần đang bị phụ thuộc chặt chẽ.
10. Các điểm có thể mở rộng.

Phải lập bảng mapping:

| File hiện tại | Chức năng thực tế | Giữ / Nâng cấp / Tách | Vị trí mục tiêu |
|---|---|---|---|

Không được đưa ra nhận định về chức năng của file chỉ dựa trên tên file. Phải đọc code.

## 4. KIẾN TRÚC MỤC TIÊU

Phát triển từ kiến trúc Two-Stage Agent thành:

Two-Stage Agent + Context Engine + Memory Engine + Agent Loop + Verified Action Protocol.

### 4.1. Agent Orchestrator

Tạo lớp điều phối trung tâm.

Nhiệm vụ:

- Tiếp nhận request.
- Quản lý trạng thái thực thi.
- Gọi Context Router.
- Gọi Context Engine.
- Điều phối Reasoning Agent.
- Quản lý Tool Calls.
- Quản lý Agent Loop.
- Tổng hợp kết quả.
- Xử lý timeout và lỗi.

Không đưa toàn bộ nghiệp vụ vào một file orchestrator duy nhất.

### 4.2. Context Engine

Nâng cấp globalContextAggregator.ts hiện tại.

Không được tạo một Global Context Aggregator thứ hai trùng chức năng.

Context Engine phải có khả năng:

- Phân tích module cần truy xuất.
- Lấy thông tin người dùng.
- Lấy lịch sử hội thoại liên quan.
- Truy xuất Memory.
- Truy xuất dữ liệu nghiệp vụ.
- Kết hợp dữ liệu đa module.
- Kiểm tra dữ liệu thiếu.
- Kiểm tra dữ liệu cũ.
- Kiểm tra dữ liệu mâu thuẫn.
- Gắn nguồn gốc cho từng dữ kiện.
- Tối ưu context trước khi gửi model.

Tách riêng các trách nhiệm:

- Context Router.
- Context Resolver.
- Context Builder.
- Context Validator.
- Relationship Resolver.
- Context Compressor.

### 4.3. Module Registry

Xây dựng hệ thống đăng ký module động.

Mỗi module phải khai báo:

- ID.
- Tên.
- Mô tả.
- Capabilities.
- Context Provider.
- Available Tools.
- Permissions.
- Data Sensitivity.
- Enabled Status.

Ví dụ module:

- teaching
- schedule
- finance
- health
- travel
- family
- education
- salary

Khi thêm module mới, chỉ cần đăng ký provider và capabilities tương ứng.

Không phải sửa logic lõi của Agent.

### 4.4. Memory Engine

Xây dựng:

- Short-term Memory.
- Long-term Memory.
- Working Memory.
- Task Memory.

Tận dụng aiChatStorageService.ts hiện có nếu phù hợp.

Memory phải phân biệt:

- Thông tin do người dùng xác nhận.
- Thông tin lấy từ database.
- Thông tin AI suy luận.
- Thông tin đã lỗi thời.
- Thông tin chỉ có giá trị tạm thời.

Không lưu toàn bộ hội thoại thành Memory.

Có cơ chế truy xuất Memory theo mức độ liên quan đến câu hỏi hiện tại.

### 4.5. Data Provider Registry

Mỗi module nghiệp vụ cung cấp Data Provider riêng.

Ví dụ:

- TeachingProvider.
- ScheduleProvider.
- FinanceProvider.
- HealthProvider.
- TravelProvider.
- FamilyProvider.

Provider chịu trách nhiệm truy vấn Firebase và trả dữ liệu đã chuẩn hóa.

Agent Core không được phụ thuộc trực tiếp vào cấu trúc collection của từng module.

Phải kiểm tra các collection và service hiện có trước khi triển khai Provider.

### 4.6. Context Completeness Validator

Phải xác định:

- Dữ liệu nào bắt buộc?
- Dữ liệu nào tù