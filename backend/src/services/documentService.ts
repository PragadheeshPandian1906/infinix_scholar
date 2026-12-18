import crypto from 'node:crypto';
import { getEnv } from '../config/env.js';
import { DOCUMENTS_BUCKET, getSupabaseAdmin } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 100);
}

async function assertDocumentIsEditableInApplications(documentId: string) {
  const supabase = getSupabaseAdmin();
  const { data: links, error: linksError } = await supabase
    .from('application_documents')
    .select('application_id')
    .eq('document_id', documentId);
  if (linksError) throw new AppError(500, linksError.message);

  const applicationIds = (links ?? []).map((link) => link.application_id);
  if (applicationIds.length === 0) return;

  const { data: applications, error: applicationsError } = await supabase
    .from('applications')
    .select('status')
    .in('id', applicationIds);
  if (applicationsError) throw new AppError(500, applicationsError.message);

  if ((applications ?? []).some((application) => !['draft', 'documents_required'].includes(application.status))) {
    throw new AppError(409, 'This document is attached to a submitted application and cannot be changed');
  }
}

async function runOcrAnalysis(
  fileBuffer: Buffer,
  fileName: string,
  mimeType: string,
  documentType: string,
  profileContext: Record<string, unknown>,
) {
  let mlUrl = 'http://127.0.0.1:8000';
  try {
    mlUrl = getEnv().ML_SERVICE_URL;
  } catch {
    // Allow graceful fallback if ML URL isn't configured
  }

  try {
    const form = new FormData();
    const blob = new Blob([new Uint8Array(fileBuffer)], { type: mimeType });
    form.append('file', blob, fileName);
    form.append('document_type', documentType);
    form.append('profile_context', JSON.stringify(profileContext));

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    const res = await fetch(`${mlUrl}/ml/ocr/verify`, {
      method: 'POST',
      body: form,
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (res.ok) {
      return (await res.json()) as {
        extracted_data: Record<string, unknown>;
        raw_text_preview: string;
        verification_result: 'match' | 'mismatch' | 'incomplete' | 'error';
        confidence_score: number;
        detected_inconsistencies: string[];
        flag_reason: string | null;
        is_expired: boolean;
      };
    }
  } catch {
    // ML service unavailable — fallback cleanly for manual admin review
  }

  return {
    extracted_data: { certificate_type: documentType, ocr_engine: 'unavailable' },
    raw_text_preview: '',
    verification_result: 'incomplete' as const,
    confidence_score: 0,
    detected_inconsistencies: ['OCR service unavailable; queued for manual admin review.'],
    flag_reason: 'OCR service unavailable during upload; manual admin verification needed.',
    is_expired: false,
  };
}

export async function uploadOrReplaceDocument(params: {
  userId: string;
  documentType: string;
  file: Express.Multer.File;
  replaceDocumentId?: string;
}) {
  if (!ALLOWED_MIME_TYPES.has(params.file.mimetype)) {
    throw new AppError(400, 'Unsupported file format. Upload PDF, JPEG, PNG, or WEBP.');
  }

  const supabase = getSupabaseAdmin();

  if (params.replaceDocumentId) {
    const { data: existing } = await supabase
      .from('student_documents')
      .select('id, storage_path')
      .eq('id', params.replaceDocumentId)
      .eq('user_id', params.userId)
      .single();

    if (!existing) throw new AppError(404, 'Document to replace not found');
    await assertDocumentIsEditableInApplications(existing.id);
    await supabase.storage.from(DOCUMENTS_BUCKET).remove([existing.storage_path]);
  }

  const safeName = sanitizeFilename(params.file.originalname || 'document');
  const storagePath = `${params.userId}/${crypto.randomUUID()}-${safeName}`;

  const { error: uploadError } = await supabase.storage
    .from(DOCUMENTS_BUCKET)
    .upload(storagePath, params.file.buffer, {
      contentType: params.file.mimetype,
      upsert: false,
    });

  if (uploadError) {
    throw new AppError(500, `Storage upload failed: ${uploadError.message}`);
  }

  let documentRow;
  if (params.replaceDocumentId) {
    const { data, error } = await supabase
      .from('student_documents')
      .update({
        document_type: params.documentType,
        file_name: safeName,
        storage_path: storagePath,
        mime_type: params.file.mimetype,
        file_size: params.file.size,
        upload_status: 'uploaded',
        verification_status: 'pending',
      })
      .eq('id', params.replaceDocumentId)
      .eq('user_id', params.userId)
      .select('*')
      .single();
    if (error || !data) throw new AppError(400, error?.message || 'Failed to update document metadata');
    documentRow = data;
  } else {
    const { data, error } = await supabase
      .from('student_documents')
      .insert({
        user_id: params.userId,
        document_type: params.documentType,
        file_name: safeName,
        storage_path: storagePath,
        mime_type: params.file.mimetype,
        file_size: params.file.size,
        upload_status: 'uploaded',
        verification_status: 'pending',
      })
      .select('*')
      .single();
    if (error || !data) throw new AppError(400, error?.message || 'Failed to save document metadata');
    documentRow = data;
  }

  // Load student profile context for consistency check (non-secret fields)
  const [{ data: profile }, { data: details }] = await Promise.all([
    supabase.from('profiles').select('full_name').eq('id', params.userId).single(),
    supabase
      .from('student_details')
      .select('institution, cgpa, percentage, annual_family_income')
      .eq('user_id', params.userId)
      .maybeSingle(),
  ]);

  const ocr = await runOcrAnalysis(
    params.file.buffer,
    safeName,
    params.file.mimetype,
    params.documentType,
    {
      full_name: profile?.full_name ?? null,
      institution: details?.institution ?? null,
      cgpa: details?.cgpa ?? null,
      percentage: details?.percentage ?? null,
      annual_family_income: details?.annual_family_income ?? null,
    },
  );

  // Decision support only: never auto-reject; flag or mark needs_review for human admin review
  const nextVerificationStatus =
    ocr.verification_result === 'match'
      ? 'needs_review'
      : ocr.verification_result === 'mismatch'
        ? 'flagged'
        : 'needs_review';

  await supabase
    .from('student_documents')
    .update({ verification_status: nextVerificationStatus })
    .eq('id', documentRow.id);

  const { data: verificationRow } = await supabase
    .from('document_verification_results')
    .upsert(
      {
        document_id: documentRow.id,
        user_id: params.userId,
        extracted_data: ocr.extracted_data,
        raw_text_preview: ocr.raw_text_preview,
        verification_result: ocr.verification_result,
        confidence_score: ocr.confidence_score,
        detected_inconsistencies: ocr.detected_inconsistencies,
        flag_reason: ocr.flag_reason,
        is_expired: ocr.is_expired,
      },
      { onConflict: 'document_id' },
    )
    .select('*')
    .single();

  return {
    document: { ...documentRow, verification_status: nextVerificationStatus },
    verification: verificationRow ?? ocr,
  };
}

export async function listStudentDocuments(userId: string) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('student_documents')
    .select('*, document_verification_results(*)')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw new AppError(400, error.message);
  return data ?? [];
}

export async function getSignedDocumentUrl(
  documentId: string,
  requesterId: string,
  requesterRole: 'student' | 'admin',
) {
  const supabase = getSupabaseAdmin();
  const { data: doc, error } = await supabase
    .from('student_documents')
    .select('*')
    .eq('id', documentId)
    .single();

  if (error || !doc) throw new AppError(404, 'Document not found');
  if (requesterRole !== 'admin' && doc.user_id !== requesterId) {
    throw new AppError(403, 'Unauthorized access to document');
  }

  const { data: signed, error: signErr } = await supabase.storage
    .from(DOCUMENTS_BUCKET)
    .createSignedUrl(doc.storage_path, 300); // 5-minute signed URL

  if (signErr || !signed) {
    throw new AppError(500, `Could not create signed URL: ${signErr?.message ?? 'unknown'}`);
  }

  return {
    document: doc,
    signedUrl: signed.signedUrl,
    expiresInSeconds: 300,
  };
}

export async function deleteStudentDocument(documentId: string, userId: string) {
  const supabase = getSupabaseAdmin();
  const { data: doc, error } = await supabase
    .from('student_documents')
    .select('id, user_id, storage_path')
    .eq('id', documentId)
    .single();

  if (error || !doc) throw new AppError(404, 'Document not found');
  if (doc.user_id !== userId) throw new AppError(403, 'Cannot delete another student document');

  await assertDocumentIsEditableInApplications(documentId);
  await supabase.storage.from(DOCUMENTS_BUCKET).remove([doc.storage_path]);
  const { error: delErr } = await supabase.from('student_documents').delete().eq('id', documentId);
  if (delErr) throw new AppError(400, delErr.message);
  return { deleted: true, id: documentId };
}
