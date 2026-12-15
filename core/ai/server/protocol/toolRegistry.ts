import { ServerRequestContext, VerifiedToolDefinition } from '../../types';
import { expenseRepository } from '../repositories/expenses/expenseRepository';
import { timetableRepository } from '../repositories/timetable/timetableRepository';
import { healthRepository } from '../repositories/health/healthRepository';
import { travelRepository } from '../repositories/travel/travelRepository';
import { classRepository } from '../repositories/classes/classRepository';
import { scheduleRepository } from '../repositories/schedule/scheduleRepository';

export class ToolRegistry {
  private tools: Map<string, VerifiedToolDefinition> = new Map();

  constructor() {
    this.registerDefaultTools();
  }

  register(tool: VerifiedToolDefinition): void {
    this.tools.set(tool.name, tool);
  }

  get(name: string): VerifiedToolDefinition | undefined {
    return this.tools.get(name);
  }

  getAll(): VerifiedToolDefinition[] {
    return Array.from(this.tools.values());
  }

  /**
   * Xuất danh sách công cụ sang định dạng JSON Schema của Google Gen AI Tool Calling
   */
  getFunctionDeclarations(moduleFilter?: string[]): any[] {
    const list = this.getAll().filter((t) => {
      if (!moduleFilter || moduleFilter.length === 0) return true;
      return true; // Cho phép các tool đã đăng ký
    });

    return list.map((t) => ({
      name: t.name,
      description: t.description,
      parameters: t.inputSchema,
    }));
  }

