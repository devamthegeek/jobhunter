// /**
//  * Shape of a table returned by NocoDB Meta API.
//  * You can extend this interface as needed.
//  */
// interface NocoDBTable {
//   id: string; // internal table id (e.g. "m7wp2q8n4d9w4kp")
//   title: string; // display name
//   name: string; // DB table name
//   type?: string;
//   [key: string]: unknown;
// }

// // Create a reusable axios instance
//

// /**
//  * List all tables in a base using Meta API
//  */
// export async function listTables(
//   limit = 100,
//   offset = 0
// ): Promise<NocoDBTable[]> {
//   const res = await noco.get(`/api/v2/meta/bases/${NOCODB_BASE_ID}/tables`, {
//     params: { limit, offset },
//   });

//   // Meta API usually returns { list: [...], pageInfo: {...} }
//   const data = res.data as { list: NocoDBTable[]; [key: string]: unknown };

//   return data.list;
// }

// // Example usage
// (async () => {
//   try {
//     const tables = await listTables();

//     console.log("Tables in base:");
//     for (const t of tables) {
//       console.log(`- ${t.title} (id: ${t.id}, name: ${t.table_name})`);
//     }
//   } catch (err: any) {
//     if (axios.isAxiosError(err)) {
//       console.error(
//         "NocoDB API error:",
//         err.response?.status,
//         err.response?.data
//       );
//     } else {
//       console.error("Unexpected error:", err);
//     }
//   }
// })();
