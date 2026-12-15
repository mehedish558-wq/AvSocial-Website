export interface ChatTranslationResult {
  originalText: string;
  translatedText: string;
  sourceLanguage: string;
  targetLanguage: string;
  isTranslated: boolean;
}

const BANGLISH_TO_ENGLISH: Record<string, string> = {
  'kemon acho': 'How are you?',
  'kemon aso': 'How are you?',
  'kemon achen': 'How are you doing?',
  'kemon asen': 'How are you doing?',
  'ki khobor': "What's up?",
  'ki obostha': 'How are things?',
  'ki obstha': 'How is everything going?',
  'ki koro': 'What are you doing?',
  'ki korcho': 'What are you doing right now?',
  'ki korchen': 'What are you up to?',
  'kothay tumi': 'Where are you?',
  'kothay aso': 'Where are you?',
  'kothay acho': 'Where are you located?',
  'ami valo asi': 'I am doing well.',
  'ami bhalo achi': 'I am doing well.',
  'ami valo': "I'm good.",
  'ami busy': 'I am busy right now.',
  'ami ekhon free': 'I am free right now.',
  'amar help lagbe': 'I need some help.',
  'valo laglo': 'I liked it!',
  'onek shundor': 'Very beautiful!',
  'onek valo': 'Very good!',
  'dhonnobad': 'Thank you!',
  'onek dhonnobad': 'Thank you so much!',
  'shuvo sokal': 'Good morning!',
  'shuvo ratri': 'Good night!',
  'thik ache': 'Okay / Alright.',
  'thik ase': 'Okay / Alright.',
  'dekha hobe': 'See you soon!',
  'pore kotha bolbo': "I'll talk to you later.",
  'phone koro': 'Please call me.',
  'bujhte parsi': 'I understand.',
  'bujhlam': 'Got it!',
  'kichu na': 'Nothing much.',
  'shob thik ache': 'Everything is fine.',
  'shob thik ase': 'Everything is good.',
  'cholo jai': "Let's go!",
  'valobashi': 'I love you.',
  'miss korchi': "I'm missing you.",
  'wait koro': 'Please wait a moment.',
  'ashchi': 'I am coming.',
  'ekhoni ashchi': 'Coming right now!',
};

const BANGLA_TO_ENGLISH: Record<string, string> = {
  'কেমন আছো': 'How are you?',
  'কেমন আছেন': 'How are you doing?',
  'কি খবর': "What's up?",
  'আমি ভালো আছি': 'I am doing well.',
  'ধন্যবাদ': 'Thank you!',
  'ঠিক আছে': 'Okay / Alright.',
  'দেখা হবে': 'See you soon!',
  'ভালোবাসি': 'I love you.',
};

const ENGLISH_TO_BANGLA: Record<string, string> = {
  'how are you': 'কেমন আছো?',
  'how are you doing': 'কেমন আছেন?',
  "what's up": 'কি খবর?',
  'i am fine': 'আমি ভালো আছি।',
  'i am doing well': 'আমি ভালো আছি।',
  'thank you': 'ধন্যবাদ!',
  'thanks': 'ধন্যবাদ!',
  'okay': 'ঠিক আছে।',
  'alright': 'ঠিক আছে।',
  'good morning': 'শুভ সকাল!',
  'good night': 'শুভ রাত্রি!',
  'see you soon': 'শীঘ্রই দেখা হবে!',
  'i love you': 'আমি তোমাকে ভালোবাসি।',
  'where are you': 'তুমি কোথায়?',
  'what are you doing': 'তুমি কি করছো?',
};

const BANGLISH_WORDS: Record<string, string> = {
  ami: 'I',
  tumi: 'you',
  apni: 'you',
  tui: 'you',
  amar: 'my',
  tomar: 'your',
  apnar: 'your',
  kothay: 'where',
  keno: 'why',
  kivabe: 'how',
  kobe: 'when',
  valo: 'good',
  bhalo: 'good',
  kharap: 'bad',
  sundor: 'beautiful',
  shundor: 'beautiful',
  onek: 'very',
  ekhon: 'now',
  pore: 'later',
  ajke: 'today',
  kalke: 'tomorrow',
  vai: 'brother',
  apu: 'sister',
  bondhu: 'friend',
  taka: 'money',
  lagbe: 'need',
  dorkar: 'needed',
  ase: 'is',
  ache: 'is',
  nai: 'not',
  na: 'no',
  ha: 'yes',
  ji: 'yes',
  koro: 'do',
  korbo: 'will do',
  jabo: 'will go',
  ashbo: 'will come',
};

