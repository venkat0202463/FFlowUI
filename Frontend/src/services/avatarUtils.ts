export const getInitials = (name?: string): string => {
  if (!name) return 'U';
  const clean = name.trim();
  if (!clean) return 'U';
  return clean
    .split(/\s+/)
    .map(n => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'U';
};

export const getAvatarStyle = (name?: string, role?: string): string => {
  if (!name || name.trim().toLowerCase() === 'unassigned') {
    return 'bg-[#2F4EB8] text-white';
  }
  if (role && role.toUpperCase() === 'ADMIN') return 'bg-[#2A262C] text-white';

  const palette = [
    'bg-[#EFF3FD] text-[#2F4EB8]',
    'bg-[#3E60DA] text-white',
    'bg-[#2F4EB8] text-white',
    'bg-[#A9C3F2] text-[#233D96]',
    'bg-[#D1E7FC] text-[#233D96]',
    'bg-[#2A262C] text-white',
    'bg-[#5785E0] text-white'
  ];

  const normalized = name.trim().toLowerCase().replace(/\s+/g, '');
  let hash = 0;
  for (let i = 0; i < normalized.length; i++) {
    hash = (hash << 5) - hash + normalized.charCodeAt(i);
  }
  return palette[Math.abs(hash) % palette.length];
};

