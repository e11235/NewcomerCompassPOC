import type { LanguageCode } from '../content/types';

/**
 * Text that this Angular version adds on top of the prototype's strings
 * (the welcome page, the prototype banner, and a few labels).
 */
export interface ExtraStrings {
  /** The language button on the welcome page, written in its own language. */
  continueIn: string;
  prototypeLabel: string;
  prototypeNotice: string;
  prototypeNoticeLabel: string;
  close: string;
  homeLink: string;
  guideName: string;
  roadmapChatOpen: string;
  roadmapChatTitle: string;
  roadmapChatGreeting: string;
  roadmapChatExample: string;
  roadmapChatPlaceholder: string;
  roadmapChatNotice: string;
  roadmapChatThinking: string;
  roadmapChatBusy: string;
  roadmapChatUnavailable: string;
  roadmapChatOffline: string;
  roadmapChatUnreachable: string;
  roadmapChatTimeout: string;
  roadmapChatRejected: string;
  roadmapChatNotSetUp: string;
  roadmapChatRetry: string;
  roadmapChatPersonalInfo: string;
  roadmapChatNotFound: string;
  roadmapChatDisclaimer: string;
  roadmapChatNewTab: string;
  guideHelpLabel: string;
  guideHelpNotice: string;
  guideHelpYouAsked: string;
}

