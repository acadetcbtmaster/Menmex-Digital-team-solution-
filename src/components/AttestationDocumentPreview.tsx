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
  const dayNum = date.getDate();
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
    monthYear: `${months[date.getMonth()]}, ${date.getFullYear()}`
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
  issueDate = new Date(),
  referenceNumber
}) => {
  const dateParts = formatOrdinalDate(issueDate);
  const relPhrase = getRelationshipWording(relationshipType);
  const cleanDesignation = (recipientDesignation || 'The Registrar').trim().replace(/,+$/, '');
  const cleanInst = (institutionName || '[Institution Name]').trim().replace(/,+$/, '');
  const cleanAddr = (institutionAddress || '').trim().replace(/[.,]+$/, '');
  const cityState = [institutionCity, institutionState]
    .map(s => (s || '').trim())
    .filter(Boolean)
    .join(', ');

  return (
    <div
      className="bg-white text-black border border-slate-300 shadow-md mx-auto w-full max-w-[720px] p-6 sm:p-10 select-text"
      style={{ fontFamily: '"Times New Roman", Times, Georgia, serif' }}
    >
      {/* Top Heading Banner */}
      <div className="w-[88%] mx-auto bg-[#092B5C] text-white rounded-md py-2 px-4 text-center">
        <h2 className="text-sm sm:text-lg font-bold tracking-wide uppercase m-0">
          PARENT/GUARDIAN ATTESTATION LETTER
        </h2>
      </div>

      {/* Double Navy-Blue Horizontal Lines */}
      <div className="mt-2 space-y-[3px]">
        <div className="h-[2.5px] bg-[#092B5C] w-full" />
        <div className="h-[1px] bg-[#092B5C] w-full" />
      </div>

      {/* Date (Upper Right) */}
      <div className="mt-4 text-right text-sm sm:text-[15px]">
        Date: {dateParts.day}
        <sup className="text-[10px]">{dateParts.suffix}</sup> {dateParts.monthYear}
      </div>

      {/* Recipient Block (Left) */}
      <div className="mt-2 font-bold text-sm sm:text-[15px] leading-snug space-y-0.5">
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

      {/* Second Heading Banner */}
      <div className="mt-4 w-[88%] mx-auto bg-[#092B5C] text-white rounded-md py-1.5 px-4 text-center">
        <h3 className="text-xs sm:text-base font-bold tracking-wide uppercase m-0">
          LETTER OF PARENT/GUARDIAN ATTESTATION
        </h3>
      </div>

      {/* Justified Body Paragraphs */}
      <div className="mt-5 space-y-3.5 text-sm sm:text-[15px] leading-relaxed text-justify">
        <p>
          I, <strong>{parentFullName || '[PARENT/GUARDIAN FULL NAME]'}</strong>, being the{' '}
          {relPhrase} of <strong>{studentFullName || '[STUDENT FULL NAME]'}</strong>, with
          Registration Number{' '}
          <strong>{(registrationNumber || '[REGISTRATION NUMBER]').toUpperCase()}</strong>, hereby
          solemnly attest that the information and personal particulars provided by my child/ward to
          the institution are true, accurate and correct to the best of my knowledge and belief.
        </p>

        <p>
          I further affirm that I acknowledge and accept responsibility for the authenticity of the
          information supplied and undertake to provide any necessary clarification or supporting
          documentation if required by the institution.
        </p>

        <p>
          I make this attestation voluntarily and in good faith for official documentation and
          administrative purposes.
        </p>
      </div>

      {/* Closing */}
      <div className="mt-4 text-sm sm:text-[15px]">Thank you for your consideration.</div>

      <div className="mt-5 font-bold text-sm sm:text-[15px]">Yours faithfully,</div>

      {/* Blank Physical Signature Space */}
      <div className="mt-10 w-56 border-b border-black" />

      <div className="mt-1.5 font-bold text-sm sm:text-[15px] leading-tight">
        <div className="uppercase">{parentFullName || '[GUARDIAN FULL NAME]'}</div>
        <div>(Parent/Guardian)</div>
      </div>

      {/* Bottom Details Grid */}
      <div className="mt-5 text-sm sm:text-[15px] space-y-1.5">
        <div className="grid grid-cols-[138px_12px_1fr] items-start">
          <span className="font-bold">Phone Number</span>
          <span className="font-bold">:</span>
          <span className="font-bold">{parentPhone || '[PHONE NUMBER]'}</span>
        </div>
        <div className="grid grid-cols-[138px_12px_1fr] items-start">
          <span className="font-bold">Residential Address</span>
          <span className="font-bold">:</span>
          <span>{parentAddress || '[RESIDENTIAL ADDRESS]'}</span>
        </div>
        <div className="grid grid-cols-[138px_12px_1fr] items-end pt-3">
          <span className="font-bold">Signature</span>
          <span className="font-bold">:</span>
          <span className="inline-block w-44 border-b border-black mb-1" />
        </div>
        <div className="grid grid-cols-[138px_12px_1fr] items-start pt-1">
          <span className="font-bold">Date</span>
          <span className="font-bold">:</span>
          <span>
            {dateParts.day}
            <sup className="text-[10px]">{dateParts.suffix}</sup> {dateParts.monthYear}
          </span>
        </div>
      </div>

      {referenceNumber && (
        <div className="mt-6 pt-2 border-t border-slate-200 text-right text-[10px] text-slate-500">
          Preview Reference: {referenceNumber}
        </div>
      )}
    </div>
  );
};
