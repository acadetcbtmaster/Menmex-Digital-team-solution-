import React from 'react';
import { RelationshipType } from '../types/attestation.ts';

interface AttestationDocumentPreviewProps {
  institutionName: string;
  recipientDesignation: string;
  institutionAddress: string;
  institutionCity: string;
  institutionState: string;
  studentFullName: string;
  registrationNumber: string;
  parentFullName: string;
  relationshipType: RelationshipType;
  parentPhone: string;
  parentAddress: string;
  issueDate?: Date;
  referenceNumber?: string;
}

function formatOrdinalDate(date: Date): { day: string; suffix: string; monthYear: string } {
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
  const dayNum = safeDate.getDate();
  const months = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December'
  ];
  let suffix = 'th';
  if (dayNum % 100 < 11 || dayNum % 100 > 13) {
    if (dayNum % 10 === 1) suffix = 'st';
    else if (dayNum % 10 === 2) suffix = 'nd';
    else if (dayNum % 10 === 3) suffix = 'rd';
  }
  return {
    day: String(dayNum),
    suffix,
    monthYear: `${months[safeDate.getMonth()]}, ${safeDate.getFullYear()}`
  };
}

function getRelationshipWording(rel: RelationshipType): string {
  switch (rel) {
    case 'Biological Father':
      return 'biological father';
    case 'Biological Mother':
      return 'biological mother';
    case 'Guardian':
      return 'guardian';
    default:
      return 'parent/guardian';
  }
}

function getClosingDesignation(rel: RelationshipType): '(Parent)' | '(Guardian)' {
  return rel === 'Guardian' ? '(Guardian)' : '(Parent)';
}

export const AttestationDocumentPreview: React.FC<AttestationDocumentPreviewProps> = ({
  institutionName,
  recipientDesignation,
  institutionAddress,
  institutionCity,
  institutionState,
  studentFullName,
  registrationNumber,
  parentFullName,
  relationshipType,
  parentPhone,
  parentAddress,
  issueDate = new Date()
}) => {
  const dateParts = formatOrdinalDate(issueDate);
  const relPhrase = getRelationshipWording(relationshipType);
  const closingDesignation = getClosingDesignation(relationshipType);
  const cleanDesignation = (recipientDesignation || 'The Registrar').trim().replace(/,+$/, '');
  const cleanInst = (institutionName || '[Institution Name]').trim().replace(/,+$/, '');
  const cleanAddr = (institutionAddress || '').trim().replace(/[.,]+$/, '');
  const cityState = [institutionCity, institutionState]
    .map(s => (s || '').trim())
    .filter(Boolean)
    .join(', ');

  return (
    <div
      data-print-paper="true"
      className="bg-white text-black border border-slate-300 shadow-md mx-auto w-full max-w-[720px] p-6 sm:p-11 select-text"
      style={{ fontFamily: '"Times New Roman", Times, Georgia, serif' }}
    >
      {/* Top Heading: Centered, Bold, Uppercase, Underlined */}
      <h2 className="text-center text-sm sm:text-lg font-bold uppercase underline underline-offset-4 tracking-wide m-0">
        LETTER OF PARENT/GUARDIAN ATTESTATION
      </h2>

      {/* Submission Date (Upper Right) */}
      <div className="mt-5 text-right text-sm sm:text-[15px]">
        Date: {dateParts.day}
        <sup className="text-[10px]">{dateParts.suffix}</sup> {dateParts.monthYear}
      </div>

      {/* Recipient Block (Left) */}
      <div className="mt-3 font-bold text-sm sm:text-[15px] leading-snug space-y-0.5">
        <div>To:</div>
        <div>{cleanDesignation},</div>
        <div>{cleanInst},</div>
        {cleanAddr && cityState && cleanAddr.toLowerCase() !== cityState.toLowerCase() ? (
          <>
            <div>{cleanAddr},</div>
            <div>{cityState}.</div>
          </>
        ) : (
          <div>{cityState || cleanAddr || '[Institution Address]'}.</div>
        )}
      </div>

      {/* Salutation */}
      <div className="mt-4 text-sm sm:text-[15px]">Dear Sir/Madam,</div>

      {/* Numbered Justified Body Paragraphs */}
      <div className="mt-4 space-y-3 text-sm sm:text-[15px] leading-relaxed text-justify">
        <div className="flex items-start gap-2.5">
          <span className="shrink-0 w-4">1.</span>
          <p className="m-0 flex-1">
            I, <strong>{parentFullName || '[PARENT/GUARDIAN FULL NAME]'}</strong>, being the{' '}
            {relPhrase} of <strong>{studentFullName || '[STUDENT FULL NAME]'}</strong>, with
            Registration Number{' '}
            <strong>{(registrationNumber || '[REGISTRATION NUMBER]').toUpperCase()}</strong>, hereby
            solemnly attest that the information on my personal particulars provided by my child
            based on the institution are true, accurate and correct to the best of my knowledge and
            belief.
          </p>
        </div>

        <div className="flex items-start gap-2.5">
          <span className="shrink-0 w-4">2.</span>
          <p className="m-0 flex-1">
            I further affirm that I acknowledge and accept responsibility for the authenticity of
            the document supplied and undertake to provide any accessory clarification or supporting
            documentation if required by the institution.
          </p>
        </div>

        <div className="flex items-start gap-2.5">
          <span className="shrink-0 w-4">3.</span>
          <p className="m-0 flex-1">
            I made this attestation voluntarily and in good faith for official documentation and
            administrative purposes.
          </p>
        </div>
      </div>

      {/* Closing */}
      <div className="mt-4 text-sm sm:text-[15px]">Thank you for your consideration.</div>

      <div className="mt-4 text-sm sm:text-[15px]">Yours faithfully,</div>

      <div className="mt-8 text-sm sm:text-[15px] leading-tight">
        <div className="font-bold uppercase">{parentFullName || '[PARENT/GUARDIAN FULL NAME]'}</div>
        <div className="mt-0.5">{closingDesignation}</div>
      </div>

      {/* Left Contact Information */}
      <div className="mt-5 text-sm sm:text-[15px] space-y-1.5">
        <div className="grid grid-cols-[142px_12px_1fr] items-start">
          <span className="font-bold">Phone Number</span>
          <span className="font-bold">:</span>
          <span>{parentPhone || '[PHONE NUMBER]'}</span>
        </div>
        <div className="grid grid-cols-[142px_12px_1fr] items-start">
          <span className="font-bold">Residential Address</span>
          <span className="font-bold">:</span>
          <span>{parentAddress || '[RESIDENTIAL ADDRESS]'}</span>
        </div>
      </div>

      {/* Physical Signature Section (Lower-Right Side) */}
      <div className="mt-10 flex justify-end">
        <div className="w-56 text-sm sm:text-[15px]">
          <div className="border-b border-black h-6 w-full" />
          <div className="mt-1 font-bold">Signature</div>
          <div className="mt-2">
            <span className="font-bold">Date: </span>
            <span>
              {dateParts.day}
              <sup className="text-[10px]">{dateParts.suffix}</sup> {dateParts.monthYear}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