export function hasBengaliScript(text: string): boolean {
  return /[\u0980-\u09FF]/.test(text);
}

export function looksLikeBanglish(text: string): boolean {
  const lower = text.toLowerCase();
  const tokens = lower.split(/[^a-z]+/).filter(Boolean);
  if (tokens.length === 0) return false;
  let hits = 0;
  for (const t of tokens) {
    if (BANGLISH_WORDS[t]) hits++;
  }
  return hits >= 2 || (tokens.length <= 2 && hits >= 1) || Object.keys(BANGLISH_TO_ENGLISH).some((p) => lower.includes(p));
}

export function translateChatText(
  rawText: string,
  direction: 'AUTO' | 'TO_ENGLISH' | 'TO_BANGLA' = 'AUTO'
): ChatTranslationResult {
  const clean = rawText.trim();
  if (!clean) {
    return {
      originalText: rawText,
      translatedText: rawText,
      sourceLanguage: 'en',
      targetLanguage: 'en',
      isTranslated: false,
    };
  }

  const lower = clean.toLowerCase().replace(/[?!.]+$/g, '').trim();

  // Check Bengali script -> English
  if (hasBengaliScript(clean) && direction !== 'TO_BANGLA') {
    for (const [bn, en] of Object.entries(BANGLA_TO_ENGLISH)) {
      if (clean.includes(bn)) {
        return {
          originalText: clean,
          translatedText: en,
          sourceLanguage: 'bn',
          targetLanguage: 'en',
          isTranslated: true,
        };
      }
    }
    return {
      originalText: clean,
      translatedText: clean,
      sourceLanguage: 'bn',
      targetLanguage: 'en',
      isTranslated: false,
    };
  }

  // Check Banglish -> English
  if ((direction === 'TO_ENGLISH' || direction === 'AUTO') && looksLikeBanglish(clean)) {
    if (BANGLISH_TO_ENGLISH[lower]) {
      return {
        originalText: clean,
        translatedText: BANGLISH_TO_ENGLISH[lower],
        sourceLanguage: 'bn-Latn',
        targetLanguage: 'en',
        isTranslated: true,
      };
    }

    let replaced = clean;
    for (const [phrase, en] of Object.entries(BANGLISH_TO_ENGLISH)) {
      const reg = new RegExp(`\\b${phrase}\\b`, 'gi');
      replaced = replaced.replace(reg, en);
    }

    if (replaced !== clean) {
      return {
        originalText: clean,
        translatedText: replaced,
        sourceLanguage: 'bn-Latn',
        targetLanguage: 'en',
        isTranslated: true,
      };
    }

    // Word-level fallback
    const words = clean.split(/\s+/);
    let anyWordTranslated = false;
    const mapped = words.map((w) => {
      const key = w.toLowerCase().replace(/[^a-z]/g, '');
      if (BANGLISH_WORDS[key]) {
        anyWordTranslated = true;
        return BANGLISH_WORDS[key];
      }
      return w;
    });
    if (anyWordTranslated) {
      return {
        originalText: clean,
        translatedText: mapped.join(' '),
        sourceLanguage: 'bn-Latn',
        targetLanguage: 'en',
        isTranslated: true,
      };
    }
  }

  // Check English -> Bangla
  if (direction === 'TO_BANGLA' || direction === 'AUTO') {
    if (ENGLISH_TO_BANGLA[lower]) {
      return {
        originalText: clean,
        translatedText: ENGLISH_TO_BANGLA[lower],
        sourceLanguage: 'en',
        targetLanguage: 'bn',
        isTranslated: true,
      };
    }
  }

  return {
    originalText: clean,
    translatedText: clean,
    sourceLanguage: 'en',
    targetLanguage: 'en',
    isTranslated: false,
  };
}
