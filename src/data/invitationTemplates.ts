export type InvitationCategory =
  | 'Wedding / Shaadi'
  | 'Misaaq'
  | 'Aqeeqa'
  | 'Varas'
  | 'Birthday';

export type FrameStyle = 'none' | 'gold-double' | 'fatemi-arch' | 'minimal' | 'ornate';
export type FontStyle = 'serif' | 'sans' | 'cursive' | 'mono';

export interface InvitationTemplate {
  id: string;
  category: InvitationCategory;
  name: string;
  badge: string;
  background: string;
  textColor: string;
  accentColor: string;
  frameStyle: FrameStyle;
  fontStyle: FontStyle;
  motif: string;
  defaults: {
    bismillah: string;
    title: string;
    subtitle: string;
    hostLine: string;
    honoreeLine: string;
    date: string;
    time: string;
    venue: string;
    rsvp: string;
    duaNote: string;
  };
}

export const INVITATION_CATEGORIES: InvitationCategory[] = [
  'Wedding / Shaadi',
  'Misaaq',
  'Aqeeqa',
  'Varas',
  'Birthday',
];

export const BACKGROUND_PRESETS = [
  { name: 'Royal Maroon', value: 'linear-gradient(135deg, #4c0519 0%, #881337 50%, #4c0519 100%)', text: '#fffbeb', accent: '#fcd34d' },
  { name: 'Fatemi Ivory', value: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 50%, #fde68a 100%)', text: '#451a03', accent: '#92400e' },
  { name: 'Emerald Barakat', value: 'linear-gradient(135deg, #022c22 0%, #065f46 50%, #022c22 100%)', text: '#ecfdf5', accent: '#fde047' },
  { name: 'Midnight Gold', value: 'linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #0f172a 100%)', text: '#f8fafc', accent: '#fbbf24' },
  { name: 'Rosewater Silk', value: 'linear-gradient(135deg, #fff1f2 0%, #ffe4e6 50%, #fecdd3 100%)', text: '#881337', accent: '#be123c' },
  { name: 'Sapphire Night', value: 'linear-gradient(135deg, #172554 0%, #1e3a8a 50%, #172554 100%)', text: '#eff6ff', accent: '#fcd34d' },
  { name: 'Pearl White', value: 'linear-gradient(135deg, #ffffff 0%, #f8fafc 100%)', text: '#1e293b', accent: '#881337' },
  { name: 'Saffron Glow', value: 'linear-gradient(135deg, #431407 0%, #9a3412 50%, #7c2d12 100%)', text: '#fff7ed', accent: '#fde047' },
  { name: 'Lavender Mist', value: 'linear-gradient(135deg, #faf5ff 0%, #f3e8ff 50%, #e9d5ff 100%)', text: '#581c87', accent: '#7e22ce' },
  { name: 'Teal Velvet', value: 'linear-gradient(135deg, #042f2e 0%, #115e59 50%, #134e4a 100%)', text: '#f0fdfa', accent: '#fcd34d' },
];

export const MOTIF_OPTIONS = ['✨', '🕌', '🌙', '💍', '🌸', '🕊️', '🎂', '🌿', '💐', '⭐', ''];

const weddingTemplates: InvitationTemplate[] = [
  {
    id: 'wed-1',
    category: 'Wedding / Shaadi',
    name: 'Royal Maroon & Gold',
    badge: 'Bestseller',
    background: 'linear-gradient(135deg, #4c0519 0%, #881337 50%, #4c0519 100%)',
    textColor: '#fffbeb',
    accentColor: '#fcd34d',
    frameStyle: 'gold-double',
    fontStyle: 'serif',
    motif: '💍',
    defaults: {
      bismillah: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
      title: 'Shadi Mubarak',
      subtitle: 'With the Raza & Dua Mubarak of Aqa Maula (TUS)',
      hostLine: 'Mr. & Mrs. Abbasbhai & Fatema',
      honoreeLine: 'Murtaza  &  Sakina',
      date: 'Sunday, 24th December 2026',
      time: '7:30 PM Onwards (Niyaz)',
      venue: 'Saifee Mahal Jamaat Khana, Mumbai',
      rsvp: 'RSVP: +91 98765 43210',
      duaNote: 'Your presence and duas are our greatest gift.',
    },
  },
  {
    id: 'wed-2',
    category: 'Wedding / Shaadi',
    name: 'Fatemi Ivory Arch',
    badge: 'Classic',
    background: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 50%, #fde68a 100%)',
    textColor: '#451a03',
    accentColor: '#92400e',
    frameStyle: 'fatemi-arch',
    fontStyle: 'serif',
    motif: '🕌',
    defaults: {
      bismillah: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
      title: 'Nikah & Walima',
      subtitle: 'Cordially invite you to celebrate the auspicious union of',
      hostLine: 'Khozema & Batul Family',
      honoreeLine: 'Hussain  &  Zainab',
      date: 'Friday, 15th January 2027',
      time: 'Nikah at 5:00 PM | Dinner at 8:00 PM',
      venue: 'Burhani Hall, Surat',
      rsvp: 'RSVP: +91 98200 11223',
      duaNote: 'Seeking your gracious presence & heartfelt duas.',
    },
  },
  {
    id: 'wed-3',
    category: 'Wedding / Shaadi',
    name: 'Emerald Barakat',
    badge: 'Elegant',
    background: 'linear-gradient(135deg, #022c22 0%, #065f46 50%, #022c22 100%)',
    textColor: '#ecfdf5',
    accentColor: '#fde047',
    frameStyle: 'ornate',
    fontStyle: 'serif',
    motif: '🌿',
    defaults: {
      bismillah: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
      title: 'Dawat-e-Walima',
      subtitle: 'In the name of Allah, we invite you to share our joy',
      hostLine: 'Taher & Nafisa',
      honoreeLine: 'Mustafa  &  Tasneem',
      date: 'Saturday, 6th February 2027',
      time: '8:00 PM Onwards',
      venue: 'Al-Qasr Banquet, Pune',
      rsvp: 'RSVP: +91 97654 32109',
      duaNote: 'Awaiting your esteemed presence.',
    },
  },
  {
    id: 'wed-4',
    category: 'Wedding / Shaadi',
    name: 'Rosewater Floral',
    badge: 'Soft',
    background: 'linear-gradient(135deg, #fff1f2 0%, #ffe4e6 50%, #fecdd3 100%)',
    textColor: '#881337',
    accentColor: '#be123c',
    frameStyle: 'minimal',
    fontStyle: 'cursive',
    motif: '🌸',
    defaults: {
      bismillah: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
      title: 'Wedding Invitation',
      subtitle: 'Together with our families, we invite you to the Nikah of',
      hostLine: 'aliasgar & Mariyam',
      honoreeLine: 'Qusai  &  Arwa',
      date: 'Sunday, 14th February 2027',
      time: '6:30 PM Onwards',
      venue: 'Mohammedi Gardens, Indore',
      rsvp: 'RSVP: +91 99887 76655',
      duaNote: 'With love and duas.',
    },
  },
  {
    id: 'wed-5',
    category: 'Wedding / Shaadi',
    name: 'Midnight Gold Gala',
    badge: 'Luxury',
    background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #0f172a 100%)',
    textColor: '#f8fafc',
    accentColor: '#fbbf24',
    frameStyle: 'gold-double',
    fontStyle: 'serif',
    motif: '✨',
    defaults: {
      bismillah: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
      title: 'Shaadi & Reception',
      subtitle: 'Join us for an evening of barakat and celebration',
      hostLine: 'Fakhruddin & Rashida',
      honoreeLine: 'Burhanuddin  &  Jumanah',
      date: 'Saturday, 20th March 2027',
      time: '7:00 PM Onwards',
      venue: 'Taj Lands End, Mumbai',
      rsvp: 'RSVP: +91 98111 22334',
      duaNote: 'Kindly grace the occasion with your presence.',
    },
  },
  {
    id: 'wed-6',
    category: 'Wedding / Shaadi',
    name: 'Pearl Minimalist',
    badge: 'Modern',
    background: 'linear-gradient(135deg, #ffffff 0%, #f8fafc 100%)',
    textColor: '#1e293b',
    accentColor: '#881337',
    frameStyle: 'minimal',
    fontStyle: 'sans',
    motif: '🕊️',
    defaults: {
      bismillah: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
      title: 'Nikah Ceremony',
      subtitle: 'We joyfully invite you to witness the union of',
      hostLine: 'Shabbir & Munira',
      honoreeLine: 'Hatim  &  Ruqaiya',
      date: 'Sunday, 4th April 2027',
      time: '11:00 AM (Followed by Lunch)',
      venue: 'Hakimi Hall, Ahmedabad',
      rsvp: 'RSVP: +91 98250 55443',
      duaNote: 'No boxed gifts, only duas please.',
    },
  },
  {
    id: 'wed-7',
    category: 'Wedding / Shaadi',
    name: 'Sapphire Velvet',
    badge: 'Regal',
    background: 'linear-gradient(135deg, #172554 0%, #1e3a8a 50%, #172554 100%)',
    textColor: '#eff6ff',
    accentColor: '#fcd34d',
    frameStyle: 'ornate',
    fontStyle: 'serif',
    motif: '🌙',
    defaults: {
      bismillah: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
      title: 'Walima Mubarak',
      subtitle: 'Requesting the honour of your presence at the Walima of',
      hostLine: 'Saifuddin & Kulsum',
      honoreeLine: 'Huzaifa  &  Insiya',
      date: 'Saturday, 17th April 2027',
      time: '8:00 PM Onwards',
      venue: 'Qutbi Hall, Udaipur',
      rsvp: 'RSVP: +91 94141 77889',
      duaNote: 'Your duas are our most treasured blessing.',
    },
  },
  {
    id: 'wed-8',
    category: 'Wedding / Shaadi',
    name: 'Saffron Heritage',
    badge: 'Traditional',
    background: 'linear-gradient(135deg, #431407 0%, #9a3412 50%, #7c2d12 100%)',
    textColor: '#fff7ed',
    accentColor: '#fde047',
    frameStyle: 'fatemi-arch',
    fontStyle: 'serif',
    motif: '💐',
    defaults: {
      bismillah: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
      title: 'Shadi Invitation',
      subtitle: 'With immense pleasure we invite you to the wedding of',
      hostLine: 'Zoeb & Amena',
      honoreeLine: 'Adnan  &  Farida',
      date: 'Sunday, 2nd May 2027',
      time: '7:30 PM Onwards',
      venue: 'Fakhri Bagh, Vadodara',
      rsvp: 'RSVP: +91 98980 12345',
      duaNote: 'Looking forward to welcoming you.',
    },
  },
  {
    id: 'wed-9',
    category: 'Wedding / Shaadi',
    name: 'Teal & Gold',
    badge: 'Chic',
    background: 'linear-gradient(135deg, #042f2e 0%, #115e59 50%, #134e4a 100%)',
    textColor: '#f0fdfa',
    accentColor: '#fcd34d',
    frameStyle: 'gold-double',
    fontStyle: 'sans',
    motif: '💍',
    defaults: {
      bismillah: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
      title: 'Nikah & Dinner',
      subtitle: 'Two souls, one barakat. Join us to celebrate',
      hostLine: 'Mufaddal & Shireen',
      honoreeLine: 'Juzer  &  Nargis',
      date: 'Saturday, 15th May 2027',
      time: '7:00 PM Onwards',
      venue: 'Saifee Hall, Nagpur',
      rsvp: 'RSVP: +91 98230 99887',
      duaNote: 'Please remember us in your duas.',
    },
  },
  {
    id: 'wed-10',
    category: 'Wedding / Shaadi',
    name: 'Lavender Dream',
    badge: 'Pastel',
    background: 'linear-gradient(135deg, #faf5ff 0%, #f3e8ff 50%, #e9d5ff 100%)',
    textColor: '#581c87',
    accentColor: '#7e22ce',
    frameStyle: 'minimal',
    fontStyle: 'cursive',
    motif: '🌸',
    defaults: {
      bismillah: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
      title: 'Rasm-e-Nikah',
      subtitle: 'We invite you to share in our happiness on the wedding of',
      hostLine: 'Yusuf & Salma',
      honoreeLine: 'Ibrahim  &  Amatullah',
      date: 'Sunday, 23rd May 2027',
      time: '6:00 PM Onwards',
      venue: 'Badri Mahal, Kolkata',
      rsvp: 'RSVP: +91 98300 44556',
      duaNote: 'With warm regards & duas.',
    },
  },
];

function createCategoryTemplates(
  category: InvitationCategory,
  prefix: string,
  titleBase: string,
  subtitleBase: string,
  honoreeBase: string,
  defaultMotif: string
): InvitationTemplate[] {
  return BACKGROUND_PRESETS.map((bg, idx) => {
    const frames: FrameStyle[] = ['gold-double', 'fatemi-arch', 'ornate', 'minimal', 'gold-double', 'minimal', 'ornate', 'fatemi-arch', 'gold-double', 'minimal'];
    const fonts: FontStyle[] = ['serif', 'serif', 'serif', 'cursive', 'serif', 'sans', 'serif', 'serif', 'sans', 'cursive'];
    const badges = ['Popular', 'Classic', 'Elegant', 'Soft', 'Luxury', 'Modern', 'Regal', 'Traditional', 'Chic', 'Pastel'];
    return {
      id: `${prefix}-${idx + 1}`,
      category,
      name: `${bg.name} ${category}`,
      badge: badges[idx],
      background: bg.value,
      textColor: bg.text,
      accentColor: bg.accent,
      frameStyle: frames[idx],
      fontStyle: fonts[idx],
      motif: defaultMotif,
      defaults: {
        bismillah: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
        title: titleBase,
        subtitle: subtitleBase,
        hostLine: 'With the Dua Mubarak of Aqa Maula (TUS)',
        honoreeLine: honoreeBase,
        date: 'Sunday, 20th December 2026',
        time: '11:30 AM Onwards (Followed by Niyaz)',
        venue: 'Jamaat Khana Hall, Mumbai',
        rsvp: 'RSVP: +91 98765 43210',
        duaNote: 'Your presence and duas are warmly requested.',
      },
    };
  });
}

export const INVITATION_TEMPLATES: InvitationTemplate[] = [
  ...weddingTemplates,
  ...createCategoryTemplates(
    'Misaaq',
    'misaaq',
    'Misaaq Mubarak',
    'Inviting you to celebrate the auspicious Misaaq ceremony of',
    'Aziz  Murtaza',
    '🕌'
  ),
  ...createCategoryTemplates(
    'Aqeeqa',
    'aqeeqa',
    'Aqeeqa Mubarak',
    'With gratitude to Allah Ta’ala, we invite you to the Aqeeqa of our beloved',
    'Baby  Fatema',
    '🌙'
  ),
  ...createCategoryTemplates(
    'Varas',
    'varas',
    'Varas Mubarak',
    'Join us in celebrating the joyful Varas & Salgirah of',
    'Burhanuddin',
    '✨'
  ),
  ...createCategoryTemplates(
    'Birthday',
    'bday',
    'Happy Birthday!',
    'Come celebrate a special day filled with joy, laughter & cake for',
    'Zainab',
    '🎂'
  ),
];
