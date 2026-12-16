import path from "path";

/**
 * Use `/tmp/account-pulse-data` on Vercel (where `process.cwd()` is read-only)
 * and `<workspace>/.data` locally.
 */
export const DATA_DIR = process.env.VERCEL
  ? path.join("/tmp", "account-pulse-data")
  : path.join(process.cwd(), ".data");

export function dataFilePath(fileName: string): string {
  return path.join(DATA_DIR, fileName);
}
