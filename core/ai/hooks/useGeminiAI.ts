'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { gemini } from '../geminiClient';
import { BaseAIOptions, ChatMessage, ChatAttachment } from '../types';
import { toStreamingDisplayText } from '../agentActionDispatcher';

export interface UseGeminiAIOptions extends BaseAIOptions {
  initialMessages?: ChatMessage[];
}

export interface SendMessageOptions extends BaseAIOptions {
  attachments?: ChatAttachment[];
  skipAppendUserMessage?: boolean;
  customUserMessage?: ChatMessage;
  /** Hiện câu trả lời dần khi AI đang sinh (stream) */
  stream?: boolean;
}

export function useGeminiAI(defaultOptions: UseGeminiAIOptions = {}) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(
    defaultOptions.initialMessages || []
  );

  const chatMessagesRef = useRef<ChatMessage[]>(chatMessages);
  useEffect(() => {
    chatMessagesRef.current = chatMessages;
  }, [chatMessages]);

  /**
   * 1. Sinh văn bản
   */
  const generateText = useCallback(
    async (prompt: string, overrideOptions?: BaseAIOptions): Promise<string | null> => {
      setIsLoading(true);
      setError(null);
      try {
        const res = await gemini.generateText(prompt, {
          ...defaultOptions,
          ...overrideOptions,
        });

        if (res.success && res.data) {
          setResult(res.data);
          return res.data;
        } else {
          const err = res.error || 'Lỗi sinh nội dung AI.';
          setError(err);
          return null;
        }
      } catch (e: any) {
        const err = e?.message || 'Lỗi không xác định khi gọi AI.';
        setError(err);
        return null;
      } finally {
        setIsLoading(false);
      }
    },
    [defaultOptions]
  );

  /**
   * 2. Sinh dữ liệu JSON có cấu trúc
   */
  const generateJSON = useCallback(
    async <T = any>(
      prompt: string,
      schemaDescription?: string,
      overrideOptions?: BaseAIOptions
    ): Promise<T | null> => {
      setIsLoading(true);
      setError(null);
      try {
        const res = await gemini.generateJSON<T>(prompt, schemaDescription, {
          ...defaultOptions,
          ...overrideOptions,
        });

        if (res.success && res.data) {
          return res.data;
        } else {
          setError(res.error || 'Lỗi sinh dữ liệu JSON.');
          return null;
        }
      } catch (e: any) {
        setError(e?.message || 'Lỗi không xác định khi gọi AI.');
        return null;
      } finally {
        setIsLoading(false);
      }
    },
    [defaultOptions]
  );

  /**
   * 3. Gửi tin nhắn tiếp theo trong cuộc trò chuyện (Multi-turn chat)
   */
  const sendMessage = useCallback(
    async (
      userContent: string,
      overrideOptions?: SendMessageOptions
    ): Promise<string | null> => {
      const trimmed = userContent.trim();
      const attachments = overrideOptions?.attachments || [];
      if (!trimmed && attachments.length === 0) return null;

      const newUserMsg: ChatMessage = overrideOptions?.customUserMessage || {
        id: `user_${Date.now()}`,
        role: 'user',
        content: trimmed || (attachments.length > 0 ? 'Phân tích và giải thích nội dung trong tệp/hình ảnh đính kèm.' : ''),
        timestamp: new Date().toISOString(),
        attachments: attachments.length > 0 ? attachments : undefined,
      };

      const prevMessages = chatMessagesRef.current;
      let updatedHistory: ChatMessage[];

      if (overrideOptions?.skipAppendUserMessage) {
        // Tin nhắn đã được hiển thị tức thì (Optimistic UI update) ở giao diện
        const alreadyInList = prevMessages.some((m) => m.id === newUserMsg.id);
        if (alreadyInList) {
          updatedHistory = prevMessages;
        } else {
          updatedHistory = [...prevMessages, newUserMsg];
          setChatMessages(updatedHistory);
        }
      } else {
        updatedHistory = [...prevMessages, newUserMsg];
        setChatMessages(updatedHistory);
      }

      setIsLoading(true);
      setError(null);

      // Tối ưu hóa dung lượng lịch sử trước khi gửi qua API:
      // Các tin nhắn cũ trong lịch sử không cần gửi lại toàn bộ Base64 data (chỉ cần giữ ảnh ở tin nhắn mới nhất)
      const sanitizedHistory = updatedHistory.map((msg, idx) => {
        const isLatestMessage = idx === updatedHistory.length - 1;
        if (isLatestMessage || !msg.attachments || msg.attachments.length === 0) {
          return msg;
        }
        return {
          ...msg,
          attachments: msg.attachments.map((att) => ({
            ...att,
            data: '', // Không gửi lại Base64 cũ để tránh vượt 4.5MB Vercel
          })),
        };
      });

      // Tin nhắn AI tạm thời khi stream, được điền dần rồi thay bằng bản cuối
      const streamingMsgId = `model_stream_${Date.now()}`;
      let streamedText = '';
      const removeStreamingMsg = () =>
        setChatMessages((prev) => prev.filter((m) => m.id !== streamingMsgId));
      const onDelta = overrideOptions?.stream
        ? (delta: string) => {
            streamedText += delta;
            const streamingMsg: ChatMessage = {
              id: streamingMsgId,
              role: 'model',
              content: toStreamingDisplayText(streamedText),
              timestamp: new Date().toISOString(),
            };
            setChatMessages((prev) => {
              const idx = prev.findIndex((m) => m.id === streamingMsgId);
              if (idx === -1) return [...prev, streamingMsg];
              const next = prev.slice();
              next[idx] = streamingMsg;
              return next;
            });
          }
        : undefined;

      const { stream: _stream, ...chatOptions } = overrideOptions || {};

      try {
        const res = await gemini.chat(
          sanitizedHistory,
          {
            ...defaultOptions,
            ...chatOptions,
          },
          onDelta
        );

        if (res.success && res.data) {
          const newModelMsg: ChatMessage = {
            id: `model_${Date.now()}`,
            role: 'model',
            content: res.data,
            timestamp: new Date().toISOString(),
          };
          setChatMessages((prev) => [...prev.filter((m) => m.id !== streamingMsgId), newModelMsg]);
          return res.data;
        } else {
          removeStreamingMsg();
          // Lỗi từ AI: Rollback tin nhắn người dùng chưa được phản hồi để tránh làm hỏng cấu trúc luân phiên user/model
          if (overrideOptions?.skipAppendUserMessage) {
            setChatMessages((prev) => prev.filter((m) => m.id !== newUserMsg.id));
          } else {
            setChatMessages(prevMessages);
          }
          const err = res.error || 'AI không thể phản hồi.';
          setError(err);
          return null;
        }
      } catch (e: any) {
        removeStreamingMsg();
        // Rollback nếu gặp ngoại lệ mạng
        if (overrideOptions?.skipAppendUserMessage) {
          setChatMessages((prev) => prev.filter((m) => m.id !== newUserMsg.id));
        } else {
          setChatMessages(prevMessages);
        }
        const err = e?.message || 'Lỗi kết nối AI chat.';
        setError(err);
        return null;
      } finally {
        setIsLoading(false);
      }
    },
    [defaultOptions]
  );

  /**
   * Xóa lịch sử trò chuyện
   */
  const clearMessages = useCallback(() => {
    setChatMessages([]);
    setResult(null);
    setError(null);
  }, []);

  return {
    isLoading,
    error,
    result,
    chatMessages,
    generateText,
    generateJSON,
    sendMessage,
    clearMessages,
    setChatMessages,
  };
}
