import { getPool } from "../db";

export interface CountyRow {
  id: string;
  code: string;
  name: string;
  created_at: Date;
}

export const countiesRepository = {
  async listAll(): Promise<CountyRow[]> {
    return (await getPool()).query<CountyRow>(
      `SELECT id, code, name FROM counties ORDER BY name`,
    );
  },
};