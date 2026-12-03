import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { getArticles, getCategories } from '@/lib/db';
import { EpaperGenerator } from '@/components/epaper/EpaperGenerator';
export const dynamic='force-dynamic';
export default async function GenerateEpaperPage(){
  const user=await getSession(new Request('http://cms.local/admin/epapers/generate',{headers:{cookie:(await cookies()).toString()}}));
  if(!user)redirect('/admin/login');
  const [{articles},categories]=await Promise.all([getArticles({status:'published'}),getCategories()]);
  const items=articles.map(article=>({id:article.id,headline:article.headline,headlineTe:article.headlineTe,category:categories.find(category=>category.id===article.categoryId)?.nameEn||'News',date:article.publishedAt}));
  return <EpaperGenerator items={items}/>;
}
