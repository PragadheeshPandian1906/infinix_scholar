export const REQUIRED_DOCUMENT_TYPES = [
  'identity_proof',
  'marksheet',
  'income_certificate',
] as const;

export type RequiredDocumentType = (typeof REQUIRED_DOCUMENT_TYPES)[number];

const DOCUMENT_TYPE_LABELS: Record<RequiredDocumentType, string> = {
  identity_proof: 'Aadhaar',
  marksheet: 'Marksheet',
  income_certificate: 'Family income certificate',
};

export function getDocumentTypeLabel(documentType: string): string {
  if (Object.prototype.hasOwnProperty.call(DOCUMENT_TYPE_LABELS, documentType)) {
    return DOCUMENT_TYPE_LABELS[documentType as RequiredDocumentType];
  }
  return documentType.replace(/_/g, ' ');
}
