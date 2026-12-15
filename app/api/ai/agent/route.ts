import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthToken, createServerRequestContext } from '@/core/ai/server/authGuard';
import { agentOrchestrator } from '@/core/ai/server/orchestrator/agentOrchestrator';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * POST /api/ai/agent - Endpoint chính thức của Personal AI Agent 2.0
 * Yêu cầu bắt buộc xác thực Firebase ID Token ở header Authorization: Bearer <idToken>
 */
export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization');
    const authResult = await verifyAuthToken(authHeader);

    if (!authResult) {
      return NextResponse.json(
        {
          success: false,
          error: 'Yêu cầu không hợp lệ: Chưa xác thực danh tính người dùng (Thiếu hoặc sai ID Token).',
        },
        { status: 401 }
      );
    }

    const body = await req.json();
    const query = body.query || body.prompt;

    if (!query && (!body.attachments || body.attachments.length === 0)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Thiếu nội dung tin nhắn hoặc tệp đính kèm.',
        },
        { status: 400 }
      );
    }

    const context = createServerRequestContext(
      req,
      authResult.uid,
      body.sessionId,
      authResult.authTime,
      authResult.email
    );

    const result = await agentOrchestrator.processRequest(
      {
        query: query || '',
        history: body.history || body.messages || [],
        attachments: body.attachments || [],
        teacherName: body.teacherName,
        model: body.model,
      },
      context
    );

    return NextResponse.json(
      {
        success: result.success,
        data: result.content,
        actionsExecuted: result.actionsExecuted,
        clientActions: result.clientActions,
        trace: result.trace,
        error: result.error,
      },
      { status: result.success ? 200 : 500 }
    );
  } catch (err: any) {
    console.error('[API /api/ai/agent] Lỗi hệ thống:', err);
    return NextResponse.json(
      {
        success: false,
        error: 'Lỗi máy chủ nội bộ khi xử lý yêu cầu AI Agent.',
      },
      { status: 500 }
    );
  }
}
