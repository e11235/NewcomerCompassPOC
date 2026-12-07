import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import type { LanguageCode } from '../../content/types';
import { EXTRA_STRINGS } from '../../i18n/extra-strings';
import { I18n } from '../../i18n/i18n';

interface Greeting {
  text: string;
  lang: string;
  /** Position on wide screens, in % of the stage around the logo. */
  x: number;
  y: number;
  /** Font size on wide screens, in rem. */
  size: number;
  rotate: number;
  color: string;
  /** Set on the greetings that pick a site language when clicked. */
  choose?: LanguageCode;
  /** Sit just left or right of the centre line, a fixed distance from it, whatever the screen width (replaces x). */
  beside?: 'left' | 'right';
}

const NAVY = '#062748';
const ORANGE = '#d9590f';
const TEAL = '#0d706a';
const BLUE = '#1969a3';
const PLUM = '#8b1d5e';
const GREEN = '#1f6b3a';

/**
 * "Hello" in languages spoken by many newcomers to Canada, laid out in a ring
 * around the heading. Hello, Bonjour and مرحبا are the biggest and sit closest to it,
 * Hello and Bonjour just above and مرحبا just below;
 * they (and السلام عليكم) are buttons that pick the site language.
 */
const GREETINGS: Greeting[] = [
  { text: 'Hello', lang: 'en', x: 0, beside: 'left', y: 33, size: 3.8, rotate: -4, color: NAVY, choose: 'en' },
  { text: 'Bonjour', lang: 'fr', x: 0, beside: 'right', y: 33, size: 3.6, rotate: 3, color: PLUM, choose: 'fr' },
  { text: 'مرحبا', lang: 'ar', x: 50, y: 67, size: 3.6, rotate: -2, color: TEAL, choose: 'ar' },
  { text: '你好', lang: 'zh', x: 9, y: 7, size: 2.6, rotate: -4, color: ORANGE },
  { text: 'Hola', lang: 'es', x: 15, y: 22, size: 2.5, rotate: -8, color: TEAL },
  { text: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ', lang: 'pa', x: 50, y: 11, size: 1.9, rotate: -2, color: GREEN },
  { text: 'Cześć', lang: 'pl', x: 85, y: 22, size: 1.9, rotate: -3, color: TEAL },
  { text: 'Hallo', lang: 'de', x: 91, y: 7, size: 2.4, rotate: -4, color: ORANGE },
  { text: 'नमस्ते', lang: 'hi', x: 8, y: 38, size: 2.2, rotate: 3, color: GREEN },
  { text: 'નમસ્તે', lang: 'gu', x: 9, y: 62, size: 2.0, rotate: -5, color: PLUM },
  { text: '안녕하세요', lang: 'ko', x: 27, y: 70, size: 1.7, rotate: -3, color: BLUE },
  { text: 'سلام', lang: 'fa', x: 93, y: 37, size: 2.3, rotate: -5, color: GREEN },
  { text: 'Ciao', lang: 'it', x: 93, y: 62, size: 2.2, rotate: -5, color: PLUM },
  { text: 'வணக்கம்', lang: 'ta', x: 73, y: 71, size: 1.7, rotate: 2, color: PLUM },
  { text: 'Xin chào', lang: 'vi', x: 13, y: 87, size: 1.8, rotate: -6, color: ORANGE },
  { text: 'Olá', lang: 'pt', x: 30, y: 91, size: 2.2, rotate: -3, color: TEAL },
  { text: 'السلام عليكم', lang: 'ar', x: 50, y: 97, size: 1.7, rotate: -3, color: PLUM, choose: 'ar' },
  { text: 'Kumusta', lang: 'tl', x: 70, y: 91, size: 1.8, rotate: -4, color: BLUE },
  { text: 'Здравствуйте', lang: 'ru', x: 87, y: 85, size: 1.6, rotate: -3, color: NAVY },
];

/** Shared look for one greeting; buttons add a pointer and a focus ring. */
const WORD =
  'inline-block rounded-2xl px-3 py-1 font-extrabold whitespace-nowrap transition-[scale,background-color,box-shadow] duration-200';
const BUTTON = 'cursor-pointer focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring';
/** The highlighted greeting: the browser's language to start with, then whichever one is hovered or focused. */
const ACTIVE = 'scale-115 bg-white shadow-lg';

/** The heading, in each language it cycles through, written in that language. */
const PROMPTS: readonly { lang: LanguageCode; text: string }[] = [
  { lang: 'en', text: 'Choose a language to continue' },
  { lang: 'fr', text: 'Choisissez une langue pour continuer' },
  { lang: 'ar', text: 'اختر لغة للمتابعة' },
];
/** How long each language stays fully shown, and how long each fade out or in takes. */
const PROMPT_HOLD_MS = 3000;
const PROMPT_FADE_MS = 700;

/** The first site language in the browser's preferred list, or English. */
function browserLanguage(): LanguageCode {
  const preferred = typeof navigator === 'undefined' ? [] : (navigator.languages ?? [navigator.language]);
  for (const tag of preferred) {
    const base = tag?.toLowerCase().split('-')[0];
    if (base === 'en' || base === 'fr' || base === 'ar') return base;
  }
  return 'en';
}

/**
 * First page: choose a language. A heading cycling through English, French and
 * Arabic sits in the middle of a ring of greetings; clicking the English, French or Arabic
 * greeting picks that language.
 */
@Component({
  selector: 'app-welcome',
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-1 flex-col' },
  template: `
    <!-- The cycling heading: fades out, swaps language, fades back in. -->
    <ng-template #promptText>
      <span
        [attr.lang]="prompt().lang"
        [attr.dir]="prompt().lang === 'ar' ? 'rtl' : null"
        class="transition-opacity ease-in-out motion-reduce:transition-none"
        [style.transition-duration.ms]="promptFadeMs"
        [class.opacity-0]="!promptShown()"
      >
        {{ prompt().text }}
      </span>
    </ng-template>

    <ng-template #greeting let-g let-scale="scale">
      @if (g.choose) {
        <button
          type="button"
          [attr.lang]="g.lang"
          [attr.dir]="g.lang === 'ar' ? 'rtl' : null"
          [attr.aria-label]="labelFor(g)"
          (click)="choose(g.choose)"
          (mouseenter)="active.set(g)"
          (focus)="active.set(g)"
          (blur)="resetHighlight()"
          [class]="classFor(g) + ' ' + button"
          [style.color]="g.color"
          [style.font-size]="'calc(' + g.size * scale + ' * var(--u, 1rem))'"
        >
          {{ g.text }}
        </button>
      } @else {
        <span
          aria-hidden="true"
          [attr.lang]="g.lang"
          (mouseenter)="active.set(g)"
          [class]="classFor(g)"
          [style.color]="g.color"
          [style.font-size]="'calc(' + g.size * scale + ' * var(--u, 1rem))'"
        >
          {{ g.text }}
        </span>
      }
    </ng-template>

    <section
      aria-labelledby="welcome-title"
      class="relative flex flex-1 flex-col overflow-hidden bg-[radial-gradient(ellipse_at_center,_#ffffff_0%,_#ffffff_38%,_#f4f6f9_100%)]"
    >
      <!-- Screen readers get all three versions once; the visible heading cycles and is hidden from them. -->
      <h1 id="welcome-title" class="sr-only">
        @for (p of prompts; track p.lang) {
          <span [attr.lang]="p.lang">{{ p.text }}. </span>
        }
      </h1>
      <!-- Small screens: the heading sits above the greetings. -->
      <p
        aria-hidden="true"
        class="flex min-h-[3.5em] items-center justify-center px-4 pt-8 text-center text-2xl font-extrabold text-[#062748] sm:text-3xl lg:hidden"
      >
        <ng-container *ngTemplateOutlet="promptText" />
      </p>

      <!-- Small screens: greetings wrap in two bands. -->
      <div class="flex flex-col items-center gap-4 px-4 py-8 lg:hidden" (mouseleave)="resetHighlight()">
        <ul class="flex max-w-xl flex-wrap items-center justify-center gap-x-1 gap-y-2">
          @for (g of topBand; track g.text) {
            <li>
              <ng-container *ngTemplateOutlet="greeting; context: { $implicit: g, scale: g.choose ? 0.65 : 0.55 }" />
            </li>
          }
        </ul>
        <ul class="flex max-w-xl flex-wrap items-center justify-center gap-x-1 gap-y-2">
          @for (g of bottomBand; track g.text) {
            <li>
              <ng-container *ngTemplateOutlet="greeting; context: { $implicit: g, scale: 0.55 }" />
            </li>
          }
        </ul>
      </div>

      <!--
        Wide screens: the heading in the middle, with Hello, Bonjour and مرحبا close
        around it and the other greetings in a ring further out. The stage takes whatever height
        the screen has left (up to 42rem) so the page never scrolls; --u is 1rem at full
        height and shrinks with it, scaling the heading, the greetings and the gaps together.
      -->
      <div class="relative hidden min-h-[27rem] flex-1 lg:block">
        <!-- Absolute, so its height is settled before cqh is measured (a flex-grown size container reads as 0). -->
        <div
          class="absolute inset-x-0 inset-y-6 mx-auto my-auto max-h-[42rem] w-full max-w-6xl [container-type:size] [--u:min(1rem,calc(100cqh/42))]"
          (mouseleave)="resetHighlight()"
        >
          <p
            aria-hidden="true"
            class="absolute top-1/2 left-1/2 w-max -translate-x-1/2 -translate-y-1/2 text-center font-extrabold text-[#062748] [font-size:calc(2*var(--u))]"
          >
            <ng-container *ngTemplateOutlet="promptText" />
          </p>
          <ul>
            @for (g of greetings; track g.text; let i = $index) {
              <li
                class="absolute -translate-y-1/2 animate-[nc-fade-in_700ms_ease-out_both]"
                [class.-translate-x-1/2]="!g.beside"
                [class.-translate-x-full]="g.beside === 'left'"
                [class.z-10]="g === active()"
                [style.left]="leftFor(g)"
                [style.top.%]="g.y"
                [style.rotate]="g.rotate + 'deg'"
                [style.animation-delay]="i * 45 + 'ms'"
              >
                <ng-container *ngTemplateOutlet="greeting; context: { $implicit: g, scale: 1 }" />
              </li>
            }
          </ul>
        </div>
      </div>
    </section>
  `,
})
export class Welcome {
  protected readonly i18n = inject(I18n);
  private readonly router = inject(Router);
  protected readonly greetings = GREETINGS;
  /** Small screens: two bands, with all three choosable greetings near the top. */
  protected readonly topBand = GREETINGS.filter((g) => g.choose).concat(GREETINGS.filter((g) => !g.choose).slice(0, 6));
  protected readonly bottomBand = GREETINGS.filter((g) => !g.choose).slice(6);
  protected readonly button = BUTTON;
  /** Starts on the browser's language so people can see the greetings are what to click. */
  private readonly defaultGreeting = GREETINGS.find((g) => g.choose === browserLanguage()) ?? GREETINGS[0];
  protected readonly active = signal<Greeting>(this.defaultGreeting);
  protected readonly prompts = PROMPTS;
  protected readonly prompt = signal(PROMPTS[0]);
  protected readonly promptShown = signal(true);
  protected readonly promptFadeMs = PROMPT_FADE_MS;
  protected readonly continueIn: Record<LanguageCode, string> = {
    en: EXTRA_STRINGS.en.continueIn,
    fr: EXTRA_STRINGS.fr.continueIn,
    ar: EXTRA_STRINGS.ar.continueIn,
  };

  constructor() {
    // Hold, fade out, swap to the next language while hidden, fade in, repeat.
    let i = 0;
    let timer: ReturnType<typeof setTimeout>;
    const fadeOut = () => {
      this.promptShown.set(false);
      timer = setTimeout(fadeIn, PROMPT_FADE_MS);
    };
    const fadeIn = () => {
      i = (i + 1) % PROMPTS.length;
      this.prompt.set(PROMPTS[i]);
      this.promptShown.set(true);
      timer = setTimeout(fadeOut, PROMPT_FADE_MS + PROMPT_HOLD_MS);
    };
    timer = setTimeout(fadeOut, PROMPT_HOLD_MS);
    inject(DestroyRef).onDestroy(() => clearTimeout(timer));
  }

  protected classFor(g: Greeting): string {
    return g === this.active() ? `${WORD} ${ACTIVE}` : WORD;
  }

  /** Greetings beside the centre line keep a 1.5u gap from it, so Hello and Bonjour pair up above the heading. */
  protected leftFor(g: Greeting): string {
    if (g.beside === 'left') return 'calc(50% - 1.5 * var(--u))';
    if (g.beside === 'right') return 'calc(50% + 1.5 * var(--u))';
    return `${g.x}%`;
  }

  protected resetHighlight(): void {
    this.active.set(this.defaultGreeting);
  }

  protected labelFor(g: Greeting): string | null {
    return g.choose ? this.continueIn[g.choose] : null;
  }

  choose(lang: LanguageCode): void {
    this.i18n.setLang(lang);
    void this.router.navigateByUrl('/compass');
  }
}
