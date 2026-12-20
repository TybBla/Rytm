import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
  {
    ignores: [
      'dist',
      'coverage',
      'node_modules',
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
    // Bundle (plan 1e): TipTap, ProseMirror i DOMPurify tylko w leniwych chunkach edytora i druku.
    files: ['src/**/*.{ts,tsx}'],
    ignores: [
      'src/screens/notes/editor/**',
      'src/screens/notes/export/**',
      'src/screens/notes/NoteEditorScreen.tsx',
      'src/screens/notes/NotePrintScreen.tsx',
      // tylko z leniwego NoteEditorScreen (ten sam chunk; po buildzie grep „ProseMirror” = 0)
      'src/screens/notes/useNoteSession.ts',
      'src/domain/**',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@tiptap/*', 'prosemirror-*', 'dompurify', 'dompurify/*'],
              message:
                'TipTap/ProseMirror/DOMPurify tylko w src/screens/notes/{editor,export}/** i leniwych ekranach NoteEditorScreen/NotePrintScreen (bundle).',
            },
            {
              group: [
                '@/screens/notes/editor/*',
                '@/screens/notes/export/*',
                '**/notes/editor/*',
                '**/notes/export/*',
                './editor/*',
                './export/*',
              ],
              message:
                'Moduły edytora/eksportu ciągną TipTapa — importuj je tylko z leniwych ekranów NoteEditorScreen/NotePrintScreen (bundle).',
            },
          ],
        },
      ],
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
