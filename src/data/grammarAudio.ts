export const greetingsAudioFiles = {
  "おはよう": "ohayō.mp3",
  "おはようございます": "ohayō gozaimasu.mp3",
  "こんにちは": "konnichiwa.mp3",
  "こんばんは": "konbanwa.mp3",
  "おやすみなさい": "oyasuminasai.mp3",
  "はじめまして": "hajimemashite.mp3",
  "よろしくおねがいします": "yoroshiku onegaishimasu.mp3",
  "ありがとうございます": "arigatō gozaimasu.mp3",
  "どういたしまして": "do-itashimashite.mp3",
  "すみません": "sumimasen.mp3",
  "ごめんなさい": "gomennasai.mp3",
  "いってきます": "ittekimasu.mp3",
  "いってらっしゃい": "itterasshai.mp3",
  "ただいま": "tadaima.mp3",
  "おかえりなさい": "okaerinasai.mp3",
  "いただきます": "itadakimasu.mp3",
  "ごちそうさまでした": "gochisousama-deshita.mp3",
  "さようなら": "sayonara.mp3",
  "またね": "mata-ne.mp3",
  "おげんきですか": "ogenki-desu-ka.mp3",
} as const;

export type GreetingExpression = keyof typeof greetingsAudioFiles;

export const getGreetingAudioUrl = (expression: string): string | undefined => {
  if (!(expression in greetingsAudioFiles)) return undefined;
  const filename = greetingsAudioFiles[expression as GreetingExpression];
  return `${import.meta.env.BASE_URL}resources/audio/greetings/${filename}`;
};
