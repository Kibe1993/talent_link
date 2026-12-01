import { countiesService } from "@/lib/server/services/counties.service";
import { json, toProblem } from "@/lib/server/errors";

export async function GET() {
  try {
    const counties = await countiesService.list();
    return json(200, counties);
  } catch (err) {
    return toProblem(err);
  }
}