export const EXTRA_STRINGS: Record<LanguageCode, ExtraStrings> = {
  en: {
    continueIn: 'Continue in English',
    prototypeLabel: 'Prototype.',
    prototypeNotice:
      'This proof of concept demonstrates a possible service experience. It does not provide official eligibility decisions.',
    prototypeNoticeLabel: 'Proof of concept notice',
    close: 'Close',
    homeLink: 'Newcomer Compass: choose your language',
    guideName: 'Newcomer Compass guide',
    roadmapChatOpen: "Ask about temporary foreign workers' rights",
    roadmapChatTitle: 'Ask the AI assistant',
    roadmapChatGreeting: 'Ask me a question.',
    roadmapChatExample: 'For example, “I’m new to Canada and having problems with my employer. Where can I get help?”',
    roadmapChatPlaceholder: 'Type your question',
    roadmapChatNotice: 'Answers use official sources. Don’t share personal information.',
    roadmapChatThinking: 'The guide is writing an answer',
    roadmapChatBusy: 'Busy right now. Please try again in a moment.',
    roadmapChatUnavailable: 'Sorry, the guide cannot answer right now. Please try again later.',
    roadmapChatOffline: 'You seem to be offline. Check your internet connection, then try again.',
    roadmapChatUnreachable: 'Could not connect to the guide. Check your internet connection, then try again.',
    roadmapChatTimeout: 'The guide took too long to answer. Please try again.',
    roadmapChatRejected: 'The guide could not accept this question. Try asking it in a shorter or different way.',
    roadmapChatNotSetUp: 'The question chat is not set up on this site yet, so the guide cannot answer. Please try again another day.',
    roadmapChatRetry: 'Try again',
    roadmapChatPersonalInfo: 'Please do not share personal details like names, numbers or addresses. Your message was not sent. Remove them and try again.',
    roadmapChatNotFound: "I couldn't find that in the official pages. You can read them here:",
    roadmapChatDisclaimer: "Answers are based only on these Government of Canada pages and aren't legal advice.",
    roadmapChatNewTab: "(opens in a new tab)",
    guideHelpLabel: "Still unclear? Ask a question about this step",
    guideHelpNotice: "Please don't share personal details when asking for help.",
    guideHelpYouAsked: "You asked",
  },
  fr: {
    continueIn: 'Continuer en français',
    prototypeLabel: 'Prototype.',
    prototypeNotice:
      "Cette preuve de concept présente une expérience de service possible. Elle ne fournit pas de décisions officielles sur l'admissibilité.",
    prototypeNoticeLabel: 'Avis de preuve de concept',
    close: 'Fermer',
    homeLink: 'Boussole des nouveaux arrivants : choisir votre langue',
    guideName: 'Guide de la Boussole des nouveaux arrivants',
    roadmapChatOpen: "Poser une question sur les droits des travailleurs étrangers temporaires",
    roadmapChatTitle: 'Demandez à l’assistant IA',
    roadmapChatGreeting: 'Posez-moi une question.',
    roadmapChatExample: 'Par exemple : « Je viens d’arriver au Canada et j’ai des problèmes avec mon employeur. Où puis-je obtenir de l’aide? »',
    roadmapChatPlaceholder: 'Écrivez votre question',
    roadmapChatNotice: 'Les réponses s’appuient sur des sources officielles. Ne communiquez pas de renseignements personnels.',
    roadmapChatThinking: 'Le guide rédige une réponse',
    roadmapChatBusy: 'Le service est occupé pour le moment. Veuillez réessayer dans un instant.',
    roadmapChatUnavailable: 'Désolé, le guide ne peut pas répondre pour le moment. Veuillez réessayer plus tard.',
    roadmapChatOffline: 'Vous semblez être hors ligne. Vérifiez votre connexion Internet, puis réessayez.',
    roadmapChatUnreachable: 'Impossible de joindre le guide. Vérifiez votre connexion Internet, puis réessayez.',
    roadmapChatTimeout: 'Le guide a mis trop de temps à répondre. Veuillez réessayer.',
    roadmapChatRejected: "Le guide n'a pas pu accepter cette question. Essayez de la poser de façon plus courte ou différente.",
    roadmapChatNotSetUp: "Le clavardage n'est pas encore configuré sur ce site, alors le guide ne peut pas répondre. Veuillez réessayer un autre jour.",
    roadmapChatRetry: 'Réessayer',
    roadmapChatPersonalInfo: "Veuillez ne pas communiquer de renseignements personnels comme des noms, des numéros ou des adresses. Votre message n'a pas été envoyé. Retirez-les et réessayez.",
    roadmapChatNotFound: "Je n'ai pas trouvé cette information dans les pages officielles. Vous pouvez les consulter ici :",
    roadmapChatDisclaimer: "Les réponses sont fondées uniquement sur ces pages du gouvernement du Canada et ne constituent pas un avis juridique.",
    roadmapChatNewTab: "(s'ouvre dans un nouvel onglet)",
    guideHelpLabel: "Toujours pas clair? Posez une question sur cette étape",
    guideHelpNotice: "Veuillez ne pas communiquer de renseignements personnels lorsque vous demandez de l'aide.",
    guideHelpYouAsked: "Vous avez demandé",
  },
  ar: {
    continueIn: 'المتابعة بالعربية',
    prototypeLabel: 'نموذج أولي.',
    prototypeNotice: 'يعرض هذا النموذج الأولي تجربة خدمة ممكنة. ولا يقدّم قرارات رسمية بشأن الأهلية.',
    prototypeNoticeLabel: 'إشعار النموذج الأولي',
    close: 'إغلاق',
    homeLink: 'Newcomer Compass: اختر لغتك',
    guideName: 'دليل Newcomer Compass',
    roadmapChatOpen: "اسأل عن حقوق العمال الأجانب المؤقتين",
    roadmapChatTitle: 'اسأل مساعد الذكاء الاصطناعي',
    roadmapChatGreeting: 'اطرح عليّ سؤالًا.',
    roadmapChatExample: 'مثلًا: «وصلت إلى كندا حديثًا وأواجه مشكلات مع صاحب العمل. أين يمكنني الحصول على المساعدة؟»',
    roadmapChatPlaceholder: 'اكتب سؤالك',
    roadmapChatNotice: 'تستند الإجابات إلى مصادر رسمية. لا تشارك معلومات شخصية.',
    roadmapChatThinking: 'يكتب الدليل إجابة',
    roadmapChatBusy: 'الخدمة مشغولة الآن. يُرجى المحاولة مرة أخرى بعد قليل.',
    roadmapChatUnavailable: 'عذرًا، لا يستطيع الدليل الإجابة الآن. يُرجى المحاولة مرة أخرى لاحقًا.',
    roadmapChatOffline: 'يبدو أنك غير متصل بالإنترنت. تحقّق من اتصالك ثم حاول مرة أخرى.',
    roadmapChatUnreachable: 'تعذّر الاتصال بالدليل. تحقّق من اتصالك بالإنترنت ثم حاول مرة أخرى.',
    roadmapChatTimeout: 'استغرق الدليل وقتًا طويلًا للإجابة. يُرجى المحاولة مرة أخرى.',
    roadmapChatRejected: 'تعذّر على الدليل قبول هذا السؤال. حاول طرحه بطريقة أقصر أو مختلفة.',
    roadmapChatNotSetUp: 'لم يتم إعداد المحادثة على هذا الموقع بعد، لذا لا يستطيع الدليل الإجابة. يُرجى المحاولة في يوم آخر.',
    roadmapChatRetry: 'إعادة المحاولة',
    roadmapChatPersonalInfo: 'يُرجى عدم مشاركة تفاصيل شخصية مثل الأسماء أو الأرقام أو العناوين. لم تُرسَل رسالتك. احذفها وحاول مرة أخرى.',
    roadmapChatNotFound: "لم أجد ذلك في الصفحات الرسمية. يمكنك قراءتها هنا:",
    roadmapChatDisclaimer: "تستند الإجابات فقط إلى صفحات حكومة كندا هذه، وهي ليست استشارة قانونية.",
    roadmapChatNewTab: "(يُفتح في علامة تبويب جديدة)",
    guideHelpLabel: "ما زال الأمر غير واضح؟ اطرح سؤالًا عن هذه الخطوة",
    guideHelpNotice: "يُرجى عدم مشاركة تفاصيل شخصية عند طلب المساعدة.",
    guideHelpYouAsked: "سألت",
  },
};
