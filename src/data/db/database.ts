import { ASCEND_DB_NAME, AscendDatabase, createAscendDatabase } from './schema';

let activeDatabase: AscendDatabase = createAscendDatabase(ASCEND_DB_NAME);

export function getDb(): AscendDatabase {
  return activeDatabase;
}

/**
 * Allows automated tests to bind an isolated Dexie database instance without
 * leaking global state across test suites.
 */
export function setDbForTesting(dbInstance: AscendDatabase): void {
  activeDatabase = dbInstance;
}
