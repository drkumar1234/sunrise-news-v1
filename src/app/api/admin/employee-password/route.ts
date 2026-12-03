import { requireOwner, json, apiError } from '@/lib/auth';
import { resetEmployeePassword } from '@/lib/employees';
import { readJson, onlyKeys, string } from '@/lib/validation';
export const dynamic = 'force-dynamic';
export async function POST(request: Request) {
  try {
    await requireOwner(request);
    const input = await readJson(request, 8192);
    onlyKeys(input, ['id', 'password', 'confirmPassword']);
    const id = string(input.id, 'employee ID', 100, true);
    string(input.password, 'password', 1024, true);
    if (input.password !== input.confirmPassword) return json({ error: 'The new passwords must match.' }, 400);
    return json({ employee: await resetEmployeePassword(id, input.password as string) });
  } catch (error) { return apiError(error); }
}
