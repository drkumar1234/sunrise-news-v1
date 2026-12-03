import { NextRequest, NextResponse } from 'next/server';
import { getSession, apiError } from '@/lib/auth';
import { getAllData } from '@/lib/db';
import { employeeRecords } from '@/lib/employees';
import { withEmployeeAuthors } from '@/lib/employee-authors';
import { readMedia } from '@/lib/media-store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest, { params }: { params: Promise<{ key: string }> }) {
  try {
    const { key } = await params;
    const admin = await getSession(request);
    const url = `/api/media/${key}`;
    if (!admin) {
      // Route handlers do not share React's render cache. Read and normalize the
      // large database once, rather than once for each public-reference check.
      const database = await getAllData();
      const articles = database.articles.filter(article => article.status === 'published');
      const today = new Date().toISOString().slice(0, 10);
      let referenced = articles.some(a => a.featuredImage === url || a.mediaUrl === url || a.attachedDocument?.url === url || a.galleryImages?.some(i => i.url === url))
        || database.adPlacements.some(a => a.isActive && a.imageUrl === url && a.startDate <= today && a.endDate >= today)
        || database.epapers.some(edition => edition.status === 'published' && edition.file.url === url);
      if (!referenced) {
        const authors = withEmployeeAuthors(database.authors, await employeeRecords());
        referenced = authors.some(author => author.avatar === url && articles.some(article => article.authorId === author.id));
      }
      if (!referenced) return new NextResponse(null, { status: 404 });
    }
    const media = await readMedia(key);
    if (!media) return new NextResponse(null, { status: 404 });
    const isImage = media.metadata.contentType.startsWith('image/');
    const inline = isImage || (media.metadata.contentType === 'application/pdf' && new URL(request.url).searchParams.get('view') === '1');
    return new NextResponse(media.data, { headers: {
      'Content-Type': media.metadata.contentType,
      'Content-Length': String(media.data.byteLength),
      'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(media.metadata.name)}`,
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cache-Control': 'private, no-store',
    } });
  } catch (error) { return apiError(error); }
}
