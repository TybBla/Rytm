import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

const TIPTAP_LIBS = {
  group: ['@tiptap/*', 'prosemirror-*', 'dompurify', 'dompurify/*'],
  message:
    'TipTap/ProseMirror/DOMPurify tylko w src/screens/notes/{editor,export}/** i leniwych ekranach NoteEditorScreen/NotePrintScreen (bundle).',
};
const NOTES_LAZY_MODULES = {
  group: [
    '@/screens/notes/editor/*',
    '@/screens/notes/export/*',
    '**/notes/editor/*',
    '**/notes/export/*',
    './editor/*',
    './export/*',
    '../editor/*',
    '../export/*',
    '../../editor/*',
    '../../export/*',
  ],
  message:
    'Moduły edytora/eksportu ciągną TipTapa — importuj je tylko z leniwych ekranów NoteEditorScreen/NotePrintScreen (bundle).',
};
const RECHARTS_LIBS = {
  group: ['recharts', 'recharts/*', 'victory-vendor', 'victory-vendor/*', 'd3-*'],
  message:
    'Recharts (i d3/victory-vendor) tylko w src/screens/stats/charts/** (leniwy chunk Statystyk).',
};
const STATS_MODULES = {
  group: ['@/screens/stats/*', '**/stats/*', './stats/*'],
  message:
    'Moduły Statystyk importuje statycznie tylko src/screens/StatsScreen.tsx (router ładuje go leniwie).',
};

export default defineConfig(
  {
    ignores: [
      'dist',
      'coverage',
      'node_modules',
      '.lighthouseci',
      'lighthouserc.cjs',
      '.superpowers',
      'docs',
      'playwright-report',
      'test-results',
    ],
  },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  reactHooks.configs.flat.recommended,
  {
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-assertions': [
        'error',
        { assertionStyle: 'as', objectLiteralTypeAssertions: 'never' },
      ],
    },
  },
  { files: ['**/*.js'], extends: [tseslint.configs.disableTypeChecked] },
  {
    files: ['public/notify-sw.js'],
    languageOptions: { globals: { ...globals.serviceworker } },
  },
  {
    // Bundle (plan 1e, 1f Ruling 19): TipTap/ProseMirror/DOMPurify tylko w leniwych chunkach
    // edytora i druku, Recharts tylko w leniwym chunku Statystyk (src/screens/stats/charts/**).
    files: ['src/**/*.{ts,tsx}'],
    ignores: [
      'src/screens/notes/editor/**',
      'src/screens/notes/export/**',
      'src/screens/notes/NoteEditorScreen.tsx',
      'src/screens/notes/NotePrintScreen.tsx',
      'src/screens/stats/**',
      'src/screens/StatsScreen.tsx',
      'src/domain/**',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [TIPTAP_LIBS, NOTES_LAZY_MODULES, RECHARTS_LIBS, STATS_MODULES] },
      ],
    },
  },
  {
    // ekran Statystyk i jego moduły poza wykresami: bez Recharts (wykresy w charts/**)
    files: ['src/screens/StatsScreen.tsx', 'src/screens/stats/**/*.{ts,tsx}'],
    ignores: ['src/screens/stats/charts/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [TIPTAP_LIBS, NOTES_LAZY_MODULES, RECHARTS_LIBS] },
      ],
    },
  },
  {
    // wykresy: jedyne miejsce z Recharts; granica TipTapa obowiązuje dalej
    files: ['src/screens/stats/charts/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [TIPTAP_LIBS, NOTES_LAZY_MODULES] }],
    },
  },
  {
    // moduły edytora/druku: wolno im TipTapa, ale nie Recharts
    files: [
      'src/screens/notes/editor/**/*.{ts,tsx}',
      'src/screens/notes/export/**/*.{ts,tsx}',
      'src/screens/notes/NoteEditorScreen.tsx',
      'src/screens/notes/NotePrintScreen.tsx',
    ],
    rules: {
      'no-restricted-imports': ['error', { patterns: [RECHARTS_LIBS, STATS_MODULES] }],
    },
  },
  {
    files: ['src/domain/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['react', 'react/*', 'react-dom', 'react-dom/*'],
              message: 'Domena nie importuje Reacta.',
            },
            { group: ['dexie', 'dexie/*'], message: 'Domena nie importuje Dexie.' },
            {
              group: ['@tiptap/*', 'prosemirror-*', 'dompurify', 'dompurify/*'],
              message: 'Domena nie importuje TipTapa, ProseMirrora ani DOMPurify.',
            },
            { group: RECHARTS_LIBS.group, message: 'Domena nie importuje Recharts ani d3.' },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        { name: 'window', message: 'Domena nie używa window.' },
        { name: 'document', message: 'Domena nie używa document.' },
      ],
      'no-restricted-properties': [
        'error',
        { object: 'Date', property: 'now', message: 'Czas wstrzykuj jako now: number.' },
      ],
    },
  },
);
