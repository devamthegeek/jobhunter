import { noco, NOCODB_BASE_ID } from "./nocodbClient";

import {
  CreateTablePayload,
  NocoDBTableResponse,
  NocoDBColumn,
} from "../types/nocodbTypes";

const baseId = NOCODB_BASE_ID;

/**
 * Create a new table in NocoDB via Meta API
 */

export async function createTable(
  baseId: string,
  payload: CreateTablePayload
): Promise<NocoDBTableResponse> {
  // Most recent meta API – if this 404s, change v3 -> v2
  const url = `/api/v3/meta/bases/${baseId}/tables`;

  const { data } = await noco.post<NocoDBTableResponse>(url, payload);
  return data;
}
