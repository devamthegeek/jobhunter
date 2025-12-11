import axios from "axios";
import * as dotenv from "dotenv";

dotenv.config();

export const NOCODB_BASE_URL = process.env.NOCODB_BASE_URL;
export const NOCODB_API_TOKEN = process.env.NOCODB_API_TOKEN;
export const NOCODB_BASE_ID = process.env.NOCODB_BASE_ID;

if (!NOCODB_BASE_URL || !NOCODB_API_TOKEN || !NOCODB_BASE_ID) {
  throw new Error(
    "Please set NOCODB_BASE_URL, NOCODB_API_TOKEN, NOCODB_BASE_ID in your environment"
  );
}

export const noco = axios.create({
  baseURL: NOCODB_BASE_URL,
  headers: {
    "xc-token": NOCODB_API_TOKEN,
    Accept: "application/json",
  },
});
