import { ServerRequestContext } from '../../types';

export interface IRepositoryAccessPolicy<T> {
  buildUserQuery(
    query: FirebaseFirestore.Query,
    context: ServerRequestContext,
  ): FirebaseFirestore.Query;

  canRead(
    document: T,
    context: ServerRequestContext,
  ): Promise<boolean>;

  canWrite(
    context: ServerRequestContext,
  ): Promise<boolean>;
}

/**
 * Standard User Ownership Policy: Tài liệu có field `userId == context.uid`
 */
export class StandardUserIdPolicy<T extends { userId?: string }>
  implements IRepositoryAccessPolicy<T>
{
  buildUserQuery(
    query: FirebaseFirestore.Query,
    context: ServerRequestContext,
  ): FirebaseFirestore.Query {
    return query.where('userId', '==', context.uid);
  }

  async canRead(document: T, context: ServerRequestContext): Promise<boolean> {
    return Boolean(document && document.userId === context.uid);
  }

  async canWrite(context: ServerRequestContext): Promise<boolean> {
    return Boolean(context && context.uid);
  }
}
