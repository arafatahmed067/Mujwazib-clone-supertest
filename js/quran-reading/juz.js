/* ==========================================================================
   MUWAZIB 0.20.0 — Standard 30 Juz (Para) Index
   Verified Surah:Ayah boundaries and Madani Mushaf start pages (1–604).
   ========================================================================== */

export const JUZ_LIST = [
  { n: 1, ar: 'آلم', en: 'Alif Lam Mim', surah: 1, ayah: 1, page: 1 },
  { n: 2, ar: 'سَيَقُولُ', en: 'Sayaqul', surah: 2, ayah: 142, page: 22 },
  { n: 3, ar: 'تِلْكَ الرُّسُلُ', en: 'Tilkar-Rusul', surah: 2, ayah: 253, page: 42 },
  { n: 4, ar: 'لَنْ تَنَالُوا', en: 'Lan Tanalu', surah: 3, ayah: 93, page: 62 },
  { n: 5, ar: 'وَالْمُحْصَنَاتُ', en: 'Wal-Muhsanat', surah: 4, ayah: 24, page: 82 },
  { n: 6, ar: 'لَا يُحِبُّ اللَّهُ', en: 'La Yuhibbullah', surah: 4, ayah: 148, page: 102 },
  { n: 7, ar: 'وَإِذَا سَمِعُوا', en: 'Wa Idha Sami‘u', surah: 5, ayah: 82, page: 121 },
  { n: 8, ar: 'وَلَوْ أَنَّنَا', en: 'Wa Law Annana', surah: 6, ayah: 111, page: 142 },
  { n: 9, ar: 'قَالَ الْمَلَأُ', en: 'Qalal-Mala’u', surah: 7, ayah: 88, page: 162 },
  { n: 10, ar: 'وَاعْلَمُوا', en: 'Wa‘lamu', surah: 8, ayah: 41, page: 182 },
  { n: 11, ar: 'يَعْتَذِرُونَ', en: 'Ya‘tadhirun', surah: 9, ayah: 93, page: 201 },
  { n: 12, ar: 'وَمَا مِنْ دَابَّةٍ', en: 'Wa Ma Min Dabbah', surah: 11, ayah: 6, page: 222 },
  { n: 13, ar: 'وَمَا أُبَرِّئُ', en: 'Wa Ma Ubarri’u', surah: 12, ayah: 53, page: 242 },
  { n: 14, ar: 'رُبَمَا', en: 'Rubama', surah: 15, ayah: 1, page: 262 },
  { n: 15, ar: 'سُبْحَانَ الَّذِي', en: 'Subhanalladhi', surah: 17, ayah: 1, page: 282 },
  { n: 16, ar: 'قَالَ أَلَمْ', en: 'Qala Alam', surah: 18, ayah: 75, page: 302 },
  { n: 17, ar: 'اقْتَرَبَ', en: 'Iqtaraba', surah: 21, ayah: 1, page: 322 },
  { n: 18, ar: 'قَدْ أَفْلَحَ', en: 'Qad Aflaha', surah: 23, ayah: 1, page: 342 },
  { n: 19, ar: 'وَقَالَ الَّذِينَ', en: 'Wa Qalalladhina', surah: 25, ayah: 21, page: 362 },
  { n: 20, ar: 'أَمَّنْ خَلَقَ', en: 'Amman Khalaqa', surah: 27, ayah: 56, page: 382 },
  { n: 21, ar: 'اتْلُ مَا أُوحِيَ', en: 'Utlu Ma Uhiya', surah: 29, ayah: 46, page: 402 },
  { n: 22, ar: 'وَمَنْ يَقْنُتْ', en: 'Wa Man Yaqnut', surah: 33, ayah: 31, page: 422 },
  { n: 23, ar: 'وَمَا لِيَ', en: 'Wa Maliya', surah: 36, ayah: 28, page: 442 },
  { n: 24, ar: 'فَمَنْ أَظْلَمُ', en: 'Faman Azlamu', surah: 39, ayah: 32, page: 462 },
  { n: 25, ar: 'إِلَيْهِ يُرَدُّ', en: 'Ilayhi Yuraddu', surah: 41, ayah: 47, page: 482 },
  { n: 26, ar: 'حم', en: 'Ha Mim', surah: 46, ayah: 1, page: 502 },
  { n: 27, ar: 'قَالَ فَمَا خَطْبُكُمْ', en: 'Qala Fama Khatbukum', surah: 51, ayah: 31, page: 522 },
  { n: 28, ar: 'قَدْ سَمِعَ اللَّهُ', en: 'Qad Sami‘allah', surah: 58, ayah: 1, page: 542 },
  { n: 29, ar: 'تَبَارَكَ الَّذِي', en: 'Tabarakalladhi', surah: 67, ayah: 1, page: 562 },
  { n: 30, ar: 'عَمَّ', en: '‘Amma', surah: 78, ayah: 1, page: 582 },
];

export const getJuz = (n) => JUZ_LIST.find((j) => j.n === Number(n)) || null;
