import { packagesService } from "@/lib/server/services/packages.service";
import { json, toProblem } from "@/lib/server/errors";

export async function GET() {
  try {
    const packages = await packagesService.listActive();
    return json(200, packages);
  } catch (err) {
    return toProblem(err);
  }
}