export type LayoutId = 'en' | 'fa';

export interface KeyboardLayout {
  id: LayoutId;
  /** Digit row */
  numbers: string[];
  /** Letter rows (row 3 sits between Shift and Backspace) */
  rows: [string[], string[], string[]];
  /** Letters have an upper/lower case */
  hasCase: boolean;
}

export const LAYOUTS: Record<LayoutId, KeyboardLayout> = {
  en: {
    id: 'en',
    numbers: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
    rows: [
      ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
      ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
      ['Z', 'X', 'C', 'V', 'B', 'N', 'M'],
    ],
    hasCase: true,
  },
  fa: {
    id: 'fa',
    numbers: ['۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹', '۰'],
    rows: [
      ['ض', 'ص', 'ث', 'ق', 'ف', 'غ', 'ع', 'ه', 'خ', 'ح', 'ج', 'چ'],
      ['ش', 'س', 'ی', 'ب', 'ل', 'ا', 'ت', 'ن', 'م', 'ک', 'گ'],
      ['ظ', 'ط', 'ز', 'ر', 'ذ', 'د', 'پ', 'و', 'ژ', 'ئ'],
    ],
    hasCase: false,
  },
};

export const LAYOUT_ORDER: LayoutId[] = ['en', 'fa'];

export const SYMBOL_ROWS: [string[], string[], string[]] = [
  ['@', '#', '$', '_', '&', '-', '+', '(', ')', '/'],
  ['*', '"', "'", ':', ';', '!', '?', '%', '='],
  ['~', '|', '<', '>', '[', ']', '{', '}'],
];
