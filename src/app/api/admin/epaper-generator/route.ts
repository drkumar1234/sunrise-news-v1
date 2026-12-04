import { requireAdmin, apiError, ApiError, json } from '@/lib/auth';
import { getAllData } from '@/lib/db';
import { employeeRecords } from '@/lib/employees';
import { withEmployeeAuthors } from '@/lib/employee-authors';
import { readJson } from '@/lib/validation';
import { editionSelection, editionStories, EPAPER_SHEET } from '@/lib/epaper-generator';
export const dynamic='force-dynamic';
export async function POST(request:Request){
  try{
    await requireAdmin(request);
    const input=await readJson(request,20000);
    let selection;try{selection=editionSelection(input);}catch(error){throw new ApiError(400,(error as Error).message);}
    const [database,employees]=await Promise.all([getAllData(),employeeRecords()]);
    const authors=withEmployeeAuthors(database.authors,employees);
    try{return json({stories:editionStories(database.articles,selection.ids,selection.language,authors,database.categories),date:selection.date,language:selection.language,sheet:EPAPER_SHEET});}
    catch(error){throw new ApiError(409,(error as Error).message);}
  }catch(error){return apiError(error);}
}
