import { auth } from './config';

/**
 * Header Authorization chứa Firebase ID Token của người dùng hiện tại, để gọi các API route riêng tư.
 * getIdToken() tự làm mới token khi sắp hết hạn. Trả về object rỗng nếu chưa đăng nhập
 * (server sẽ trả 401).
 */
export async function getAuthHeaders(): Promise<Record<string, string>> {
  try {
    const token = await auth?.currentUser?.getIdToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}
