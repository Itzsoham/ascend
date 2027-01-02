export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export class ValidationError extends ApiError {
  constructor(message: string, details?: unknown) {
    super(400, 'VALIDATION_ERROR', message, details);
    this.name = 'ValidationError';
  }
}

export class NotFoundError extends ApiError {
  constructor(message: string) {
    super(404, 'NOT_FOUND', message);
    this.name = 'NotFoundError';
  }
}

export class ForbiddenError extends ApiError {
  constructor(message: string) {
    super(403, 'FORBIDDEN', message);
    this.name = 'ForbiddenError';
  }
}

export class ConflictError extends ApiError {
  readonly entityType: string;
  readonly entityId: string;
  readonly serverVersion: number;
  readonly serverRecord: unknown;

  constructor(
    entityType: string,
    entityId: string,
    serverVersion: number,
    serverRecord: unknown,
    message = `Version conflict on ${entityType}. Another device saved a newer version.`
  ) {
    super(409, 'VERSION_CONFLICT', message, {
      entityType,
      entityId,
      serverVersion,
      serverRecord,
    });
    this.name = 'ConflictError';
    this.entityType = entityType;
    this.entityId = entityId;
    this.serverVersion = serverVersion;
    this.serverRecord = serverRecord;
  }
}
