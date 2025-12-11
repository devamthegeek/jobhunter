// nocodbTypes.ts
export type NocoDBUidt =
  | "SingleLineText"
  | "LongText"
  | "Number"
  | "Decimal"
  | "Date"
  | "DateTime"
  | "Checkbox"
  | "Email"
  | "URL"
  | "PhoneNumber"
  | "Currency"
  | "Percent"
  | "SingleSelect"
  | "MultiSelect"
  | "Attachment"
  | "JSON"
  | "Formula"
  | "Rollup"
  | "Lookup"
  | "LinkToAnotherRecord";

export interface NocoDBColumn {
  title: string;
  uidt: NocoDBUidt;
  pv?: boolean;
  rqd?: boolean;
  cdf?: string;
  meta?: Record<string, unknown>;
}

export interface CreateTablePayload {
  table_name?: string;
  title: string;
  columns: NocoDBColumn[];
}

export interface NocoDBTableResponse {
  id: string;
  title: string;
  table_name: string;
  columns: NocoDBColumn[];
}