  private registerDefaultTools(): void {
    // 1. Tool Chi tiêu: Tạo khoản chi
    this.register({
      name: 'create_expense',
      description: 'Ghi nhận một khoản chi tiêu sinh hoạt (tiền xăng, ăn uống, tiền nhà, mua sắm...)',
      category: 'write',
      requiresConfirmation: false,
      inputSchema: {
        type: 'OBJECT',
        properties: {
          amount: { type: 'NUMBER', description: 'Số tiền chi tiêu (VNĐ)' },
          description: { type: 'STRING', description: 'Nội dung chi tiêu' },
          category: { type: 'STRING', description: 'Nhóm chi tiêu (food, transport, bills...)' },
          date: { type: 'STRING', description: 'Ngày chi YYYY-MM-DD' },
        },
        required: ['amount', 'description'],
      },
      execute: async (params, ctx) => {
        const amount = Number(params.amount) || 0;
        const description = String(params.description || 'Chi tiêu');
        const category = String(params.category || 'other');
        const date = String(params.date || new Date().toISOString().slice(0, 10));

        const item = await expenseRepository.create(
          {
            amount,
            description,
            category,
            date,
            type: 'expense',
            paymentMethod: 'transfer',
          } as any,
          ctx
        );

        return {
          success: true,
          message: `Đã ghi nhận khoản chi: "${description}" (${amount.toLocaleString('vi-VN')} đ) vào ngày ${date}!`,
          data: item,
        };
      },
    });

    // 2. Tool Chi tiêu: Tạo khoản thu nhập
    this.register({
      name: 'create_income',
      description: 'Ghi nhận một khoản thu nhập (lương, thưởng, tiền dạy gia sư, cổ tức...)',
      category: 'write',
      requiresConfirmation: false,
      inputSchema: {
        type: 'OBJECT',
        properties: {
          amount: { type: 'NUMBER', description: 'Số tiền thu nhập (VNĐ)' },
          description: { type: 'STRING', description: 'Nội dung thu nhập' },
          category: { type: 'STRING', description: 'Nhóm thu nhập (salary, tutoring...)' },
          date: { type: 'STRING', description: 'Ngày nhận YYYY-MM-DD' },
        },
        required: ['amount', 'description'],
      },
      execute: async (params, ctx) => {
        const amount = Number(params.amount) || 0;
        const description = String(params.description || 'Thu nhập');
        const category = String(params.category || 'salary');
        const date = String(params.date || new Date().toISOString().slice(0, 10));

        const item = await expenseRepository.create(
          {
            amount,
            description,
            category,
            date,
            type: 'income',
            paymentMethod: 'transfer',
          } as any,
          ctx
        );

        return {
          success: true,
          message: `Đã ghi nhận khoản thu: "${description}" (+${amount.toLocaleString('vi-VN')} đ) vào ngày ${date}!`,
          data: item,
        };
      },
    });

    // 3. Tool Chi tiêu: Xóa khoản chi (Destructive)
    this.register({
      name: 'delete_expense',
      description: 'Xóa một khoản chi tiêu khỏi hệ thống sổ thu chi',
      category: 'destructive',
      requiresConfirmation: true,
      inputSchema: {
        type: 'OBJECT',
        properties: {
          id: { type: 'STRING', description: 'ID của khoản chi tiêu cần xóa' },
        },
        required: ['id'],
      },
      execute: async (params, ctx) => {
        const success = await expenseRepository.delete(String(params.id), ctx);
        return {
          success,
          message: success ? `Đã xóa khoản chi tiêu thành công!` : `Không tìm thấy khoản chi để xóa.`,
        };
      },
    });

    // 4. Tool Sức khỏe: Đo chỉ số nhanh
    this.register({
      name: 'record_health_metric',
      description: 'Ghi nhận một chỉ số sinh học của người dùng (cân nặng, huyết áp, nhịp tim, đường huyết...)',
      category: 'write',
      requiresConfirmation: false,
      inputSchema: {
        type: 'OBJECT',
        properties: {
          metricName: { type: 'STRING', description: 'Tên chỉ số (Cân nặng, Huyết áp, Nhịp tim...)' },
          value: { type: 'NUMBER', description: 'Giá trị đo được' },
          unit: { type: 'STRING', description: 'Đơn vị đo (kg, mmHg, bpm...)' },
          measuredAt: { type: 'STRING', description: 'Ngày đo YYYY-MM-DD' },
          category: { type: 'STRING', description: 'Phân loại (vitals, biochemistry...)' },
        },
        required: ['metricName', 'value'],
      },
      execute: async (params, ctx) => {
        const item = await healthRepository.create(
          {
            metricName: String(params.metricName),
            metricCode: String(params.metricName).toUpperCase().slice(0, 10),
            value: Number(params.value),
            unit: String(params.unit || ''),
            measuredAt: String(params.measuredAt || new Date().toISOString().slice(0, 10)),
            category: (params.category as any) || 'vitals',
          } as any,
          ctx
        );

        return {
          success: true,
          message: `Đã ghi nhận chỉ số: ${params.metricName} = ${params.value} ${params.unit || ''}!`,
          data: item,
        };
      },
    });

    // 5. Tool Du lịch: Tạo chuyến đi
    this.register({
      name: 'create_trip',
      description: 'Tạo một kế hoạch chuyến đi hoặc kỳ nghỉ dưỡng mới',
      category: 'write',
      requiresConfirmation: false,
      inputSchema: {
        type: 'OBJECT',
        properties: {
          title: { type: 'STRING', description: 'Tên chuyến đi' },
          destination: { type: 'STRING', description: 'Điểm đến' },
          startDate: { type: 'STRING', description: 'Ngày khởi hành YYYY-MM-DD' },
          endDate: { type: 'STRING', description: 'Ngày kết thúc YYYY-MM-DD' },
          budget: { type: 'NUMBER', description: 'Ngân sách dự kiến (VNĐ)' },
        },
        required: ['title', 'destination'],
      },
      execute: async (params, ctx) => {
        const item = await travelRepository.create(
          {
            title: String(params.title),
            destination: String(params.destination),
            startDate: String(params.startDate || new Date().toISOString().slice(0, 10)),
            endDate: String(params.endDate || params.startDate || new Date().toISOString().slice(0, 10)),
            budget: Number(params.budget) || 0,
            spent: 0,
            status: 'planning',
            itinerary: [],
            checklist: [],
          } as any,
          ctx
        );

        return {
          success: true,
          message: `Đã tạo chuyến đi "${params.title}" đến ${params.destination} thành công!`,
          data: item,
        };
      },
    });

    // 6. Tool Lịch hẹn: Tạo lịch hẹn / Ca kèm 1-1
    this.register({
      name: 'create_appointment',
      description: 'Tạo một lịch hẹn hoặc ca dạy gia sư 1-1 với khách hàng / học viên',
      category: 'write',
      requiresConfirmation: false,
      inputSchema: {
        type: 'OBJECT',
        properties: {
          title: { type: 'STRING', description: 'Tiêu đề ca học / lịch hẹn' },
          customerName: { type: 'STRING', description: 'Tên học viên / khách hàng' },
          date: { type: 'STRING', description: 'Thời gian YYYY-MM-DDTHH:mm' },
          price: { type: 'NUMBER', description: 'Mức thù lao / phí (VNĐ)' },
          durationMinutes: { type: 'NUMBER', description: 'Thời lượng (phút)' },
        },
        required: ['title', 'customerName'],
      },
      execute: async (params, ctx) => {
        const item = await scheduleRepository.create(
          {
            title: String(params.title),
            customerName: String(params.customerName),
            date: String(params.date || new Date().toISOString().slice(0, 16)),
            price: Number(params.price) || 0,
            durationMinutes: Number(params.durationMinutes) || 60,
            location: 'Tại nhà',
            status: 'Đang chờ',
            isCompleted: false,
          } as any,
          ctx
        );

        return {
          success: true,
          message: `Đã tạo lịch hẹn "${params.title}" với ${params.customerName} thành công!`,
          data: item,
        };
      },
    });
  }
}

export const toolRegistry = new ToolRegistry();
