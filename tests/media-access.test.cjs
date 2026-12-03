require('./helpers/register-server-ts.cjs');
const Module = require('node:module');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const originalLoad = Module._load;
let reads = 0, employeeReads = 0, signedIn = false;
const bytes = new Uint8Array([37, 80, 68, 70]);
const database = {
  articles: [{ status: 'published', authorId: 'employee-1', featuredImage: '/api/media/photo.jpg', galleryImages: [{ url: '/api/media/gallery.jpg' }], attachedDocument: { url: '/api/media/document.pdf' } }, { status: 'draft', featuredImage: '/api/media/private.jpg' }],
  adPlacements: [{ isActive: true, imageUrl: '/api/media/ad.jpg', startDate: '2000-01-01', endDate: '2999-01-01' }, { isActive: false, imageUrl: '/api/media/inactive.jpg', startDate: '2000-01-01', endDate: '2999-01-01' }],
  epapers: [{ status: 'published', file: { url: '/api/media/edition.pdf' } }, { status: 'draft', file: { url: '/api/media/draft.pdf' } }],
  authors: [],
};
Module._load = function(request, parent, main) {
  if (request === '@/lib/auth') return { getSession: async () => signedIn ? { role: 'super_admin' } : null, apiError: error => { throw error; } };
  if (request === '@/lib/db') return { getAllData: async () => { reads++; return database; } };
  if (request === '@/lib/employees') return { employeeRecords: async () => { employeeReads++; return [{ id: 'employee-1', name: 'Reporter', avatar: '/api/media/portrait.jpg' }, { id: 'employee-2', name: 'Unpublished', avatar: '/api/media/unpublished-portrait.jpg' }]; } };
  if (request === '@/lib/employee-authors') return originalLoad.call(this, '../src/lib/employee-authors.ts', module, main);
  if (request === '@/lib/media-store') return { readMedia: async () => ({ data: bytes, metadata: { contentType: 'application/pdf', name: 'edition.pdf' } }) };
  return originalLoad.call(this, request, parent, main);
};
const media = require('../src/app/api/media/[key]/route.ts');
const get = key => media.GET(new Request('https://sunrise.example/api/media/' + key + '?view=1'), { params: Promise.resolve({ key }) });

test('public media checks one fresh database snapshot while preserving published-only access', async () => {
  for (const key of ['photo.jpg', 'gallery.jpg', 'document.pdf', 'ad.jpg', 'edition.pdf', 'portrait.jpg']) {
    reads = 0; employeeReads = 0;
    const response = await get(key);
    assert.equal(response.status, 200, key);
    assert.equal(reads, 1, 'one database read per public request');
    assert.equal(employeeReads, key === 'portrait.jpg' ? 1 : 0);
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()), bytes);
  }
  for (const key of ['private.jpg', 'inactive.jpg', 'draft.pdf', 'unpublished-portrait.jpg', 'unknown.jpg']) assert.equal((await get(key)).status, 404, key);
  database.epapers[0].status = 'archived';
  assert.equal((await get('edition.pdf')).status, 404, 'a later request must observe archiving');
  signedIn = true; reads = 0;
  assert.equal((await get('private.jpg')).status, 200);
  assert.equal(reads, 0, 'authenticated downloads do not need public reference checks');
});
