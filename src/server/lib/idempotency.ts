import type { CloudTxContext } from '../db/txContext';

export interface IdempotentResult<T> {
  deduplicated: boolean;
  data: T;
}

/**
 * Executes a mutation handler inside an active transaction, honoring `actionId`
 * via the `ProcessedAction` ledger table so retried client mutations never double-apply.
 */
export async function executeIdempotent<T>(
  tx: CloudTxContext,
  options: {
    actionId?: string;
    operation: string;
    getResultReference: (data: T) => string;
  },
  handler: () => Promise<T>
): Promise<IdempotentResult<T>> {
  const trimmedActionId = options.actionId?.trim();
  if (!trimmedActionId) {
    const data = await handler();
    return { deduplicated: false, data };
  }

  const existing = await tx.findProcessedAction(trimmedActionId);
  if (existing) {
    return {
      deduplicated: true,
      data: existing.resultPayload as T,
    };
  }

  const data = await handler();
  await tx.saveProcessedAction({
    actionId: trimmedActionId,
    operation: options.operation,
    resultReference: options.getResultReference(data),
    resultPayload: data,
  });

  return { deduplicated: false, data };
}
