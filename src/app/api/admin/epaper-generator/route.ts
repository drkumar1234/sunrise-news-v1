import { requireAdmin, apiError, ApiError, json } from '@/lib/auth';
import { getArticles, getAuthors, getCategories } from '@/lib/db';
import { readJson } from '@/lib/validation';
import { editionSelection, editionStories, EPAPER_SHEET } from '@/lib/epaper-generator';
export const dynamic='force-dynamic';
export async function POST(request:Request){
  try{
    await requireAdmin(request);
    const input=await readJson(request,20000);
    let selection;try{selection=editionSelection(input);}catch(error){throw new ApiError(400,(error as Error).message);}
    const [{articles},authors,categories]=await Promise.all([getArticles({status:'published'}),getAuthors(),getCategories()]);
    try{return json({stories:editionStories(articles,selection.ids,selection.language,authors,categories),date:selection.date,language:selection.language,sheet:EPAPER_SHEET});}
    catch(error){throw new ApiError(409,(error as Error).message);}
  }catch(error){return apiError(error);}
}
