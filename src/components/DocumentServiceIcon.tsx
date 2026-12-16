import React from 'react';
import {
  FileText,
  FileCheck2,
  Award,
  CalendarCheck,
  BadgeCheck,
  Users,
  Files,
  ShieldCheck,
  FolderOpen,
  ScrollText,
  Scale
} from 'lucide-react';

interface DocumentServiceIconProps {
  name?: string;
  className?: string;
}

export const DocumentServiceIcon: React.FC<DocumentServiceIconProps> = ({
  name = 'FileText',
  className = 'w-6 h-6'
}) => {
  switch (name) {
    case 'Scale':
      return <Scale className={className} />;
    case 'FileCheck2':
      return <FileCheck2 className={className} />;
    case 'Award':
      return <Award className={className} />;
    case 'CalendarCheck':
      return <CalendarCheck className={className} />;
    case 'BadgeCheck':
      return <BadgeCheck className={className} />;
    case 'Users':
      return <Users className={className} />;
    case 'Files':
      return <Files className={className} />;
    case 'ShieldCheck':
      return <ShieldCheck className={className} />;
    case 'FolderOpen':
      return <FolderOpen className={className} />;
    case 'ScrollText':
      return <ScrollText className={className} />;
    case 'FileText':
    default:
      return <FileText className={className} />;
  }
};
