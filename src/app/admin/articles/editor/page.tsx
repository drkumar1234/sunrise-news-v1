'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { 
  Save, Eye, ArrowLeft, History as HistoryIcon, Check, 
  Sparkles, ShieldCheck, Image as ImageIcon, RotateCcw,
  FileText, Upload, Download, Trash2, Camera, Paperclip,
  CheckCircle2, AlertCircle, FileCheck
} from 'lucide-react';
import { Category, Tag, Author, Article, ArticleStatus, Language, ArticleRevision } from '@/types';
import { adminRequest } from '@/lib/admin-client';
import { storyTextStyle, type StoryTypography } from '@/lib/story-typography';
import { StoryDesignControls } from '@/components/article/StoryDesignControls';
import { StoryBodyText } from '@/components/article/StoryBodyText';
import { FixedPhotoFrame } from '@/components/article/FixedPhotoFrame';
import { PHOTO_LAYOUTS, fixedPhotoCount, type PhotoLayout } from '@/lib/photo-layout';
import { slugifyHeadline } from '@/lib/article-slug';

import { DEFAULT_HEADLINE_STYLE, headlineCSS, headlineHighlightCSS, type HeadlineStyle } from '@/lib/headline-style';
import { HeadlineStyleControls } from '@/components/admin/HeadlineStyleControls';
import { Suspense } from 'react';

function ArticleEditorContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get('id');
  const savedArticleId = useRef<string | null>(editId);
  const saveInFlight = useRef(false);

  const [categories, setCategories] = useState<Category[]>([]);
  const [tagsList, setTagsList] = useState<Tag[]>([]);
  const [authors, setAuthors] = useState<Author[]>([]);
  const [revisions, setRevisions] = useState<ArticleRevision[]>([]);
  const [revisionsOpen, setRevisionsOpen] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [catalogReady, setCatalogReady] = useState(false);
  const [articleReady, setArticleReady] = useState(!editId);
  const [loadError, setLoadError] = useState('');

  // Document Upload & Attachment State
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [attachedDocument, setAttachedDocument] = useState<{
    name: string;
    url: string;
    size: string;
    type: 'pdf' | 'docx' | 'doc' | 'other';
  } | null>(null);
  const [docUploadSuccess, setDocUploadSuccess] = useState<string | null>(null);

  // Photo Upload State
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoLayout, setPhotoLayout] = useState<PhotoLayout>('magazine');

  // Form State
  const [typography, setTypography] = useState<StoryTypography>({});
  const [headline, setHeadline] = useState('');
  const [headlineTe, setHeadlineTe] = useState('');
  const [headlineTeStyle, setHeadlineTeStyle] = useState<HeadlineStyle>(DEFAULT_HEADLINE_STYLE);
  const [slug, setSlug] = useState('');
  const [manualSlug, setManualSlug] = useState(false);
  const [summary, setSummary] = useState('');
  const [summaryTe, setSummaryTe] = useState('');
  const [body, setBody] = useState('');
  const [bodyTe, setBodyTe] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [subcategoryId, setSubcategoryId] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [newTagInput, setNewTagInput] = useState('');
  const [authorId, setAuthorId] = useState('');
  const [location, setLocation] = useState('Amaravati');
  const [locationTe, setLocationTe] = useState('అమరావతి');
  const [language, setLanguage] = useState<Language>('te');
  const [status, setStatus] = useState<ArticleStatus>('draft');
  const [featuredImage, setFeaturedImage] = useState('https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=1200&auto=format&fit=crop&q=80');
  const [imageCaption, setImageCaption] = useState('');
  const [imageCredit, setImageCredit] = useState('Sunrise News');
  const [isBreaking, setIsBreaking] = useState(false);
  const [isLeadStory, setIsLeadStory] = useState(false);
  const [internalNotes, setInternalNotes] = useState('');
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');
  const [storyFormat, setStoryFormat] = useState<NonNullable<Article['format']>>('article');
  const [mediaUrl, setMediaUrl] = useState('');
  const [isEditorPick, setIsEditorPick] = useState(false);
  const [isTrending, setIsTrending] = useState(false);
  const [galleryImages, setGalleryImages] = useState<NonNullable<Article['galleryImages']>>([]);
  const frameSlots = fixedPhotoCount(photoLayout);
  const framePhotos = [{ url: featuredImage, caption: imageCaption, credit: imageCredit }, ...galleryImages].filter(photo => photo.url);
  const [uploadingGallery, setUploadingGallery] = useState(false);
  const [canonicalUrl, setCanonicalUrl] = useState('');

  // Fact check toggle
  const [isFactCheck, setIsFactCheck] = useState(false);
  const [claim, setClaim] = useState('');
  const [claimTe, setClaimTe] = useState('');
  const [claimedBy, setClaimedBy] = useState('');
  const [verdict, setVerdict] = useState<'True' | 'Mostly True' | 'False' | 'Misleading' | 'Unproven'>('False');
  const [evidenceSummary, setEvidenceSummary] = useState('');
  const [evidenceSummaryTe, setEvidenceSummaryTe] = useState('');
  const [factOriginUrl, setFactOriginUrl] = useState('');
  const [factReviewDate, setFactReviewDate] = useState(new Date().toISOString().slice(0, 10));

  // Auto-slug generator supporting English and Telugu Unicode
  const generateSlug = (text: string) => {
    return slugifyHeadline(text) || `story-${crypto.randomUUID()}`;
  };

  const handleHeadlineChange = (val: string) => {
    setHeadline(val);
    if (!manualSlug && !editId) {
      setSlug(generateSlug(val || headlineTe));
    }
  };

  const handleHeadlineTeChange = (val: string) => {
    setHeadlineTe(val);
    if (!manualSlug && !editId && !headline) {
      setSlug(generateSlug(val));
    }
  };

  // Load existing article if editing
  useEffect(() => {
    savedArticleId.current = editId;
    setCatalogReady(false);
    setArticleReady(!editId);
    setAuthorId('');
    setLoadError('');
    const catalogRequest = adminRequest('/api/catalog');
    catalogRequest.then(data => {
      setCategories(data.categories);
      setTagsList(data.tags);
      setAuthors(data.authors);
      setCatalogReady(true);
      if (!editId) {
        setCategoryId(data.categories[0]?.id || '');
      }
    }).catch(error => setLoadError(error.message));

    if (editId) {
      Promise.all([catalogRequest, adminRequest(`/api/articles/${editId}`)])
        .then(([catalog, data]) => {
          if (data.article) {
            const a = data.article;
            setHeadline(a.headline || '');
            setHeadlineTe(a.headlineTe || '');
            setHeadlineTeStyle(a.headlineTeStyle || DEFAULT_HEADLINE_STYLE);
            setSlug(a.slug || '');
            setManualSlug(true);
            setSummary(a.summary || '');
            setSummaryTe(a.summaryTe || '');
            setTypography(a.typography || {});
            setBody(a.body || '');
            setBodyTe(a.bodyTe || '');
            setCategoryId(a.categoryId || '');
            setSubcategoryId(a.subcategoryId || '');
            setSelectedTags(a.tags || []);
            setAuthorId(catalog.authors.some((author: Author) => author.id === a.authorId) ? a.authorId : '');
            setLocation(a.location || 'Amaravati');
            setLocationTe(a.locationTe || 'అమరావతి');
            setLanguage(a.language || 'en');
            setStatus(a.status || 'draft');
            setFeaturedImage(a.featuredImage || '');
            setPhotoLayout(a.photoLayout || 'magazine');
            setImageCaption(a.imageCaption || '');
            setImageCredit(a.imageCredit || 'Sunrise News');
            setIsBreaking(!!a.isBreaking);
            setIsLeadStory(!!a.isLeadStory);
            setInternalNotes(a.internalNotes || '');
            setSeoTitle(a.seoTitle || '');
            setSeoDescription(a.seoDescription || '');
            setStoryFormat(a.format || 'article');
            setMediaUrl(a.mediaUrl || '');
            setIsEditorPick(!!a.isEditorPick);
            setIsTrending(!!a.isTrending);
            setGalleryImages(a.galleryImages || []);
            setCanonicalUrl(a.canonicalUrl || '');

            if (a.attachedDocument) {
              setAttachedDocument(a.attachedDocument);
            }

            if (a.factCheck) {
              setIsFactCheck(true);
              setClaim(a.factCheck.claim || '');
              setClaimTe(a.factCheck.claimTe || '');
              setClaimedBy(a.factCheck.claimedBy || '');
              setVerdict(a.factCheck.verdict || 'False');
              setEvidenceSummary(a.factCheck.evidenceSummary || '');
              setEvidenceSummaryTe(a.factCheck.evidenceSummaryTe || '');
              setFactOriginUrl(a.factCheck.originUrl || '');
              setFactReviewDate(a.factCheck.reviewDate || new Date().toISOString().slice(0, 10));
            }

            // Load revisions
            if (data.revisions) {
              setRevisions(data.revisions);
            }
            setArticleReady(true);
          }
        })
        .catch(error => setLoadError(error.message));
    }
  }, [editId]);

  // Document upload handler (.docx, .pdf, .txt, .md)
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) { alert('Choose a file smaller than 4 MB.'); return; }

    setUploadingDoc(true);
    setDocUploadSuccess(null);

    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch('/api/admin/upload-doc', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to parse file');

      // Populate form fields based on detected language
      if (data.isTelugu) {
        if (data.title) setHeadlineTe(data.title);
        if (data.summary) setSummaryTe(data.summary);
        if (data.body) setBodyTe(data.body);
        setLanguage('te');
        if (!headline) setHeadline(data.title);
        if (!summary) setSummary(data.summary);
        if (!body) setBody(data.body);
        if (!slug || !manualSlug) {
          setSlug(data.suggestedSlug || generateSlug(data.title));
        }
      } else {
        if (data.title) {
          setHeadline(data.title);
          if (!manualSlug) setSlug(data.suggestedSlug || generateSlug(data.title));
        }
        if (data.summary) setSummary(data.summary);
        if (!body) setBody(data.body);
      }

      if (data.detectedLocation) {
        setLocationTe(data.detectedLocation);
      }

      if (data.file) {
        setAttachedDocument(data.file);
      }

      setDocUploadSuccess(data.warning || `Text extracted from "${file.name}". Review the story before publishing.`);
    } catch (err: any) {
      alert(`Document upload error: ${err.message}`);
    } finally {
      setUploadingDoc(false);
    }
  };

  // Device Photo upload handler
  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) { alert('Choose an image smaller than 4 MB.'); return; }

    setUploadingPhoto(true);
    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch('/api/admin/upload-doc', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to upload photo.');
      if (data.imageUrl) {
        setFeaturedImage(data.imageUrl);
        setToastMessage('Photo uploaded and set as featured image!');
        setTimeout(() => setToastMessage(''), 2500);
      }
    } catch (err) {
      alert('Failed to upload photo');
    } finally {
      setUploadingPhoto(false);
    }
  };

  // Visual formatting toolbar insertion
  const handleGalleryUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;
    if (files.some(file => file.size > 4 * 1024 * 1024)) { setErrorMessage('Each image must be smaller than 4 MB.'); event.target.value = ''; return; }
    if (galleryImages.length + files.length > 30) { setErrorMessage('A gallery can contain up to 30 images.'); event.target.value = ''; return; }
    setUploadingGallery(true);
    setErrorMessage('');
    try {
      const uploaded = await Promise.all(files.map(async file => {
        const data = new FormData();
        data.append('file', file);
        const result = await adminRequest('/api/admin/upload-doc', { method: 'POST', body: data });
        if (!result.imageUrl) throw new Error(`Unable to upload ${file.name}.`);
        return { url: result.imageUrl, caption: '', credit: 'Sunrise News' };
      }));
      setGalleryImages(images => [...images, ...uploaded]);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to upload gallery images.');
    } finally {
      setUploadingGallery(false);
      event.target.value = '';
    }
  };

  const insertFormat = (tag: 'h2' | 'h3' | 'bold' | 'italic' | 'quote' | 'bullet' | 'telugu-date', isTe: boolean = false) => {
    const targetSetter = isTe ? setBodyTe : setBody;
    const currentVal = isTe ? bodyTe : body;

    let snippet = '';
    if (tag === 'h2') snippet = '\n\n## Subheading Title\n';
    if (tag === 'h3') snippet = '\n\n### Section Details\n';
    if (tag === 'bold') snippet = ' **Important Note** ';
    if (tag === 'italic') snippet = ' *key insight* ';
    if (tag === 'quote') snippet = '\n\n> "Official quotation or public statement."\n';
    if (tag === 'bullet') snippet = '\n* Key fact 1\n* Key fact 2\n* Key fact 3\n';
    if (tag === 'telugu-date') {
      const today = new Date().toLocaleDateString('te-IN', { dateStyle: 'full' });
      snippet = `\n**అమరావతి (${today}):** `;
    }

    targetSetter(currentVal + snippet);
  };

  // Tag helper with canonical alias mapping
  const addTag = (rawTag: string) => {
    const clean = slugifyHeadline(rawTag);
    if (!clean) return;

    const matchedTag = tagsList.find(t => 
      t.slug === clean || t.aliases.some(alias => slugifyHeadline(alias) === clean)
    );

    const canonical = matchedTag ? (matchedTag.canonicalSlug || matchedTag.slug) : clean;

    if (!selectedTags.includes(canonical)) {
      setSelectedTags([...selectedTags, canonical]);
    }
    setNewTagInput('');
  };

  const removeTag = (tagSlug: string) => {
    setSelectedTags(selectedTags.filter(t => t !== tagSlug));
  };

  const handleSubmit = async (e?: React.FormEvent, forceStatus?: ArticleStatus) => {
    if (e) e.preventDefault();
    if (!catalogReady || !articleReady || saveInFlight.current) return;
    if (!(headline.trim() || headlineTe.trim()) || !(summaryTe.trim() || body.trim() || bodyTe.trim())) {
      setErrorMessage('Add a Telugu headline and Telugu summary before saving.');
      return;
    }
    if (!authors.some(author => author.id === authorId)) {
      setErrorMessage('Select an author for this article before saving or publishing.');
      return;
    }
    saveInFlight.current = true;
    setSaving(true);
    setErrorMessage('');

    const activeStatus = forceStatus || status;

    const cleanHeadline = headline.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
    const cleanHeadlineTe = headlineTe.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
    const finalHeadline = cleanHeadlineTe || cleanHeadline || 'Breaking News Story';
    const finalHeadlineTe = cleanHeadlineTe || cleanHeadline || 'తాజా వార్త';

    const cleanSummary = summary.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
    const cleanSummaryTe = summaryTe.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
    const finalSummary = cleanSummaryTe || cleanSummary || finalHeadline;
    const finalSummaryTe = cleanSummaryTe || cleanSummary || finalHeadlineTe;

    const cleanBody = body.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
    const cleanBodyTe = bodyTe.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
    const finalBody = cleanBody || cleanBodyTe || finalSummary;
    const finalBodyTe = cleanBodyTe || cleanBody || finalSummaryTe;

    const rawSlug = (slug || '').replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
    const finalSlug = rawSlug || generateSlug(finalHeadline || finalHeadlineTe);

    const payload = {
      typography,
      headline: finalHeadline,
      headlineTe: finalHeadlineTe,
      headlineTeStyle,
      slug: finalSlug,
      autoSlug: !manualSlug,
      summary: finalSummary,
      summaryTe: finalSummaryTe,
      body: finalBody,
      bodyTe: finalBodyTe,
      categoryId: categoryId || categories[0]?.id || 'cat-ap',
      subcategoryId,
      tags: selectedTags,
      authorId,
      location: location || 'Amaravati',
      locationTe: locationTe || 'అమరావతి',
      language,
      status: activeStatus,
      featuredImage,
      photoLayout,
      imageCaption,
      imageCredit,
      isBreaking,
      isLeadStory,
      isEditorPick,
      isTrending,
      internalNotes,
      seoTitle: seoTitle || finalHeadline,
      seoDescription: seoDescription || finalSummary,
      canonicalUrl,
      galleryImages,
      attachedDocument: attachedDocument || null,
      format: isFactCheck ? 'fact-check' : storyFormat,
      mediaUrl,
      factCheck: isFactCheck ? {
        claim,
        claimTe,
        claimedBy,
        verdict,
        verdictTe: { True: 'నిజం', 'Mostly True': 'ఎక్కువగా నిజం', False: 'అబద్ధం', Misleading: 'తప్పుదోవ పట్టించేది', Unproven: 'రుజువు కాలేదు' }[verdict],
        evidenceSummary,
        evidenceSummaryTe,
        originUrl: factOriginUrl,
        reviewDate: factReviewDate,
      } : null,
    };

    try {
      const currentId = savedArticleId.current;
      const url = currentId ? `/api/articles/${currentId}` : '/api/articles';
      const method = currentId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const responseData = await res.json();
        const savedArt = responseData.article;
        if (!savedArt?.id) throw new Error('The server did not confirm the saved article.');
        savedArticleId.current = savedArt.id;
        setSlug(savedArt.slug);
        setManualSlug(true);
        setStatus(savedArt.status);
        const targetSlug = savedArt?.slug || finalSlug;
        const targetLang = savedArt?.language || language || 'te';

        setToastMessage(
          activeStatus === 'published' 
            ? '🎉 Article published live on website! Redirecting to live story...' 
            : `Article saved with status: ${activeStatus}.`
        );
        setTimeout(() => {
          if (activeStatus === 'published') {
            router.push(`/${targetLang}/article/${encodeURIComponent(targetSlug)}`);
          } else {
            router.push('/admin/articles');
          }
        }, 1200);
      } else {
        const errData = await res.json().catch(() => ({}));
        setErrorMessage(`Failed to save article: ${errData.error || 'Server error'}`);
      }
    } catch (err: any) {
      console.error(err);
      setErrorMessage('Error saving article. Please check inputs.');
    } finally {
      saveInFlight.current = false;
      setSaving(false);
    }
  };

  // Restore revision handler
  const handleRestoreRevision = async (rev: ArticleRevision) => {
    if (!confirm(`Restore content from Version ${rev.version}? Current unsaved text will be replaced.`)) return;
    try {
    const data = await adminRequest(`/api/articles/${editId}/restore`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ revisionId: rev.id }) });
    setHeadline(data.article.headline);
    setSummary(data.article.summary);
    setTypography(data.article.typography || {});
    setBody(data.article.body);
    setHeadlineTe(data.article.headlineTe || '');
    setHeadlineTeStyle(data.article.headlineTeStyle || DEFAULT_HEADLINE_STYLE);
    setSummaryTe(data.article.summaryTe || '');
    setBodyTe(data.article.bodyTe || '');
    setRevisions(data.revisions || []);
    setRevisionsOpen(false);
    setToastMessage(`Restored to Version ${rev.version}`);
    setTimeout(() => setToastMessage(''), 2500);
    } catch (error) { setErrorMessage(error instanceof Error ? error.message : 'Unable to restore revision.'); }
  };

  if (!catalogReady || !articleReady) return <div className="bg-white p-8 rounded-xl">{loadError ? <p role="alert" className="text-red-700">{loadError} Refresh this page to retry.</p> : <p>Loading article editor…</p>}</div>;

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-20">
      {/* Editor Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/articles"
            className="p-2 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <span>{editId ? 'Edit News Article' : 'Code-Free News Studio'}</span>
              <span className="px-2 py-0.5 rounded text-[10px] bg-red-100 text-red-800 font-bold uppercase">
                Writing & Uploads
              </span>
            </h1>
            <span className="text-xs text-slate-500">
              Bilingual Telugu & English Newsroom • MS Word & PDF Integration
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {editId && (
            <button
              type="button"
              onClick={() => setRevisionsOpen(!revisionsOpen)}
              className="px-3 py-1.5 bg-white border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-50 flex items-center gap-1.5"
            >
              <HistoryIcon className="w-3.5 h-3.5 text-brand-orange" />
              <span>History ({revisions.length})</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setPreviewMode(!previewMode)}
            className="px-3 py-1.5 bg-white border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-50 flex items-center gap-1.5"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{previewMode ? 'Exit Preview' : 'Live Preview'}</span>
          </button>

          {/* 1-Click Save Draft */}
          <button
            type="button"
            onClick={(e) => handleSubmit(e)}
            disabled={saving}
            className="px-4 py-1.5 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-bold transition-colors shadow flex items-center gap-1.5 disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save {status === 'published' ? 'Changes' : status.charAt(0).toUpperCase() + status.slice(1)}</span>
          </button>

          {/* 1-Click Publish Live */}
          <button
            type="button"
            onClick={(e) => handleSubmit(e, 'published')}
            disabled={saving}
            className="px-5 py-1.5 bg-[#990000] hover:bg-[#800000] text-white rounded-lg text-xs font-bold transition-colors shadow flex items-center gap-1.5 disabled:opacity-50"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-white" />
            <span>{saving ? 'Publishing...' : 'Publish Live Now'}</span>
          </button>
        </div>
      </div>

      {errorMessage && <p role="alert" className="p-3 bg-red-50 text-red-800 rounded-lg">{errorMessage}</p>}
      {toastMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-800 rounded-lg text-xs font-semibold flex items-center gap-2 shadow-sm animate-fadeIn">
          <Check className="w-4 h-4 text-emerald-600" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Main Grid: Left 8 Cols (Content & Document Uploader) + Right 4 Cols (Settings) */}
      <form onSubmit={(e) => handleSubmit(e)} className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* LEFT COLUMN: EDITORIAL CONTENT & DOCUMENT IMPORTER */}
        <div className="lg:col-span-8 space-y-6">

          {/* 1. CODE-FREE MS WORD & PDF UPLOADER BOX */}
          <div className="bg-gradient-to-r from-red-50 via-amber-50 to-orange-50 p-6 rounded-2xl border-2 border-dashed border-red-300 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-[#990000] text-white flex items-center justify-center shadow-md flex-shrink-0">
                  <FileText className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm sm:text-base text-slate-900 flex items-center gap-2">
                    <span>Upload Everyday Document (MS Word / PDF)</span>
                    <span className="px-2 py-0.5 rounded text-[10px] bg-red-700 text-white font-bold uppercase">
                      Code-Free
                    </span>
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Upload .docx, .pdf, .txt, or .md files up to 4 MB. Review extracted text; scanned PDFs may require manual transcription.
                  </p>
                </div>
              </div>

              {/* Upload Action Button */}
              <label className="cursor-pointer px-5 py-2.5 bg-[#990000] hover:bg-[#800000] text-white rounded-xl text-xs font-bold transition-all shadow flex items-center gap-2 flex-shrink-0 active:scale-95">
                <Upload className="w-4 h-4" />
                <span>{uploadingDoc ? 'Extracting Text...' : 'Choose Word / PDF File'}</span>
                <input
                  type="file"
                  accept=".docx,.pdf,.txt,.md"
                  disabled={uploadingDoc}
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            {/* Extracted success notification */}
            {docUploadSuccess && (
              <div className="p-3 bg-emerald-100/80 border border-emerald-300 text-emerald-900 rounded-xl text-xs font-medium flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 flex-shrink-0" />
                <span>{docUploadSuccess}</span>
              </div>
            )}

            {/* Attached document badge */}
            {attachedDocument && (
              <div className="p-3.5 bg-white rounded-xl border border-slate-200 flex items-center justify-between shadow-sm">
                <div className="flex items-center gap-3">
                  <span className="px-2.5 py-1 bg-red-100 text-red-800 text-[10px] font-black rounded uppercase">
                    {attachedDocument.type.toUpperCase()}
                  </span>
                  <div>
                    <span className="text-xs font-bold text-slate-900 block">
                      {attachedDocument.name}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {attachedDocument.size} • Attached for public reader download
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <a
                    href={attachedDocument.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 text-xs flex items-center gap-1 font-semibold"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Preview</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setAttachedDocument(null)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                    title="Remove attachment"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>

          <StoryDesignControls value={typography} onChange={setTypography} preview={{headline:language==='te'?headlineTe||headline:headline||headlineTe,summary:language==='te'?summaryTe||summary:summary||summaryTe}}/>

          {previewMode && <section aria-label="Story design preview" className="bg-white border rounded-xl p-6" lang={language}>
            <h2 className="text-xs font-bold text-slate-500 uppercase mb-5">Published story preview</h2>
            <div data-testid="story-design-preview">
              <h1 className="text-4xl font-black mb-4 whitespace-pre-wrap" style={{...(language === 'te' ? headlineCSS(headlineTeStyle) : {}),...storyTextStyle(typography.headline)}}><span style={language === 'te' && !typography.headline?.shape ? headlineHighlightCSS(headlineTeStyle) : undefined}>{language === 'te' ? headlineTe || headline : headline || headlineTe}</span></h1>
              {(language === 'te' ? summaryTe || summary : summary || summaryTe).trim() && (typography.summary?.shape || (language === 'te' ? summaryTe || summary : summary || summaryTe).trim() !== (language === 'te' ? bodyTe || body || summaryTe || summary : body || bodyTe || summary || summaryTe).trim()) && <p className="mb-5" style={storyTextStyle(typography.summary)}>{language === 'te' ? summaryTe || summary : summary || summaryTe}</p>}
              {frameSlots > 0 && framePhotos.length > 0 && (
                <div className="mb-5"><FixedPhotoFrame photos={framePhotos} slots={frameSlots} /></div>
              )}
              <StoryBodyText text={language === 'te' ? bodyTe || body || summaryTe || summary : body || bodyTe || summary || summaryTe} design={typography.body}/>
            </div>
          </section>}
          {/* 2. HEADLINES (Bilingual) */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">


            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Telugu Headline (తెలుగు శీర్షిక):
              </label>
              <input
                type="text"
                lang="te"
                aria-label="Telugu headline"
                style={{ ...headlineCSS(headlineTeStyle), ...storyTextStyle(typography.headline) }}
                value={headlineTe}
                onChange={(e) => handleHeadlineTeChange(e.target.value)}
                placeholder="ప్రామాణిక పత్రికా భాషలో తెలుగు శీర్షిక..."
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-base font-bold text-slate-900 font-telugu bg-white"
              />
              <details className="mt-3"><summary className="cursor-pointer text-sm text-slate-600">Headline highlight & effects</summary><HeadlineStyleControls value={headlineTeStyle} onChange={setHeadlineTeStyle} headline={headlineTe} /></details>
            </div>

            {/* Permanent Slug Field */}
            <div>
              <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1 flex items-center justify-between">
                <span>Canonical URL Slug:</span>
                <button
                  type="button"
                  onClick={() => {
                    if (manualSlug) setSlug(generateSlug(headline || headlineTe));
                    setManualSlug(!manualSlug);
                  }}
                  className="text-brand-orange hover:underline text-[10px]"
                >
                  {manualSlug ? 'Auto-generate from title' : 'Customize manually'}
                </button>
              </label>
              <div className="flex items-center">
                <span className="px-3 py-2 bg-slate-100 border border-r-0 border-slate-300 rounded-l-lg text-xs font-mono text-slate-500">
                  /{language}/article/
                </span>
                <input
                  type="text"
                  aria-label="Article URL slug"
                  value={slug}
                  onChange={(e) => {
                    setSlug(e.target.value);
                    setManualSlug(true);
                  }}
                  className="flex-1 px-3 py-2 border border-slate-300 rounded-r-lg text-xs font-mono text-slate-700 bg-white"
                />
              </div>
            </div>
          </div>

          {/* 3. SUMMARIES / LEAD PARAGRAPHS */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">


            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Telugu Summary (తెలుగు సారాంశం):
              </label>
              <textarea
                rows={8}
                lang="te"
                aria-label="Telugu Summary (తెలుగు సారాంశం)"
                value={summaryTe}
                    style={storyTextStyle(typography.body)}
                onChange={(e) => setSummaryTe(e.target.value)}
                placeholder="కథనం ప్రధాన సారాంశం తెలుగులో..."
                className="w-full p-3 border border-slate-300 rounded-lg text-sm font-telugu bg-white"
              />
            </div>
          </div>

          {/* 4. ARTICLE BODY (Visual Toolbar + Rich Text) */}
          <details className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
            <summary className="cursor-pointer font-bold text-sm text-slate-700">Additional article body (optional)</summary>
            <div className="flex items-center justify-between border-b pb-2">
              <label className="block text-xs font-bold text-slate-700 uppercase">
                Article Body (Rich Formatting): <span className="text-red-500">*</span>
              </label>
              <span className="text-[11px] text-slate-400">
                Use toolbar below to format without writing any code
              </span>
            </div>

            {/* Code-Free Visual Formatting Toolbar */}
            <div className="flex flex-wrap items-center gap-1.5 p-2 bg-slate-100/80 border border-slate-200 rounded-lg text-xs">
              <span className="text-[11px] font-bold text-slate-500 px-1">Quick Tools:</span>
              <button
                type="button"
                onClick={() => insertFormat('h2')}
                className="px-2 py-1 bg-white hover:bg-slate-200 text-slate-800 font-bold rounded border border-slate-200 text-xs"
                title="Heading 2 (విభాగం)"
              >
                H2
              </button>
              <button
                type="button"
                onClick={() => insertFormat('h3')}
                className="px-2 py-1 bg-white hover:bg-slate-200 text-slate-800 font-bold rounded border border-slate-200 text-xs"
                title="Heading 3 (ఉప శీర్షిక)"
              >
                H3
              </button>
              <button
                type="button"
                onClick={() => insertFormat('bold')}
                className="px-2.5 py-1 bg-white hover:bg-slate-200 text-slate-800 font-black rounded border border-slate-200 text-xs"
                title="Bold (బోల్డ్)"
              >
                B
              </button>
              <button
                type="button"
                onClick={() => insertFormat('italic')}
                className="px-2.5 py-1 bg-white hover:bg-slate-200 text-slate-800 italic font-serif rounded border border-slate-200 text-xs"
                title="Italic (ఇటాలిక్)"
              >
                I
              </button>
              <button
                type="button"
                onClick={() => insertFormat('quote')}
                className="px-2 py-1 bg-white hover:bg-slate-200 text-slate-800 rounded border border-slate-200 text-xs"
                title="Quote Box (ప్రముఖుల వ్యాఖ్య)"
              >
                &ldquo; Quote &rdquo;
              </button>
              <button
                type="button"
                onClick={() => insertFormat('bullet')}
                className="px-2 py-1 bg-white hover:bg-slate-200 text-slate-800 rounded border border-slate-200 text-xs"
                title="Bullet Points (ముఖ్యాంశాలు)"
              >
                • List
              </button>
              <button
                type="button"
                onClick={() => insertFormat('telugu-date', true)}
                className="px-2.5 py-1 bg-amber-100 hover:bg-amber-200 text-amber-900 font-semibold rounded border border-amber-300 text-xs ml-auto"
                title="Insert Telugu Dateline (అమరావతి)"
              >
                📅 అమరావతి డేట్‌లైన్
              </button>
            </div>


              <div className="space-y-4">
                <div>
                  <span className="text-[11px] font-bold text-slate-600 block mb-1">English Body:</span>
                  <textarea
                    rows={12}
                    value={body}
                    style={storyTextStyle(typography.body)}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder="Write or paste your comprehensive news article content..."
                    className="w-full p-3 border border-slate-300 rounded-lg text-sm font-sans bg-white leading-relaxed"
                  />
                </div>

                <div>
                  <span className="text-[11px] font-bold text-slate-600 block mb-1">Telugu Body (తెలుగు పాఠం):</span>
                  <textarea
                    rows={8}
                    value={bodyTe}
                    style={storyTextStyle(typography.body)}
                    onChange={(e) => setBodyTe(e.target.value)}
                    placeholder="తెలుగు పాఠం ఇక్కడ రాయండి..."
                    className="w-full p-3 border border-slate-300 rounded-lg text-sm font-telugu bg-white leading-relaxed"
                  />
                </div>
              </div>

          </details>

          {/* 5. FACT-CHECK SECTION (Optional) */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isFactCheck}
                  onChange={(e) => { setIsFactCheck(e.target.checked); if (!e.target.checked && storyFormat === 'fact-check') setStoryFormat('article'); }}
                  className="h-4 w-4 text-brand-orange rounded"
                />
                <span className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-brand-orange" />
                  <span>Mark as Official Fact-Check Story</span>
                </span>
              </label>
            </div>

            {isFactCheck && (
              <div className="space-y-3 pt-3 border-t border-slate-100 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">Claim Under Review:</label>
                  <input
                    type="text"
                    value={claim}
                    onChange={(e) => setClaim(e.target.value)}
                    placeholder="Viral claim being verified..."
                    className="w-full p-2 border rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 uppercase mb-1">Claimed By:</label>
                    <input
                      type="text"
                      value={claimedBy}
                      onChange={(e) => setClaimedBy(e.target.value)}
                      placeholder="e.g. Social media forwards"
                      className="w-full p-2 border rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 uppercase mb-1">Verdict:</label>
                    <select
                      value={verdict}
                      onChange={(e: any) => setVerdict(e.target.value)}
                      className="w-full p-2 border rounded-lg bg-white"
                    >
                      <option value="False">False (అబద్ధం)</option>
                      <option value="Misleading">Misleading (తప్పుదోవ)</option>
                      <option value="True">True (నిజం)</option>
                      <option value="Mostly True">Mostly True (ఎక్కువగా నిజం)</option>
                      <option value="Unproven">Unproven (రుజువు కాలేదు)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">Evidence Summary:</label>
                  <textarea
                    rows={3}
                    value={evidenceSummary}
                    onChange={(e) => setEvidenceSummary(e.target.value)}
                    placeholder="Summary of primary sources and verification evidence..."
                    className="w-full p-2 border rounded-lg"
                  />
                </div>
                <label className="block font-bold text-slate-700">Claim (Telugu)<input value={claimTe} onChange={e => setClaimTe(e.target.value)} className="w-full p-2 border rounded-lg mt-1" /></label>
                <label className="block font-bold text-slate-700">Evidence summary (Telugu)<textarea rows={3} value={evidenceSummaryTe} onChange={e => setEvidenceSummaryTe(e.target.value)} className="w-full p-2 border rounded-lg mt-1" /></label>
                <label className="block font-bold text-slate-700">Source URL<input value={factOriginUrl} onChange={e => setFactOriginUrl(e.target.value)} className="w-full p-2 border rounded-lg mt-1" /></label>
                <label className="block font-bold text-slate-700">Review date<input type="date" value={factReviewDate} onChange={e => setFactReviewDate(e.target.value)} className="w-full p-2 border rounded-lg mt-1" /></label>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: PUBLISHING & TAXONOMY SETTINGS */}
        <div className="lg:col-span-4 space-y-6">
          {/* Publication Workflow Card */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider border-b pb-2">
              Publishing Workflow
            </h3>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Workflow Stage:</label>
              <select
                value={status}
                onChange={(e: any) => setStatus(e.target.value)}
                className="w-full p-2 border rounded-lg text-xs font-bold bg-white"
              >
                <option value="draft">Draft (Private to Newsroom)</option>
                <option value="review">Submitted for Review</option>
                <option value="approved">Approved for Publication</option>
                <option value="published">Published (Live on Website)</option>
                <option value="archived">Archived</option>
              </select>
            </div>

            <div className="space-y-2 pt-2 border-t">
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={isEditorPick} onChange={e => setIsEditorPick(e.target.checked)} />Editor&apos;s pick</label>
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={isTrending} onChange={e => setIsTrending(e.target.checked)} />Trending story</label>
              <label className="flex items-center gap-2 cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={isBreaking}
                  onChange={(e) => setIsBreaking(e.target.checked)}
                  className="rounded text-red-600"
                />
                <span className="font-semibold text-slate-800">Breaking News Flash (Ticker)</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={isLeadStory}
                  onChange={(e) => setIsLeadStory(e.target.checked)}
                  className="rounded text-brand-orange"
                />
                <span className="font-semibold text-slate-800">Homepage Hero Lead Story</span>
              </label>
            </div>
          </div>

          {/* Taxonomy & Tags */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-3 text-xs">
            <h3 className="font-bold uppercase">Story format</h3>
            <label className="block">Primary language<select value={language} onChange={e => setLanguage(e.target.value as Language)} className="block w-full border rounded-lg p-2 mt-1"><option value="en">English</option><option value="te">తెలుగు</option></select></label>
            <select aria-label="Story format" value={storyFormat} onChange={e => { setStoryFormat(e.target.value as NonNullable<Article['format']>); setIsFactCheck(e.target.value === 'fact-check'); }} className="w-full p-2 border rounded-lg bg-white">
              {['article', 'video', 'photo', 'infographic', 'fact-check', 'investigation', 'opinion', 'live'].map(format => <option key={format} value={format}>{format}</option>)}
            </select>
            <label className="block">Video embed URL<input value={mediaUrl} onChange={e => setMediaUrl(e.target.value)} placeholder="https://www.youtube.com/embed/..." className="w-full p-2 border rounded-lg mt-1" /></label>
            <p className="text-slate-500">YouTube and Vimeo embed links are supported.</p>
          </div>
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider border-b pb-2">
              Category & Tags
            </h3>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Primary Category:</label>
              <select
                value={categoryId}
                onChange={(e) => { setCategoryId(e.target.value); setSubcategoryId(''); }}
                className="w-full p-2 border rounded-lg text-xs bg-white"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nameEn} ({c.nameTe})
                  </option>
                ))}
              </select>
            </div>

            <label className="block text-xs">Subcategory<select value={subcategoryId} onChange={e => setSubcategoryId(e.target.value)} className="block w-full p-2 border rounded-lg mt-1"><option value="">None</option>{categories.filter(category => category.parentId === categoryId).map(category => <option key={category.id} value={category.id}>{category.nameEn}</option>)}</select></label>

            {/* Canonical Tags Manager */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Tags (e.g. amaravati, vizag):
              </label>
              <div className="flex gap-1.5 mb-2">
                <input
                  type="text"
                  value={newTagInput}
                  onChange={(e) => setNewTagInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addTag(newTagInput))}
                  placeholder="e.g. vizag, polavaram..."
                  className="flex-1 px-2.5 py-1.5 border rounded-lg text-xs"
                />
                <button
                  type="button"
                  onClick={() => addTag(newTagInput)}
                  className="px-3 py-1.5 bg-slate-800 text-white rounded-lg text-xs font-bold"
                >
                  Add
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {selectedTags.map((t) => (
                  <span
                    key={t}
                    className="px-2 py-1 bg-slate-100 text-slate-800 rounded-md text-[11px] font-semibold flex items-center gap-1"
                  >
                    <span>#{t}</span>
                    <button
                      type="button"
                      onClick={() => removeTag(t)}
                      className="text-slate-400 hover:text-red-500"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Author & Location */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider border-b pb-2">
              Attribution & Location
            </h3>

            <div>
              <label htmlFor="article-author" className="block text-xs font-semibold text-slate-600 mb-1">Assigned Author:</label>
              <select
                id="article-author"
                value={authorId}
                onChange={(e) => setAuthorId(e.target.value)}
                required
                className="w-full p-2 border rounded-lg text-xs bg-white"
              >
                <option value="" disabled>Select author</option>
                {authors.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}{a.role ? ` (${a.role})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Location (En):</label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full p-2 border rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Location (Te):</label>
                <input
                  type="text"
                  value={locationTe}
                  onChange={(e) => setLocationTe(e.target.value)}
                  className="w-full p-2 border rounded-lg text-xs font-telugu"
                />
              </div>
            </div>
          </div>

          {/* Selectable photo-frame layouts */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
            <h3 className="border-b pb-2 text-xs font-bold uppercase tracking-wider text-slate-900">News Photo Frames</h3>
            <p className="text-[11px] text-slate-500">Choose a frame for the photos in this news story.</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {PHOTO_LAYOUTS.map(layout => (
                <button key={layout.id} type="button" onClick={() => setPhotoLayout(layout.id)} aria-pressed={photoLayout === layout.id} className={'rounded-xl border p-2 text-left ' + (photoLayout === layout.id ? 'border-orange-500 ring-2 ring-orange-100 bg-orange-50' : 'border-slate-200 hover:border-slate-400')}>
                  <div aria-hidden="true" className={`grid h-20 gap-1 rounded-md bg-slate-100 p-2 ${layout.slots === 1 ? 'grid-cols-1' : layout.slots <= 4 ? 'grid-cols-2' : 'grid-cols-3'}`}>
                    {Array.from({ length: layout.slots }, (_, index) => (
                      <span key={index} className={`rounded-sm ${index === 0 ? 'bg-slate-400' : 'bg-slate-300'} ${layout.slots === 3 && index === 0 ? 'row-span-2' : ''}`} />
                    ))}
                  </div>
                  <span className="mt-2 block text-[11px] font-bold text-slate-800">{layout.name}</span><span className="block text-[10px] text-slate-500">{layout.desc}</span>{photoLayout === layout.id && <span className="mt-1 inline-block text-[9px] font-bold text-orange-700">SELECTED</span>}
                </button>
              ))}
            </div>
            <label className="cursor-pointer w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold border border-slate-300 flex items-center justify-center gap-2"><Camera className="w-4 h-4 text-brand-orange" /><span>{uploadingPhoto ? 'Uploading Photo...' : 'Upload Featured Photo'}</span><input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploadingPhoto} onChange={handlePhotoUpload} className="hidden" /></label>
            <span className="text-[10px] text-slate-400 block text-center">JPG, PNG, WebP · Maximum 4 MB per photo</span>
            {frameSlots ? (
              <>
                <FixedPhotoFrame photos={framePhotos} slots={frameSlots} />
                {frameSlots > framePhotos.length && (
                  <p className="text-xs text-slate-500">Add {frameSlots - framePhotos.length} more {frameSlots - framePhotos.length === 1 ? 'photo' : 'photos'} to fill this frame.</p>
                )}
              </>
            ) : featuredImage && <div className="rounded-xl overflow-hidden border bg-slate-50 p-2"><div className={'grid gap-2 ' + (photoLayout === 'classic' ? 'grid-cols-1' : photoLayout === 'minimal' || photoLayout === 'grid' ? 'grid-cols-2' : 'grid-cols-3')}><img src={featuredImage} alt="Featured news photo preview" className={'w-full h-44 object-cover rounded-lg ' + (photoLayout === 'magazine' || photoLayout === 'collage' ? 'col-span-2 row-span-2' : '')} />{galleryImages.slice(0, photoLayout === 'classic' ? 0 : 5).map((image,index) => <img key={image.url + index} src={image.url} alt={image.caption || 'News gallery photo'} className="w-full h-20 object-cover rounded-lg" />)}</div><p className="text-[10px] text-slate-500 mt-2">Frame preview · {1 + galleryImages.length} uploaded photo(s)</p></div>}
            <div><label className="block text-xs font-semibold text-slate-600 mb-1">Photo Caption:</label><input type="text" value={imageCaption} onChange={e => setImageCaption(e.target.value)} placeholder="Descriptive caption..." className="w-full p-2 border rounded-lg text-xs" /></div>
            <div><label className="block text-xs font-semibold text-slate-600 mb-1">Photo Credit:</label><input type="text" value={imageCredit} onChange={e => setImageCredit(e.target.value)} placeholder="Photographer or agency..." className="w-full p-2 border rounded-lg text-xs" /></div>
          </div>
          <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-3 text-xs">
            <h3 className="font-bold uppercase">Photo gallery ({galleryImages.length})</h3>
            {galleryImages.map((image, index) => <div key={`${image.url}-${index}`} className="space-y-2 border-b pb-3">
              <img src={image.url} alt={image.caption || 'Gallery image'} className="w-full rounded-lg max-h-40 object-cover" />
              <input aria-label={`Gallery image ${index + 1} caption`} placeholder="Caption" value={image.caption} onChange={e => setGalleryImages(images => images.map((item, i) => i === index ? { ...item, caption: e.target.value } : item))} className="w-full border rounded-lg p-2" />
              <input aria-label={`Gallery image ${index + 1} credit`} placeholder="Photo credit" value={image.credit} onChange={e => setGalleryImages(images => images.map((item, i) => i === index ? { ...item, credit: e.target.value } : item))} className="w-full border rounded-lg p-2" />
              <button type="button" className="text-red-700" onClick={() => setGalleryImages(images => images.filter((_, i) => i !== index))}>Remove image from story</button>
            </div>)}
            <label className="block cursor-pointer bg-slate-100 p-3 rounded-lg text-center font-semibold">{uploadingGallery ? 'Uploading…' : 'Add gallery image'}<input type="file" className="hidden" accept="image/jpeg,image/png,image/webp" multiple disabled={uploadingGallery || galleryImages.length >= 30} onChange={handleGalleryUpload} /></label>
          </div>
          <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-3 text-xs">
            <h3 className="font-bold uppercase">Search preview</h3>
            <label className="block">SEO title<input value={seoTitle} onChange={e => setSeoTitle(e.target.value)} maxLength={500} className="block w-full p-2 border rounded-lg mt-1" /></label>
            <label className="block">SEO description<textarea rows={3} value={seoDescription} onChange={e => setSeoDescription(e.target.value)} maxLength={1000} className="block w-full p-2 border rounded-lg mt-1" /></label>
            <label className="block">Canonical URL (optional)<input value={canonicalUrl} onChange={e => setCanonicalUrl(e.target.value)} maxLength={2048} className="block w-full p-2 border rounded-lg mt-1" /></label>
          </div>
          {/* Private Internal Notes (Hidden from Public) */}
          <div className="bg-amber-50/70 p-5 rounded-xl border border-amber-200 space-y-2">
            <h3 className="text-xs font-bold text-amber-900 uppercase tracking-wider">
              Private Newsroom Notes (Internal Only)
            </h3>
            <p className="text-[11px] text-amber-800">
              Never exposed to the public API or readers. Used for source contacts, editor notes, and follow-ups.
            </p>
            <textarea
              rows={3}
              value={internalNotes}
              onChange={(e) => setInternalNotes(e.target.value)}
              placeholder="e.g. Verified with Government spokesperson..."
              className="w-full p-2 border border-amber-300 rounded-lg text-xs bg-white"
            />
          </div>
        </div>
      </form>

      {/* Revision History Modal Drawer */}
      {revisionsOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm">
          <div className="bg-white w-full max-w-md h-full shadow-2xl p-6 overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                <HistoryIcon className="w-4 h-4 text-brand-orange" />
                <span>Article Revisions</span>
              </h3>
              <button
                type="button"
                onClick={() => setRevisionsOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            {revisions.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                No previous revisions recorded yet. Revisions are created upon each update.
              </p>
            ) : (
              <div className="space-y-4">
                {revisions.map((rev) => (
                  <div key={rev.id} className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-brand-navy">Version {rev.version}</span>
                      <span className="text-slate-400">{new Date(rev.createdAt).toLocaleDateString()}</span>
                    </div>
                    <p className="font-semibold text-slate-900 truncate">{rev.headline}</p>
                    <p className="text-slate-500 text-[11px]">{rev.changeNote}</p>
                    <div className="pt-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleRestoreRevision(rev)}
                        className="px-3 py-1 bg-brand-navy hover:bg-brand-navy-light text-white rounded text-xs font-bold flex items-center gap-1"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Restore this version</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function ArticleEditorPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-xs text-slate-400">Loading Article Editor...</div>}>
      <ArticleEditorContent />
    </Suspense>
  );
}
