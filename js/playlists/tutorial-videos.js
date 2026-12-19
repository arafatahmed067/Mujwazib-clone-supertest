/* Salah and Quran learning videos. This is the ONLY file to edit when adding or removing tutorials.

   Add one object per video inside the right section ('salah' or 'quran'):
   {
     id: 'salah-wudu-1',              // unique, letters, digits, - or _
     youtube: 'https://www.youtube.com/watch?v=XXXXXXXXXXX',   // full link, youtu.be link, or the 11-character ID
     title: 'Wudu step by step',      // English title
     titleBn: 'ওযু ধাপে ধাপে',          // Bangla title (falls back to title)
     description: 'Short description.',
     descriptionBn: 'সংক্ষিপ্ত বিবরণ।',
     language: 'en',                  // 'en', 'bn' or 'ar'
     category: 'Wudu',                // English category name; videos are grouped by it
     categoryBn: 'ওযু'
   }

   Only verified videos belong here. Invalid entries are skipped and never break the page.
   Videos open on YouTube's privacy-enhanced embed and do not autoplay. */
export default {
 salah:[],
 quran:[]
};
