import {
  NocoDBColumn,
  CreateTablePayload,
  NocoDBTableResponse,
} from "../../types/nocodbTypes";

import { createTable } from "../../utils/nocodb";

async function createCompanyTable(): Promise<NocoDBTableResponse> {
  const columns: NocoDBColumn[] = [
    {
      title: "CompanyName",
      uidt: "SingleLineText",
      pv: true,
      rqd: true,
    },
    {
      title: "Website",
      uidt: "URL",
    },
    {
      title: "Industry",
      uidt: "SingleSelect",
      meta: {
        options: [
          "Technology",
          "Finance",
          "Healthcare",
          "Education",
          "Retail",
          "Manufacturing",
          "Other",
        ],
      },
    },
    {
      title: "Description",
      uidt: "LongText",
    },
  ];
  const payload: CreateTablePayload = {
    title: "Companies",
    columns: columns,
  };

  const table = await createTable("your_base_id_here", payload);
  return table;
}

// Example usage
(async () => {
  try {
    const table = await createCompanyTable();
    console.log("Created table:", table);
  } catch (error) {
    console.error("Error creating table:", error);
  }
})();
